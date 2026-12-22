// Several Sellio accounts on one device, like Gmail (« Changer de compte »). Pure, no runtime imports
// (tested by tests/accounts.test.mjs); the browser side is lib/account-switch.ts.
//
// Rules:
//  - The ACTIVE account's session lives only in the Supabase auth cookies, never here: Supabase rotates refresh
//    tokens, so a copy kept here would go stale and, used later, look like a stolen token.
//  - An account the merchant switched AWAY from keeps its own session here (access + refresh token) so he can
//    come back to it in one tap. Each session is that account's own: switching swaps the whole session and the
//    page reloads, so no data of one account ever shows under another (RLS checks every query by the token).
//  - At most MAX_ACCOUNTS accounts; « Se déconnecter » ends the current account's session on THIS device only.

export const ACCOUNTS_KEY = 'sellio.accounts.v1'
export const MAX_ACCOUNTS = 5
/** Phone sign-ups log in with an internal address p<digits>@phone.sellioagency.com (API phoneLoginEmail). */
export const PHONE_LOGIN_DOMAIN = 'phone.sellioagency.com'

export type AccountKind = 'google' | 'password' | 'phone'

export type StoredSession = { accessToken: string; refreshToken: string }

export type SavedAccount = {
  id: string
  /** Login address (Google email, email, or the internal phone address). */
  email: string
  /** Shop name, else owner name, else the email's first part. */
  label: string
  avatarUrl: string | null
  kind: AccountKind
  /** Only for an account that is NOT the active one. */
  session: StoredSession | null
  /** Its saved session no longer works (signed out elsewhere, password changed): log in again. */
  expired: boolean
  /** Last time it was the active account (ms): the menu lists the most recent first. */
  lastUsedAt: number
}

type UserLike = {
  id: string
  email?: string | null
  app_metadata?: { providers?: unknown; provider?: unknown } | null
  user_metadata?: { avatar_url?: unknown; picture?: unknown; full_name?: unknown; name?: unknown } | null
}

const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0

/** google = Google only; password = has an email + password login; phone = phone sign-up. */
export function accountKind(user: UserLike): AccountKind {
  const email = String(user.email ?? '').toLowerCase()
  if (email.endsWith(`@${PHONE_LOGIN_DOMAIN}`)) return 'phone'
  const raw = user.app_metadata?.providers
  const providers = Array.isArray(raw) ? raw.map(String) : isStr(user.app_metadata?.provider) ? [String(user.app_metadata?.provider)] : []
  return providers.includes('email') || providers.length === 0 ? 'password' : 'google'
}

/** True when the account can sign in with a password (so « Changer le mot de passe » asks the current one). */
export const hasPassword = (user: UserLike): boolean => accountKind(user) !== 'google'

/** What the merchant recognises his account by: the email, or +212… for a phone account. */
export function displayIdentifier(email: string): string {
  const m = /^p(\d{6,15})@phone\.sellioagency\.com$/i.exec(email.trim())
  if (!m) return email.trim()
  const d = m[1]!
  return d.startsWith('212') && d.length === 12 ? `+212 ${d.slice(3, 4)} ${d.slice(4, 6)} ${d.slice(6, 8)} ${d.slice(8, 10)} ${d.slice(10)}` : `+${d}`
}

export function accountLabel(user: UserLike, shopName?: string | null, ownerName?: string | null): string {
  const shop = String(shopName ?? '').trim()
  if (shop) return shop
  const owner = String(ownerName ?? '').trim() || String(user.user_metadata?.full_name ?? user.user_metadata?.name ?? '').trim()
  if (owner) return owner
  const email = String(user.email ?? '')
  return accountKind(user) === 'phone' ? displayIdentifier(email) : email.split('@')[0] || 'Sellio'
}

export function initialsOf(label: string): string {
  const parts = label.replace(/^\+\d.*$/, '').split(/[\s._-]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '')).toUpperCase()
}

/** Only an https picture (Google's), never a data: or javascript: address. */
export function safeAvatar(v: unknown): string | null {
  return isStr(v) && /^https:\/\/[^\s"'<>]+$/.test(v) && v.length < 1000 ? v : null
}

function cleanSession(v: unknown): StoredSession | null {
  const s = v as { accessToken?: unknown; refreshToken?: unknown } | null
  return s && isStr(s.accessToken) && isStr(s.refreshToken) && s.accessToken.length < 8000 && s.refreshToken.length < 2000
    ? { accessToken: s.accessToken, refreshToken: s.refreshToken } : null
}

/** Reads the stored list; anything malformed is dropped (never throws). */
export function parseAccounts(raw: string | null | undefined): SavedAccount[] {
  if (!raw) return []
  let data: unknown
  try { data = JSON.parse(raw) } catch { return [] }
  const list = (data as { accounts?: unknown } | null)?.accounts
  if (!Array.isArray(list)) return []
  const seen = new Set<string>()
  const out: SavedAccount[] = []
  for (const a of list as Record<string, unknown>[]) {
    if (!a || !isStr(a.id) || !isStr(a.email) || seen.has(a.id)) continue
    seen.add(a.id)
    const kind: AccountKind = a.kind === 'google' || a.kind === 'phone' ? a.kind : 'password'
    out.push({
      id: a.id, email: a.email, label: isStr(a.label) ? a.label.slice(0, 120) : a.email.split('@')[0]!,
      avatarUrl: safeAvatar(a.avatarUrl), kind, session: cleanSession(a.session), expired: a.expired === true,
      lastUsedAt: typeof a.lastUsedAt === 'number' && Number.isFinite(a.lastUsedAt) ? a.lastUsedAt : 0,
    })
  }
  return sortAccounts(out).slice(0, MAX_ACCOUNTS)
}

export const serializeAccounts = (accounts: SavedAccount[]): string => JSON.stringify({ accounts: sortAccounts(accounts).slice(0, MAX_ACCOUNTS) })

export const sortAccounts = (accounts: SavedAccount[]): SavedAccount[] => [...accounts].sort((a, b) => b.lastUsedAt - a.lastUsedAt)

/**
 * The signed-in account becomes the active one: its details are refreshed and any session kept for it is dropped
 * (its live session is in the cookies). When the list is full, the least recently used OTHER account makes room.
 */
export function markActive(accounts: SavedAccount[], active: Omit<SavedAccount, 'session' | 'expired' | 'lastUsedAt'>, now: number): SavedAccount[] {
  const rest = accounts.filter((a) => a.id !== active.id)
  const me: SavedAccount = { ...active, avatarUrl: safeAvatar(active.avatarUrl), session: null, expired: false, lastUsedAt: now }
  return [me, ...sortAccounts(rest)].slice(0, MAX_ACCOUNTS)
}

/** Keeps the session of the account the merchant is leaving, so he can come back to it. */
export function parkSession(accounts: SavedAccount[], id: string, session: StoredSession): SavedAccount[] {
  return accounts.map((a) => (a.id === id ? { ...a, session: { ...session }, expired: false } : a))
}

/** Its saved session failed: keep the account (to log in again quickly) without the dead tokens. */
export const markExpired = (accounts: SavedAccount[], id: string): SavedAccount[] =>
  accounts.map((a) => (a.id === id ? { ...a, session: null, expired: true } : a))

export const removeAccount = (accounts: SavedAccount[], id: string): SavedAccount[] => accounts.filter((a) => a.id !== id)

/** The other accounts, most recent first (the menu under the current one). */
export const otherAccounts = (accounts: SavedAccount[], activeId: string | null): SavedAccount[] =>
  sortAccounts(accounts.filter((a) => a.id !== activeId))

/** After a logout: the most recent other account that can open in one tap, if any. */
export function nextAccount(accounts: SavedAccount[], leavingId: string | null): SavedAccount | null {
  return otherAccounts(accounts, leavingId).find((a) => a.session && !a.expired) ?? null
}

/** Supabase auth cookies of this project: sb-<ref>-auth-token, split in .0, .1… when long. */
export function isAuthCookie(name: string, supabaseUrl: string): boolean {
  let ref = ''
  try { ref = new URL(supabaseUrl).hostname.split('.')[0] ?? '' } catch { return false }
  if (!ref) return false
  const base = `sb-${ref}-auth-token`
  return name === base || new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.\\d+$`).test(name)
}

/** Browser data that belongs to the account and must not follow the merchant into another one. */
export const ACCOUNT_LOCAL_KEYS = ['sellio_store_mode', 'sellio.assistant.conversation', 'sellio-after-login', 'sellio-merchant-push'] as const
