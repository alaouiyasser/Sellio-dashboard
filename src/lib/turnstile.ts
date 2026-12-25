// Cloudflare Turnstile on /demarrer, invisible (no puzzle, nothing on screen). Off without NEXT_PUBLIC_TURNSTILE_SITE_KEY.
// It only helps the API decide whether an ad event may be sent: no token, no event, and the sign-up goes on the same.
// The token is prepared while the merchant reads the last question, so his tap never waits for Cloudflare.
const SITE_KEY = (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '').trim()
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
/** Same as TURNSTILE_ACTION in the API. */
export const TURNSTILE_ACTION = 'sellio-quiz'
/** Valid 5 minutes at Cloudflare. */
const FRESH_MS = 4 * 60_000

interface Api { render: (el: HTMLElement, o: Record<string, unknown>) => string; remove: (id: string) => void }
const api = () => (window as unknown as { turnstile?: Api }).turnstile

export const turnstileOn = () => /^[0-9A-Za-z_-]{10,64}$/.test(SITE_KEY)

let script: Promise<boolean> | null = null
function load(): Promise<boolean> {
  return (script ??= new Promise((done) => {
    const s = document.createElement('script')
    s.src = SCRIPT; s.async = true
    s.onload = () => done(!!api())
    s.onerror = () => { script = null; done(false) }   // blocked or offline: the next call tries again
    document.head.appendChild(s)
  }))
}

let next: { at: number; token: Promise<string | null> } | null = null

async function solve(): Promise<string | null> {
  if (!(await load())) return null
  return new Promise((done) => {
    const box = document.createElement('div')
    document.body.appendChild(box)
    let id: string | null = null
    const end = (token: string | null) => { done(token); setTimeout(() => { try { if (id) api()?.remove(id) } catch { /* gone */ } box.remove() }, 0) }
    try {
      id = api()!.render(box, {
        sitekey: SITE_KEY, action: TURNSTILE_ACTION, appearance: 'interaction-only', retry: 'never', 'refresh-expired': 'never', 'response-field': false,
        callback: (token: string) => end(token), 'error-callback': () => { end(null); return true }, 'unsupported-callback': () => end(null),
      })
    } catch { end(null) }
  })
}

/** Starts a token in the background (nothing when Turnstile is off). */
export function prepareTurnstile(): void {
  if (!turnstileOn() || typeof document === 'undefined') return
  if (!next || Date.now() - next.at > FRESH_MS) next = { at: Date.now(), token: solve().catch(() => null) }
}

/** The prepared token, once. null when off, blocked, or not ready in time. */
export async function turnstileToken(maxMs = 2_000): Promise<string | null> {
  if (!turnstileOn()) return null
  prepareTurnstile()
  const token = await Promise.race([next!.token, new Promise<null>((r) => setTimeout(() => r(null), maxMs))])
  next = null
  return token
}
