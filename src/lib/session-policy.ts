// How long a merchant stays signed in on a device (founder's ask, 26 Dec 2026): he opens app.sellioagency.com and is
// in, with no number or password, as long as he came back in the last INACTIVITY_DAYS days. After that, the login
// page asks again, with his account and the way he used last marked « Dernière utilisation » (this device only).
// Change the number of days here: the server (proxy.ts) and the login page both read it.
// Never a password on the device: only the account, the way in (Google, email, number) and when.

export const INACTIVITY_DAYS = 30
const DAY = 86_400_000

/** Cookie with the time of the last visit (ms), refreshed at most once a day. */
export const SEEN_COOKIE = 'sellio_seen'
export const SEEN_COOKIE_MAX_AGE = 400 * 86_400   // seconds: outlives the inactivity limit so an old visit is seen

/** The last visit is older than the limit. A missing or unreadable value is never « too old » (first visit after
 *  this change, or cookies cleared): nobody is signed out for it. */
export function inactiveTooLong(seen: string | undefined | null, now = Date.now(), days = INACTIVITY_DAYS): boolean {
  const t = Number(seen)
  if (!seen || !Number.isFinite(t) || t <= 0 || t > now + DAY) return false
  return now - t > days * DAY
}
/** The seen cookie is worth writing again (missing, unreadable, or a day old). */
export function seenNeedsRefresh(seen: string | undefined | null, now = Date.now()): boolean {
  const t = Number(seen)
  return !seen || !Number.isFinite(t) || t <= 0 || t > now + DAY || now - t > DAY
}

/** A saved account (« Changer de compte ») left unused that long opens with its login again, not in one tap. */
export const staleSaved = (lastUsedAt: number, now = Date.now(), days = INACTIVITY_DAYS): boolean =>
  lastUsedAt > 0 && now - lastUsedAt > days * DAY

export type LoginMethod = 'google' | 'email' | 'phone' | 'link'
export interface LastLogin { method: LoginMethod; at: number; userId?: string }
export const LAST_LOGIN_KEY = 'sellio_last_login'

export function parseLastLogin(raw: string | null): LastLogin | null {
  try {
    const v = JSON.parse(raw ?? 'null') as Partial<LastLogin> | null
    if (!v || !['google', 'email', 'phone', 'link'].includes(String(v.method)) || typeof v.at !== 'number') return null
    return { method: v.method as LoginMethod, at: v.at, ...(typeof v.userId === 'string' && /^[0-9a-f-]{36}$/i.test(v.userId) ? { userId: v.userId } : {}) }
  } catch { return null }
}
export function readLastLogin(): LastLogin | null {
  try { return parseLastLogin(localStorage.getItem(LAST_LOGIN_KEY)) } catch { return null }
}
export function writeLastLogin(method: LoginMethod, userId?: string | null): void {
  try { localStorage.setItem(LAST_LOGIN_KEY, JSON.stringify({ method, at: Date.now(), ...(userId ? { userId } : {}) })) } catch { /* private mode */ }
}
/** The account just opened: the last login gets its id (a Google login only knows it after the redirect). */
export function attachLastLoginUser(userId: string): void {
  const l = readLastLogin()
  if (l && !l.userId && Date.now() - l.at < 10 * 60_000) writeLastLogin(l.method, userId)
}

/** The token of a login link /auth/lien#t=…; null when the link is cut or changed. Pure. */
export function linkToken(hash: string): string | null {
  const m = /^#t=([A-Za-z0-9_-]{16,200})$/.exec(hash.trim())
  return m ? m[1]! : null
}
