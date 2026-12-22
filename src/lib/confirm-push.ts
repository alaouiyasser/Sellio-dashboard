// Phone notifications of « Sellio Confirm » (/confirm): its own service worker (/confirm-sw.js, scope /confirm)
// and its own subscription, saved by the API in member_push_subs (never the dashboard's merchant_push_subs).
import { confirmApi } from './confirm-api'
import { isIOS, isStandalone, type PushState } from './merchant-push'

const SCOPE = '/confirm'
const LS_ON = 'sellio-confirm-push'

function keyBytes(b64url: string): Uint8Array {
  const b64 = (b64url + '='.repeat((4 - (b64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}
const supported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const flag = { get: () => { try { return localStorage.getItem(LS_ON) === '1' } catch { return false } },
  set: (on: boolean) => { try { if (on) localStorage.setItem(LS_ON, '1'); else localStorage.removeItem(LS_ON) } catch {} } }

/** Registers the app's worker (installable, offline page). Production only, never throws. */
export async function registerConfirmWorker(): Promise<ServiceWorkerRegistration | null> {
  if (process.env.NODE_ENV !== 'production' || !supported()) return null
  try { return await navigator.serviceWorker.register('/confirm-sw.js', { scope: SCOPE, updateViaCache: 'none' }) } catch { return null }
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  return (await navigator.serviceWorker.getRegistration(SCOPE)) ?? (await registerConfirmWorker())
}

export async function confirmPushState(): Promise<PushState> {
  if (isIOS() && !isStandalone()) return 'needs-install'
  if (!supported()) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  try { const reg = await navigator.serviceWorker.getRegistration(SCOPE); return flag.get() && (await reg?.pushManager.getSubscription()) ? 'on' : 'off' } catch { return 'off' }
}

/** From a tap (iOS asks only after a user gesture). */
export async function enableConfirmPush(lang: string): Promise<PushState> {
  const state = await confirmPushState()
  if (state === 'needs-install' || state === 'unsupported' || state === 'denied') return state
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'off'
  const reg = await registration()
  if (!reg) return 'unsupported'
  await navigator.serviceWorker.ready
  const publicKey = await confirmApi.pushKey()
  const sub = (await reg.pushManager.getSubscription())
    ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) as BufferSource })
  await confirmApi.pushSubscribe(sub.toJSON(), lang)
  flag.set(true)
  return 'on'
}

/** Logout: this phone stops receiving the team's notifications. Never throws; call BEFORE signOut. */
export async function removeConfirmPush(): Promise<void> {
  try {
    if (!flag.get() || !supported()) return
    const reg = await navigator.serviceWorker.getRegistration(SCOPE)
    const sub = await reg?.pushManager.getSubscription()
    if (sub) {
      await Promise.race([confirmApi.pushUnsubscribe(sub.endpoint), new Promise((r) => setTimeout(r, 3000))])
      await sub.unsubscribe().catch(() => {})
    }
  } catch { /* best effort */ }
  flag.set(false)
}

/** This phone's subscription address (to read and save its notification choices), or null. Never throws. */
export async function confirmPushEndpoint(): Promise<string | null> {
  try {
    if (!supported()) return null
    const reg = await navigator.serviceWorker.getRegistration(SCOPE)
    return (await reg?.pushManager.getSubscription())?.endpoint ?? null
  } catch { return null }
}
