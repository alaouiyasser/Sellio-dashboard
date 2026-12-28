// Stay signed in (30 days without a visit), « Dernière utilisation », and the founder's one-time login link (26 Dec 2026).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as P from '../src/lib/session-policy.ts'
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const DAY = 86_400_000

test('inactivity: signed out only after 30 days without a visit; a missing or odd cookie never signs anyone out', () => {
  const now = Date.parse('2026-12-27T00:00:00Z')
  assert.equal(P.INACTIVITY_DAYS, 30)
  assert.equal(P.inactiveTooLong(String(now - 29 * DAY), now), false)
  assert.equal(P.inactiveTooLong(String(now - 31 * DAY), now), true)
  for (const v of [undefined, null, '', 'abc', '0', String(now + 5 * DAY)]) assert.equal(P.inactiveTooLong(v, now), false, String(v))
  assert.equal(P.seenNeedsRefresh(undefined, now), true)
  assert.equal(P.seenNeedsRefresh(String(now - 2 * 3600_000), now), false)       // written at most once a day
  assert.equal(P.seenNeedsRefresh(String(now - 2 * DAY), now), true)
  assert.equal(P.staleSaved(now - 31 * DAY, now), true)
  assert.equal(P.staleSaved(now - DAY, now), false)
  assert.equal(P.staleSaved(0, now), false)
})

test('« Dernière utilisation »: the way in and the account, never a password; junk ignored', () => {
  assert.deepEqual(P.parseLastLogin(JSON.stringify({ method: 'phone', at: 5, userId: '11111111-1111-4111-8111-111111111111', password: 'x' })),
    { method: 'phone', at: 5, userId: '11111111-1111-4111-8111-111111111111' })
  assert.equal(P.parseLastLogin('{"method":"sms","at":1}'), null)
  assert.equal(P.parseLastLogin('not json'), null)
  assert.deepEqual(P.parseLastLogin('{"method":"google","at":1,"userId":"<script>"}'), { method: 'google', at: 1 })
  const src = read('../src/lib/session-policy.ts')
  assert.doesNotMatch(src.replace(/\/\/.*$/gm, ''), /password/i)
})

test('login link token: only from the #fragment, only the expected characters', () => {
  assert.equal(P.linkToken('#t=' + 'a1'.repeat(28)), 'a1'.repeat(28))
  assert.equal(P.linkToken('#t=abc'), null)
  assert.equal(P.linkToken('#t=' + 'a'.repeat(40) + '&x=1'), null)
  assert.equal(P.linkToken(''), null)
  const page = read('../src/app/(auth)/auth/lien/page.tsx')
  assert.match(page, /window\.history\.replaceState\(null, '', window\.location\.pathname\)/)   // out of the address bar first
  // Never spent on load (link previews): the token is used only inside open(), which only the button calls.
  // The page's effect only asks what the link is (/check), never spends it (/use, verifyOtp).
  const effects = page.match(/useEffect\(\(\) => \{[\s\S]*?\n  \}, \[[^\]]*\]\)/g) ?? []
  assert.ok(effects.length >= 1)
  assert.ok(effects.every((e) => !/openWithLoginLink|verifyOtp|login-link\/use/.test(e)))
  assert.match(page, /login-link\/check/)
  assert.equal((page.match(/openWithLoginLink\(/g) ?? []).length, 1)
  assert.match(page, /async function open\(\) \{[\s\S]*openWithLoginLink\(token\)/)
  assert.match(page, /onClick=\{open\}/)
  const sw = read('../src/lib/account-switch.ts')
  // Checked with a client that touches nothing here first, so a dead link never signs anyone out.
  assert.match(sw, /const probe = detachedClient\(\)/)
  assert.match(sw, /probe\.auth\.verifyOtp\(\{ token_hash: token, type: 'magiclink' \}\)/)
  assert.match(sw, /\/api\/auth\/login-link\/use/)
  const open = sw.slice(sw.indexOf('export async function openWithLoginLink'))
  assert.ok(open.indexOf('sessionFromLink(token)') < open.indexOf('parkActive()'))
})

test('the server asks the login again after 30 days and keeps /auth links out of it; the founder gets the link at hand', () => {
  const proxy = read('../src/proxy.ts')
  assert.match(proxy, /if \(user && !path\.startsWith\('\/auth'\) && inactiveTooLong\(seen\)\)/)
  assert.match(proxy, /new URL\('\/login\?inactif=1', request\.url\)/)
  const login = read('../src/app/(auth)/login/page.tsx')
  assert.match(login, /const isExpired = \(a: SavedAccount\) => a\.expired \|\| !a\.session \|\| staleSaved\(a\.lastUsedAt\)/)
  assert.match(login, /writeLastLogin\(login\.endsWith\('@phone\.sellioagency\.com'\) \? 'phone' : 'email'/)
  assert.match(login, /\{lastHere && <LastUsedPill \/>\}/)
  const calls = read('../src/app/admin/stores/page.tsx')
  assert.match(calls, /<LoginLinkButton tenantId=\{a\.tenantId\} compact \/>/)
  const card = read('../src/components/admin/LoginLinkButton.tsx')
  assert.match(card, /\$\{base\}\?text=\$\{encodeURIComponent\(text\)\}/)
  for (const l of ['ar', 'en', 'es']) assert.ok(JSON.parse(read(`../messages/ui/${l}.json`))['Ouvrir mon compte Sellio'], l)
})

test('the WhatsApp message for the login link is French and professional, the link on its own line', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../src/components/admin/LoginLinkButton.tsx', import.meta.url), 'utf8')
  assert.match(src, /Bonjour\$\{name\.trim\(\) \? ` \$\{name\.trim\(\)\}` : ''\}, votre compte Sellio est prêt\./)
  assert.doesNotMatch(src, /Salam|dyalek|7el had/)
})

test('the WhatsApp message gives 7 days and app.sellioagency.com for later', () => {
  const src = read('../src/components/admin/LoginLinkButton.tsx')
  assert.match(src, /valable \$\{days\} jours, une seule fois/)
  assert.match(src, /Ensuite, votre dashboard est toujours sur app\.sellioagency\.com/)
})
