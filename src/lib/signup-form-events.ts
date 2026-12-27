// Account page of the sign-up (step 6), 27 Dec 2026: which field or error people stop at, so the founder knows where.
// Sends only the kind of moment, the field's name and a short error code: never what was typed (API: POST /api/quiz/form-event,
// table signup_form_events). Best effort: a failure is ignored, the page never waits on it.
import { API_BASE } from './auth-client'

export type FormField = 'shopName' | 'fullName' | 'city' | 'shopLink' | 'phone' | 'email' | 'password'
export type FormError = 'too_short' | 'too_long' | 'invalid' | 'taken' | 'refused' | 'expired' | 'locked' | 'rate_limited' | 'failed'
type FormEvent = { kind: 'seen' | 'focus' | 'error' | 'submit' | 'google' | 'leave'; field?: FormField | null; error?: FormError | null }

let queue: FormEvent[] = []
let timer: ReturnType<typeof setTimeout> | null = null
let lastFocus: FormField | null = null
let lastKind: FormEvent['kind'] | null = null

function flush() {
  if (timer) { clearTimeout(timer); timer = null }
  if (!queue.length) return
  const events = queue.slice(0, 20)
  queue = queue.slice(20)
  try {
    // keepalive: still sent when the page is closing (the visitor leaves the in-app browser).
    void fetch(`${API_BASE}/api/quiz/form-event`, {
      method: 'POST', credentials: 'include', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ events }),
    }).catch(() => {})
  } catch { /* best effort */ }
  if (queue.length) flush()
}

export function trackForm(kind: FormEvent['kind'], field: FormField | null = null, error: FormError | null = null) {
  if (kind === 'focus') { if (field === lastFocus && lastKind === 'focus') return; lastFocus = field }
  if (kind === 'leave' && lastKind === 'leave') return   // the page fires « hidden » and « pagehide » for one leave
  lastKind = kind
  queue.push({ kind, field, error })
  if (kind === 'leave' || kind === 'submit' || kind === 'google') flush()
  else if (!timer) timer = setTimeout(flush, 1500)
}

/** « leave » with the last field focused when the page is hidden (another app, the in-app browser closed). Returns the cleanup. */
export function watchLeave(): () => void {
  const onHide = () => { if (document.visibilityState === 'hidden') trackForm('leave', lastFocus) }
  const onPageHide = () => trackForm('leave', lastFocus)
  document.addEventListener('visibilitychange', onHide)
  window.addEventListener('pagehide', onPageHide)
  return () => { document.removeEventListener('visibilitychange', onHide); window.removeEventListener('pagehide', onPageHide) }
}

/** Instagram, Facebook and Messenger open links in their own browser, where Google refuses to sign in. */
export const isInAppBrowser = (ua: string): boolean => /Instagram|FBAN|FBAV|FB_IAB|FBIOS|Messenger|musical_ly|BytedanceWebview|; wv\)/i.test(ua)

/** What was typed on the account page, kept on the merchant's phone until the account exists (never the password). */
export const SIGNUP_DRAFT_KEY = 'sellio-signup-draft'
