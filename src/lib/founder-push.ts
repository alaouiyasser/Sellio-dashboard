// Founder's phone notifications (alerts, new sign-ups, planned calls): the same subscription as /admin/ops.
// iPhone: only from Sellio added to the Home Screen (iOS 16.4+), and the permission must come straight from a tap.
import { adminApi } from '@/lib/admin-api'

export type PushState = 'unsupported' | 'off' | 'on' | 'denied'

function keyBytes(b64url: string): Uint8Array {
  const b64 = (b64url + '='.repeat((4 - (b64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}

/** This device's state; a subscription it still has is sent again (the server may have lost it). */
export async function founderPushState(): Promise<PushState> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  try {
    const s = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()
    if (s && Notification.permission === 'granted') adminApi.pushSubscribe(s.endpoint).catch(() => {})
    return s ? 'on' : 'off'
  } catch { return 'off' }
}

export async function enableFounderPush(): Promise<PushState> {
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'off'
  const reg = await navigator.serviceWorker.ready
  const { publicKey } = await adminApi.pushKey()
  const sub = (await reg.pushManager.getSubscription())
    ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) as BufferSource })
  await adminApi.pushSubscribe(sub.endpoint)
  return 'on'
}
