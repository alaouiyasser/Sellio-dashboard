'use client'
// Browser side of « Changer de compte » (rules in lib/accounts.ts). Every change of account ends with a full page
// load, so nothing of the previous account stays in memory, and the other open tabs are told to reload too.
import { createClient as createSupabaseJs } from '@supabase/supabase-js'
import { createClient } from './supabase'
import { removePushOnLogout } from './merchant-push'
import { GATE_OK_KEY } from './onboarding-gate-api'
import {
  ACCOUNTS_KEY, ACCOUNT_LOCAL_KEYS, accountKind, accountLabel, isAuthCookie, markActive, markExpired, nextAccount,
  parkSession, parseAccounts, removeAccount, safeAvatar, serializeAccounts, type SavedAccount, type StoredSession,
} from './accounts'

const CHANNEL = 'sellio-account'
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

export function loadAccounts(): SavedAccount[] {
  try { return parseAccounts(localStorage.getItem(ACCOUNTS_KEY)) } catch { return [] }
}
function saveAccounts(list: SavedAccount[]): void {
  try {
    if (list.length) localStorage.setItem(ACCOUNTS_KEY, serializeAccounts(list))
    else localStorage.removeItem(ACCOUNTS_KEY)
  } catch { /* private mode: the switcher just keeps the current account */ }
}

type ActiveUser = Parameters<typeof accountKind>[0]

/** Called by the dashboard shell once the account is loaded: the current account shows first in the menu. */
export function rememberActiveAccount(user: ActiveUser, shopName?: string | null, ownerName?: string | null): SavedAccount[] {
  const list = markActive(loadAccounts(), {
    id: user.id,
    email: String(user.email ?? ''),
    label: accountLabel(user, shopName, ownerName),
    avatarUrl: safeAvatar(user.user_metadata?.avatar_url ?? user.user_metadata?.picture),
    kind: accountKind(user),
  }, Date.now())
  saveAccounts(list)
  return list
}

/** Data of the previous account in this browser: caches of the shell, the assistant conversation, the push flag. */
function clearAccountCaches(): void {
  try { sessionStorage.clear() } catch { /* ignore */ }
  try { for (const k of ACCOUNT_LOCAL_KEYS) localStorage.removeItem(k) } catch { /* ignore */ }
  try { sessionStorage.removeItem(GATE_OK_KEY) } catch { /* ignore */ }
}

/** Tells the other tabs of this browser that the account changed: they reload on the new one. */
function announce(userId: string | null): void {
  try { const c = new BroadcastChannel(CHANNEL); c.postMessage({ type: 'account-changed', userId }); c.close() } catch { /* old browser: the tab checks on focus */ }
}

/** In each tab of the dashboard: reload when another tab switched account (or logged out). Returns the stop function. */
export function watchAccountChanges(currentUserId: string, onChange: () => void): () => void {
  // This tab's own caches (founder link, gate already passed) belonged to the previous account.
  const changed = () => { try { sessionStorage.clear() } catch { /* ignore */ } onChange() }
  let channel: BroadcastChannel | null = null
  try {
    channel = new BroadcastChannel(CHANNEL)
    channel.onmessage = (e) => { if ((e.data as { userId?: string | null })?.userId !== currentUserId) changed() }
  } catch { /* ignore */ }
  // Fallback (no BroadcastChannel, or a tab asleep when the message went out): check when the tab comes back.
  const onVisible = async () => {
    if (document.visibilityState !== 'visible') return
    try {
      if (!navigator.onLine) return   // offline: a failed refresh is not a change of account
      const { data, error } = await createClient().auth.getSession()
      if (!error && (data.session?.user.id ?? null) !== currentUserId) changed()
    } catch { /* ignore */ }
  }
  document.addEventListener('visibilitychange', onVisible)
  return () => { channel?.close(); document.removeEventListener('visibilitychange', onVisible) }
}

/** Removes this project's auth cookies WITHOUT ending the session on Supabase (it is kept for « Changer de compte »). */
function forgetLocalSession(): void {
  for (const part of document.cookie.split(';')) {
    const name = part.split('=')[0]?.trim()
    if (name && isAuthCookie(name, SUPABASE_URL)) document.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax`
  }
}

/** A client that never touches the cookies: used to end a saved (not active) account's session. */
export function detachedClient() {
  return createSupabaseJs(SUPABASE_URL, SUPABASE_ANON, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'sellio-detached' },
  })
}

/** Ends a saved account's session on Supabase (this device only). Best effort, never throws. */
async function endSavedSession(s: StoredSession | null): Promise<void> {
  if (!s) return
  try {
    const c = detachedClient()
    const { error } = await c.auth.setSession({ access_token: s.accessToken, refresh_token: s.refreshToken })
    if (!error) await c.auth.signOut({ scope: 'local' })
  } catch { /* the session dies by itself if never used again */ }
}

/** Keeps the active account's session aside before leaving it. Returns its id (null when nobody is signed in). */
async function parkActive(): Promise<{ id: string; session: StoredSession } | null> {
  const supabase = createClient()
  const { data } = await supabase.auth.getSession()   // refreshed first if it was about to expire
  const s = data.session
  if (!s?.user) return null
  const session = { accessToken: s.access_token, refreshToken: s.refresh_token }
  let list = loadAccounts()
  if (!list.some((a) => a.id === s.user.id)) list = markActive(list, {
    id: s.user.id, email: String(s.user.email ?? ''), label: accountLabel(s.user), kind: accountKind(s.user),
    avatarUrl: safeAvatar(s.user.user_metadata?.avatar_url ?? s.user.user_metadata?.picture),
  }, Date.now())
  saveAccounts(parkSession(list, s.user.id, session))
  return { id: s.user.id, session }
}

export type SwitchResult = 'ok' | 'expired' | 'missing'

/**
 * Checks a saved session WITHOUT touching the current one (refreshed if its access token expired).
 * The fresh tokens are written back at once: Supabase rotates refresh tokens, the old one is now used.
 */
async function freshSavedSession(a: SavedAccount): Promise<StoredSession | null> {
  if (!a.session || a.expired) return null
  try {
    const { data, error } = await detachedClient().auth.setSession({ access_token: a.session.accessToken, refresh_token: a.session.refreshToken })
    const s = data.session
    if (error || !s || s.user.id !== a.id) { saveAccounts(markExpired(loadAccounts(), a.id)); return null }
    const fresh = { accessToken: s.access_token, refreshToken: s.refresh_token }
    saveAccounts(parkSession(loadAccounts(), a.id, fresh))
    return fresh
  } catch {
    return null   // offline: nothing changed, the merchant can try again
  }
}

/** Puts a checked session in the cookies: it becomes the active account (its copy here is dropped). */
async function activate(id: string, s: StoredSession): Promise<boolean> {
  const { data, error } = await createClient().auth.setSession({ access_token: s.accessToken, refresh_token: s.refreshToken })
  if (error || data.session?.user.id !== id) return false
  saveAccounts(loadAccounts().map((a) => (a.id === id ? { ...a, session: null, expired: false, lastUsedAt: Date.now() } : a)))
  return true
}

/**
 * Opens another saved account: its own session replaces the current one (kept aside), then a full reload.
 * 'expired': its saved session no longer works; nothing changed, the caller offers to log in again.
 */
export async function switchToAccount(id: string, to = '/orders'): Promise<SwitchResult> {
  const target = loadAccounts().find((a) => a.id === id)
  if (!target) return 'missing'
  const fresh = await freshSavedSession(target)
  if (!fresh) return 'expired'
  const supabase = createClient()
  await removePushOnLogout()   // this device stops receiving the current merchant's notifications
  const leaving = await parkActive()
  supabase.auth.stopAutoRefresh()
  if (!(await activate(id, fresh))) {
    // Back on the account he was on (its tokens were just read, they are valid).
    if (leaving) await activate(leaving.id, leaving.session).catch(() => false)
    supabase.auth.startAutoRefresh()
    return 'expired'
  }
  clearAccountCaches()
  announce(id)
  window.location.href = to
  return 'ok'
}

/**
 * « Ajouter un compte »: the current account is kept aside, then the login page opens empty
 * (with `email` filled in when the merchant logs back in to a saved account whose session expired).
 */
export async function addAccount(email?: string): Promise<void> {
  const supabase = createClient()
  await removePushOnLogout()
  await parkActive()
  supabase.auth.stopAutoRefresh()
  forgetLocalSession()
  clearAccountCaches()
  announce(null)
  window.location.href = `/login?ajout=1${email ? `&email=${encodeURIComponent(email)}` : ''}`
}

/** Login page (no account open): opens a saved account in one tap, without its password. */
export async function openSavedAccount(id: string): Promise<SwitchResult> {
  const target = loadAccounts().find((a) => a.id === id)
  if (!target) return 'missing'
  const fresh = await freshSavedSession(target)
  if (!fresh || !(await activate(id, fresh))) return 'expired'
  clearAccountCaches()
  announce(id)
  return 'ok'
}

/** Forgets a saved account on this device (and ends its saved session). */
export async function forgetAccount(id: string): Promise<SavedAccount[]> {
  const a = loadAccounts().find((x) => x.id === id)
  await endSavedSession(a?.session ?? null)
  const list = removeAccount(loadAccounts(), id)
  saveAccounts(list)
  return list
}

/** Ends the current session on this device only; the cookies go even if Supabase cannot be reached. */
async function localSignOut(): Promise<void> {
  const r = await createClient().auth.signOut({ scope: 'local' }).catch((e: unknown) => ({ error: e }))
  if (r?.error) forgetLocalSession()
}

/** The API's device cookie (phone sign-ups) and its record: same as the old logout. */
async function apiLogout(accessToken: string | undefined): Promise<void> {
  try {
    const { API_BASE } = await import('./auth-client')
    await fetch(`${API_BASE}/api/auth/logout`, { method: 'POST', headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}, credentials: 'include' })
  } catch { /* best effort */ }
}

/**
 * « Se déconnecter »: ends the CURRENT account's session on this device only (other phones and computers stay
 * signed in). Another saved account opens if there is one; otherwise the login page.
 */
export async function logoutCurrent(): Promise<void> {
  const supabase = createClient()
  await removePushOnLogout()   // needs the session: before signOut
  const { data } = await supabase.auth.getSession()
  const me = data.session?.user.id ?? null
  await apiLogout(data.session?.access_token)
  await localSignOut()
  const list = me ? removeAccount(loadAccounts(), me) : loadAccounts()
  saveAccounts(list)
  clearAccountCaches()
  const next = nextAccount(list, me)
  if (next) {
    const r = await openSavedAccount(next.id)
    if (r === 'ok') { window.location.href = '/orders'; return }
  }
  announce(null)
  window.location.href = '/login'
}

/** « Se déconnecter de tous les comptes » (this device only). */
export async function logoutAll(): Promise<void> {
  const supabase = createClient()
  await removePushOnLogout()
  const { data } = await supabase.auth.getSession()
  const me = data.session?.user.id ?? null
  await Promise.all(loadAccounts().filter((a) => a.id !== me).map((a) => endSavedSession(a.session)))
  await apiLogout(data.session?.access_token)
  await localSignOut()
  saveAccounts([])
  clearAccountCaches()
  announce(null)
  window.location.href = '/login'
}

/** Why a login link opened nothing (the page says it plainly). */
export type LinkResult = 'ok' | 'failed' | 'used' | 'expired'

/** The session a login link opens, checked with a client that touches nothing here (a dead link signs nobody out).
 *  Sellio's own link (s1_…, 7 days) is spent by the API, which returns the session; an older link is Supabase's. */
async function sessionFromLink(token: string): Promise<{ access_token: string; refresh_token: string; userId: string } | Exclude<LinkResult, 'ok'>> {
  const probe = detachedClient()
  if (token.startsWith('s1_')) {
    const { API_BASE } = await import('./auth-client')
    const res = await fetch(`${API_BASE}/api/auth/login-link/use`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) }).catch(() => null)
    if (!res) return 'failed'
    if (res.status === 410) return 'used'
    const b = await res.json().catch(() => null) as { access_token?: string; refresh_token?: string } | null
    if (!res.ok || !b?.access_token || !b.refresh_token) return 'failed'
    const { data, error } = await probe.auth.setSession({ access_token: b.access_token, refresh_token: b.refresh_token })
    const s = data?.session
    return error || !s ? 'failed' : { access_token: s.access_token, refresh_token: s.refresh_token, userId: s.user.id }
  }
  const { data, error } = await probe.auth.verifyOtp({ token_hash: token, type: 'magiclink' })
  const s = data?.session
  return error || !s ? 'failed' : { access_token: s.access_token, refresh_token: s.refresh_token, userId: s.user.id }
}

/**
 * « Lien de connexion » the founder sent on WhatsApp (page /auth/lien): spends the one-time link and opens that
 * account. An account already open on this device is kept aside (« Changer de compte »), like « Ajouter un compte ».
 * Anything but 'ok': nothing changed on this device.
 */
export async function openWithLoginLink(token: string): Promise<LinkResult> {
  const supabase = createClient()
  const { data: cur } = await supabase.auth.getSession()
  const s = await sessionFromLink(token)
  if (typeof s === 'string') return s
  if (cur.session && cur.session.user.id !== s.userId) {
    await removePushOnLogout()
    await parkActive()
  }
  const { data: set, error: setErr } = await supabase.auth.setSession({ access_token: s.access_token, refresh_token: s.refresh_token })
  if (setErr || set.session?.user.id !== s.userId) return 'failed'
  saveAccounts(loadAccounts().map((a) => (a.id === s.userId ? { ...a, session: null, expired: false, lastUsedAt: Date.now() } : a)))
  clearAccountCaches()
  announce(s.userId)
  return 'ok'
}
