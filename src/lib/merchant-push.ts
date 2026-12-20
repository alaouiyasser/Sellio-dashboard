// Merchant phone notifications through the installed Sellio app (web push).
// The browser has ONE push subscription per app; the founder console uses the same one for its own
// (empty) pushes, so this file never calls pushManager.unsubscribe(): turning merchant notifications
// off — or logging out — only removes this device from the merchant's list on the API.
import { authFetch } from './api-fetch'
import { API_BASE } from './auth-client'

export type PushState = 'unsupported' | 'needs-install' | 'denied' | 'off' | 'on'

const LS_ON = 'sellio-merchant-push'   // this device is registered for the logged-in merchant

function keyBytes(b64url: string): Uint8Array {
  const b64 = (b64url + '='.repeat((4 - (b64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}

export const isIOS = () => typeof navigator !== 'undefined'
  && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))

export const isStandalone = () => typeof window !== 'undefined'
  && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true)

const supported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

const flag = { get: () => { try { return localStorage.getItem(LS_ON) === '1' } catch { return false } },
  set: (on: boolean) => { try { if (on) localStorage.setItem(LS_ON, '1'); else localStorage.removeItem(LS_ON) } catch {} } }

async function api(path: string, body?: unknown) {
  const res = await authFetch(`${API_BASE}/api${path}`, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data?.success === false) throw new Error(data?.error || 'push')
  return data
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager.getSubscription()) ?? null
}

export async function pushState(): Promise<PushState> {
  if (isIOS() && !isStandalone()) return 'needs-install'   // iOS: only from the app added to the home screen (16.4+)
  if (!supported()) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  try { return flag.get() && (await currentSubscription()) ? 'on' : 'off' } catch { return 'off' }
}

/** Must run from a tap (iOS asks for permission only after a user gesture). */
export async function enablePush(lang: string): Promise<PushState> {
  const state = await pushState()
  if (state === 'needs-install' || state === 'unsupported' || state === 'denied') return state
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'off'
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register('/sw.js'))
  await navigator.serviceWorker.ready
  const { publicKey } = await api('/notifications/push/key')
  const sub = (await reg.pushManager.getSubscription())
    ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) as BufferSource })
  await api('/notifications/push/subscribe', { subscription: sub.toJSON(), lang })
  flag.set(true)
  return 'on'
}

/** Stops merchant pushes on this device (API side only; see the note at the top). */
export async function disablePush(): Promise<void> {
  const sub = supported() ? await currentSubscription().catch(() => null) : null
  if (sub) await api('/notifications/push/unsubscribe', { endpoint: sub.endpoint })
  flag.set(false)
}

/** Language changed: the next pushes on this device follow it. Never throws. */
export async function syncPushLang(lang: string): Promise<void> {
  try {
    // The confirmation app (/confirm) has its own worker and subscription (lib/confirm-push.ts): never mix them.
    if (location.pathname === '/confirm' || location.pathname.startsWith('/confirm/')) return
    if (!flag.get() || !supported() || Notification.permission !== 'granted') return
    const sub = await currentSubscription()
    if (sub) await api('/notifications/push/subscribe', { subscription: sub.toJSON(), lang })
  } catch { /* next enable fixes it */ }
}

/** Logout: this device stops receiving this merchant's notifications. Never throws; call BEFORE signOut. */
export async function removePushOnLogout(): Promise<void> {
  try {
    if (flag.get()) await Promise.race([disablePush(), new Promise((r) => setTimeout(r, 3000))])   // never holds up the logout
  } catch { /* best effort */ }
  flag.set(false)
}

export async function sendTestPush(): Promise<{ devices: number; sent: number }> {
  return api('/notifications/push/test', {})
}
