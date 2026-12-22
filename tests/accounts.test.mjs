// Staying signed in, « Changer de compte » (several accounts on one device) and Paramètres → Mon compte.
// Run: npm test  (Node ≥ 22.18 strips the types of src/lib/accounts.ts and src/lib/account-profile.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import * as A from '../src/lib/accounts.ts'
import * as P from '../src/lib/account-profile.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const acc = (id, over = {}) => ({ id, email: `${id}@gmail.com`, label: id, avatarUrl: null, kind: 'google', session: null, expired: false, lastUsedAt: 0, ...over })
const sess = (n) => ({ accessToken: `at-${n}`, refreshToken: `rt-${n}` })

test('logout ends the session on THIS device only (Supabase defaults to every device)', () => {
  const files = []
  const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(f)) files.push(p) } }
  walk(new URL('../src', import.meta.url).pathname)
  for (const f of files) {
    const src = readFileSync(f, 'utf8')
    // signOut() with no scope = « global »: every phone and computer of the account was signed out.
    assert.ok(!/auth\.signOut\(\s*\)/.test(src), `${f} calls signOut() without a scope`)
  }
  const sw = read('../src/lib/account-switch.ts')
  assert.match(sw, /signOut\(\{ scope: 'local' \}\)/)
  assert.ok(!/scope: 'global'/.test(sw))
})

test('the active account never keeps a copy of its session here (rotated refresh tokens)', () => {
  let list = A.markActive([], { id: 'a', email: 'a@gmail.com', label: 'A', avatarUrl: null, kind: 'google' }, 1)
  assert.equal(list[0].session, null)
  list = A.parkSession(list, 'a', sess(1))
  assert.deepEqual(list[0].session, sess(1))
  // Logging in again to « a » (password or Google) drops the parked copy.
  list = A.markActive(list, { id: 'a', email: 'a@gmail.com', label: 'A', avatarUrl: null, kind: 'google' }, 2)
  assert.equal(list[0].session, null)
  assert.equal(list[0].lastUsedAt, 2)
})

test('switch order, limit, expiry, next account after a logout', () => {
  let list = []
  for (let i = 1; i <= 7; i++) list = A.markActive(list, { id: `u${i}`, email: `u${i}@x.ma`, label: `U${i}`, avatarUrl: null, kind: 'password' }, i)
  assert.equal(list.length, A.MAX_ACCOUNTS)
  assert.deepEqual(list.map((a) => a.id), ['u7', 'u6', 'u5', 'u4', 'u3'])
  assert.deepEqual(A.otherAccounts(list, 'u7').map((a) => a.id), ['u6', 'u5', 'u4', 'u3'])
  // Only an account with a working saved session opens by itself after a logout.
  assert.equal(A.nextAccount(list, 'u7'), null)
  list = A.parkSession(list, 'u4', sess(4))
  list = A.parkSession(list, 'u5', sess(5))
  assert.equal(A.nextAccount(list, 'u7').id, 'u5')
  list = A.markExpired(list, 'u5')
  assert.equal(list.find((a) => a.id === 'u5').session, null)
  assert.equal(list.find((a) => a.id === 'u5').expired, true)
  assert.equal(A.nextAccount(list, 'u7').id, 'u4')
  assert.deepEqual(A.removeAccount(list, 'u4').map((a) => a.id), ['u7', 'u6', 'u5', 'u3'])
})

test('the stored list is read defensively', () => {
  assert.deepEqual(A.parseAccounts(null), [])
  assert.deepEqual(A.parseAccounts('not json'), [])
  assert.deepEqual(A.parseAccounts('{"accounts":"x"}'), [])
  const raw = JSON.stringify({ accounts: [
    acc('a', { lastUsedAt: 1, session: sess(1), avatarUrl: 'javascript:alert(1)' }),
    acc('a', { lastUsedAt: 9 }),                       // duplicate id: first kept
    { id: 'b' },                                        // no email: dropped
    acc('c', { lastUsedAt: 5, kind: 'weird', session: { accessToken: 'x' } }),
    acc('d', { lastUsedAt: 3, avatarUrl: 'https://lh3.googleusercontent.com/a/x=s96-c' }),
  ] })
  const list = A.parseAccounts(raw)
  assert.deepEqual(list.map((a) => a.id), ['c', 'd', 'a'])
  assert.equal(list.find((a) => a.id === 'a').avatarUrl, null)
  assert.deepEqual(list.find((a) => a.id === 'a').session, sess(1))
  assert.equal(list.find((a) => a.id === 'c').kind, 'password')
  assert.equal(list.find((a) => a.id === 'c').session, null)
  assert.equal(list.find((a) => a.id === 'd').avatarUrl, 'https://lh3.googleusercontent.com/a/x=s96-c')
  assert.deepEqual(A.parseAccounts(A.serializeAccounts(list)), list)
})

test('account kind, label and login shown to the merchant', () => {
  assert.equal(A.accountKind({ id: '1', email: 'a@gmail.com', app_metadata: { providers: ['google'] } }), 'google')
  assert.equal(A.accountKind({ id: '1', email: 'a@gmail.com', app_metadata: { providers: ['email', 'google'] } }), 'password')
  assert.equal(A.accountKind({ id: '1', email: 'p212612345678@phone.sellioagency.com', app_metadata: { providers: ['email'] } }), 'phone')
  assert.equal(A.hasPassword({ id: '1', email: 'a@gmail.com', app_metadata: { providers: ['google'] } }), false)
  assert.equal(A.displayIdentifier('p212612345678@phone.sellioagency.com'), '+212 6 12 34 56 78')
  assert.equal(A.displayIdentifier('shop@gmail.com'), 'shop@gmail.com')
  const phoneUser = { id: '1', email: 'p212612345678@phone.sellioagency.com', app_metadata: { providers: ['email'] } }
  assert.equal(A.accountLabel(phoneUser, '  Twins  '), 'Twins')
  assert.equal(A.accountLabel(phoneUser, '', 'Omar B'), 'Omar B')
  assert.equal(A.accountLabel(phoneUser), '+212 6 12 34 56 78')
  assert.equal(A.accountLabel({ id: '1', email: 'yasser@gmail.com', user_metadata: { full_name: 'Yasser A' } }), 'Yasser A')
  assert.equal(A.initialsOf('Maroc Beauty'), 'MB')
  assert.equal(A.initialsOf('+212 6 12'), '')
})

test('only this project\'s auth cookies are removed for « Ajouter un compte »', () => {
  const url = 'https://abcd1234.supabase.co'
  assert.equal(A.isAuthCookie('sb-abcd1234-auth-token', url), true)
  assert.equal(A.isAuthCookie('sb-abcd1234-auth-token.0', url), true)
  assert.equal(A.isAuthCookie('sb-abcd1234-auth-token.12', url), true)
  assert.equal(A.isAuthCookie('sb-abcd1234-auth-token-code-verifier', url), false)
  assert.equal(A.isAuthCookie('sb-other-auth-token', url), false)
  assert.equal(A.isAuthCookie('sellio_device', url), false)
  assert.equal(A.isAuthCookie('sb-abcd1234-auth-token', 'not a url'), false)
})

test('switching clears the browser data of the previous account and reloads every tab', () => {
  for (const k of ['sellio_store_mode', 'sellio.assistant.conversation', 'sellio-merchant-push']) assert.ok(A.ACCOUNT_LOCAL_KEYS.includes(k), k)
  // The keys are the ones the dashboard really uses.
  assert.match(read('../src/lib/store-mode.ts'), /STORE_MODE_HINT_KEY = 'sellio_store_mode'/)
  assert.match(read('../src/components/layout/AssistantPanel.tsx'), /CONV_KEY = 'sellio\.assistant\.conversation'/)
  assert.match(read('../src/lib/merchant-push.ts'), /LS_ON = 'sellio-merchant-push'/)
  assert.match(read('../src/lib/after-login.ts'), /KEY = 'sellio-after-login'/)
  const sw = read('../src/lib/account-switch.ts')
  assert.match(sw, /sessionStorage\.clear\(\)/)
  assert.match(sw, /BroadcastChannel/)
  assert.match(sw, /window\.location\.href = to/)          // full reload: nothing stays in memory
  assert.match(sw, /removePushOnLogout\(\)/)               // this device stops the previous merchant's pushes
  const shell = read('../src/components/layout/AppShell.tsx')
  assert.match(shell, /watchAccountChanges\(/)
  assert.match(shell, /rememberActiveAccount\(/)
  assert.match(shell, /<AccountMenu /)
})

test('login page: saved accounts, « Ajouter un compte » skips the automatic login, Google shows its chooser', () => {
  const login = read('../src/app/(auth)/login/page.tsx')
  assert.match(login, /openSavedAccount\(/)
  assert.match(login, /get\('ajout'\) === '1'\) \{ setRestoring\(false\); return \}/)
  assert.match(login, /prompt: 'select_account'/)
})

test('Paramètres opens on « Mon compte » with contact details and the password', () => {
  const page = read('../src/app/(dashboard)/settings/page.tsx')
  assert.match(page, /key: 'account'/)
  assert.match(page, /<AccountTab \/>/)
  const tab = read('../src/components/settings/AccountTab.tsx')
  // The password is changed on a separate, brand-new session: the dashboard's session is never touched.
  assert.match(tab, /detachedClient\(\)/)
  assert.match(tab, /signInWithPassword\(\{ email: me\.email, password: current \}\)/)
  assert.match(tab, /verifyOtp\(\{ email: me\.email, token: code\.trim\(\), type: 'email' \}\)/)
  assert.match(tab, /scope: 'others'/)
  // The contact email goes through the API (the database keeps tenants.email from the browser).
  assert.match(tab, /gateApi\.saveProfile\(\{ email/)
})

test('contact details and password checks', () => {
  assert.equal(P.normalizePhone('06 12 34 56 78'), '+212612345678')
  assert.equal(P.normalizePhone('+212 7 12 34 56 78'), '+212712345678')
  assert.equal(P.normalizePhone('00212612345678'), '+212612345678')
  assert.equal(P.normalizePhone('0512345678'), null)
  assert.equal(P.normalizePhone('abc'), null)
  assert.equal(P.formatPhone('+212612345678'), '+212 6 12 34 56 78')
  assert.equal(P.formatPhone(null), '')
  assert.equal(P.isEmail('a@b.ma'), true)
  assert.equal(P.isEmail('a@b'), false)
  assert.equal(P.passwordProblem('short1', 'short1'), 'Mot de passe : 8 caractères minimum')
  assert.equal(P.passwordProblem('abcdefgh', 'abcdefgh'), 'Utilisez des lettres et au moins un chiffre')
  assert.equal(P.passwordProblem('abcdefg1', 'abcdefg2'), 'Les mots de passe ne correspondent pas')
  assert.equal(P.passwordProblem('abcdefg1', 'abcdefg1', 'abcdefg1'), 'Le nouveau mot de passe doit être différent de l’actuel')
  assert.equal(P.passwordProblem('abcdefg1', 'abcdefg1', 'old'), null)
  assert.equal(P.passwordStrength('abc'), 0)
  assert.equal(P.passwordStrength('abcdefg1'), 1)
  assert.equal(P.passwordStrength('Abcdefghij1!x'), 3)
  assert.equal(P.passwordErrorMessage({ code: 'same_password' }), 'Le nouveau mot de passe doit être différent de l’actuel')
  assert.equal(P.passwordErrorMessage({ code: 'over_email_send_rate_limit' }), 'Trop de tentatives : réessayez dans quelques minutes')
  assert.equal(P.passwordErrorMessage({ message: 'Token has expired or is invalid' }), 'Code incorrect ou expiré')
  assert.equal(P.passwordErrorMessage(null), 'Erreur, réessayez')
})

test('every new text exists in en, ar and es with the same placeholders', () => {
  const files = ['../src/components/settings/AccountTab.tsx', '../src/components/layout/AccountMenu.tsx', '../src/app/(auth)/login/page.tsx']
  const keys = new Set()
  for (const f of files) for (const m of read(f).matchAll(/tx\(\s*(['"])((?:\\.|(?!\1).)*)\1/g)) keys.add(m[2].replace(/\\'/g, "'"))
  for (const m of read('../src/lib/account-profile.ts').matchAll(/return '([^']+)'/g)) keys.add(m[1])
  for (const lang of ['en', 'ar', 'es']) {
    const d = JSON.parse(read(`../messages/ui/${lang}.json`))
    for (const k of keys) {
      assert.ok(d[k], `${lang}: ${k}`)
      assert.equal(d[k].includes('{0}'), k.includes('{0}'), `${lang}: ${k}`)
    }
  }
})
