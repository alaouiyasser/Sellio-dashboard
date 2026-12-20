// « Sellio Confirm » (phone confirmation app, /confirm) and the merchant's « Équipe » page (20 Dec 2026).
// Run: npm test  (Node ≥ 22.18 strips the types of src/lib/confirm.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as C from '../src/lib/confirm.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('phone links: tel keeps digits and +, wa.me gets the Moroccan international number', () => {
  assert.equal(C.telHref('06 12-34 56 78'), 'tel:0612345678')
  assert.equal(C.telHref('+212 6 12 34 56 78'), 'tel:+212612345678')
  assert.equal(C.waNumber('0612345678'), '212612345678')
  assert.equal(C.waNumber('+212612345678'), '212612345678')
  assert.equal(C.waNumber('00212712345678'), '212712345678')
  assert.equal(C.waNumber('12'), null)
  const href = C.waHref('0612345678', C.waText('Salma Idrissi', 'Twins', 'Parfum ×2'))
  assert.match(href, /^https:\/\/wa\.me\/212612345678\?text=/)
  assert.match(decodeURIComponent(href.split('text=')[1]), /^Salam Salma, m3ak l'équipe mn Twins\. .*3la Parfum ×2/)
})

test('recall presets: 1 h, 3 h, this evening 19:00 (tomorrow after 18:00), tomorrow 10:00', () => {
  const morning = new Date(2026, 11, 20, 9, 30)
  const p = Object.fromEntries(C.recallPresets(morning).map((x) => [x.key, x.at]))
  assert.equal(p.h1.getTime() - morning.getTime(), 3_600_000)
  assert.equal(p.h3.getTime() - morning.getTime(), 3 * 3_600_000)
  assert.deepEqual([p.evening.getDate(), p.evening.getHours()], [20, 19])
  assert.deepEqual([p.tomorrow.getDate(), p.tomorrow.getHours()], [21, 10])
  const late = Object.fromEntries(C.recallPresets(new Date(2026, 11, 20, 18, 30)).map((x) => [x.key, x.at]))
  assert.deepEqual([late.evening.getDate(), late.evening.getHours()], [21, 19])
})

test('decision body, undo delay, next card', () => {
  const at = new Date('2026-12-20T20:00:00Z')
  assert.deepEqual(C.decisionBody('postpone', { recallAt: at, note: null }), { action: 'postpone', recallAt: '2026-12-20T20:00:00.000Z', note: null })
  assert.deepEqual(C.decisionBody('cancel', { note: 'Prix trop cher' }), { action: 'cancel', recallAt: null, note: 'Prix trop cher' })
  assert.equal(C.decisionBody('confirm').note, null)
  assert.equal(C.UNDO_MS, 5000)
  const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  assert.equal(C.nextAfter(list, 'a'), 'b')
  assert.equal(C.nextAfter(list, 'c'), 'b')
  assert.equal(C.nextAfter([{ id: 'a' }], 'a'), null)
  assert.equal(C.nextAfter(list, 'zz'), 'a')
})

test('short times, money, customer tone', () => {
  const now = Date.parse('2026-12-20T20:00:00Z')
  assert.equal(C.since('2026-12-20T19:55:00Z', now), '5 min')
  assert.equal(C.since('2026-12-20T17:00:00Z', now), '3 h')
  assert.equal(C.since('2026-12-18T20:00:00Z', now), '2 j')
  assert.equal(C.since(null, now), '')
  assert.equal(C.money(349), '349 DH')
  assert.equal(C.money(99.5), '99,50 DH')
  const c = (o) => ({ previousOrders: 3, delivered: 2, returned: 0, cancelled: 1, deliveryRate: 100, blocked: false, last: [], ...o })
  assert.equal(C.customerTone(null), 'new')
  assert.equal(C.customerTone(c({ previousOrders: 0 })), 'new')
  assert.equal(C.customerTone(c({})), 'good')
  assert.equal(C.customerTone(c({ blocked: true })), 'danger')
  assert.equal(C.customerTone(c({ returned: 2 })), 'danger')
  assert.equal(C.customerTone(c({ delivered: 0, returned: 1, deliveryRate: 0 })), 'warning')
})

test('Équipe page helpers: removed members hidden, active first; invite text carries the link', () => {
  const ms = [
    { id: 'x', status: 'disabled', created_at: '2026-12-01' }, { id: 'i', status: 'invited', created_at: '2026-12-02' },
    { id: 's', status: 'suspended', created_at: '2026-12-03' }, { id: 'a', status: 'active', created_at: '2026-12-04' },
  ]
  assert.deepEqual(C.visibleMembers(ms).map((m) => m.id), ['a', 'i', 's'])
  const t = C.inviteText('Sara B', 'Twins', 'https://app.sellioagency.com/confirm/invite#tok')
  assert.match(t, /^Salam Sara, .*dyal Twins/)
  assert.match(t, /https:\/\/app\.sellioagency\.com\/confirm\/invite#tok/)
  assert.deepEqual(C.seatSummary({ freeSeats: 1, seatPriceDh: 99, billed: true }), { free: 1, price: 99 })
  assert.deepEqual(C.seatSummary({ freeSeats: 1, seatPriceDh: 99, billed: false }), { free: 1, price: null })
  for (const s of ['active', 'invited', 'suspended', 'disabled']) assert.ok(C.MEMBER_STATUS[s].label, s)
})

test('the invite token stays in the link fragment; prices come from the API (no seat price written in the pages)', () => {
  const api = read('../src/lib/confirm-api.ts')
  assert.match(api, /`\$\{origin\}\/confirm\/invite#\$\{token\}`/)
  const page = read('../src/app/(dashboard)/equipe/page.tsx')
  assert.doesNotMatch(page, /\b99\b|\b495\b/)
  assert.match(page, /data\.pricing\.seatPriceDh/)
  const invite = read('../src/app/confirm/invite/page.tsx')
  assert.match(invite, /window\.location\.hash/)
})

test('the app is installable on its own: own manifest, own worker scope, own push subscription', () => {
  const m = JSON.parse(read('../public/confirm-manifest.webmanifest'))
  assert.equal(m.name, 'Sellio Confirm')
  assert.equal(m.start_url, '/confirm')
  assert.equal(m.scope, '/confirm')
  assert.equal(m.id, '/confirm')
  assert.match(read('../src/app/confirm/layout.tsx'), /manifest: '\/confirm-manifest\.webmanifest'/)
  assert.match(read('../src/lib/confirm-push.ts'), /register\('\/confirm-sw\.js', \{ scope: SCOPE \}\)/)
  const sw = read('../public/confirm-sw.js')
  assert.match(sw, /function safeLink\(link\)/)
  assert.match(sw, /showNotification/)
  // The dashboard's worker and its merchant pushes stay out of /confirm.
  assert.match(read('../src/components/pwa/PwaRegister.tsx'), /location\.pathname === '\/confirm' \|\| location\.pathname\.startsWith\('\/confirm\/'\)\) return/)
  assert.match(read('../src/lib/merchant-push.ts'), /if \(location\.pathname === '\/confirm' \|\| location\.pathname\.startsWith\('\/confirm\/'\)\) return/)
})

test('proxy: a confirmatrice only ever reaches /confirm; logged-out /confirm goes to its own login', () => {
  const p = read('../src/proxy.ts')
  assert.match(p, /'\/confirm\/login', '\/confirm\/invite'\]/)
  assert.match(p, /isConfirmApp\(path\) \? '\/confirm\/login' : '\/login'/)
  assert.match(p, /sellio_member === true/)
  assert.match(p, /if \(user && isMember && \(!isConfirmApp\(path\) \|\| path\.startsWith\('\/confirm\/login'\)\)\)/)
  assert.match(p, /confirm-manifest\.webmanifest\|confirm-sw\.js/)
})

test('a merchant alone uses the app too: « Connexion avec mon compte Sellio » brings him back to /confirm after login', () => {
  const login = read('../src/app/confirm/login/page.tsx')
  assert.match(login, /rememberConfirmApp\(\); window\.location\.href = '\/login'/)
  assert.match(read('../src/app/(auth)/login/page.tsx'), /window\.location\.href = afterLoginPath\(\)/)
  assert.match(read('../src/app/(auth)/auth/callback/page.tsx'), /if \(tenant\) \{ window\.location\.href = afterLoginPath\(\); return \}/)
  const after = read('../src/lib/after-login.ts')
  assert.match(after, /return v === '\/confirm' \? '\/confirm' : '\/orders'/)
})

test('decisions: 5 s to take back, sent even when the app closes meanwhile', () => {
  const app = read('../src/components/confirm/ConfirmApp.tsx')
  assert.match(app, /setTimeout\(\(\) => flush\(\), UNDO_MS\)/)
  assert.match(app, /visibilitychange[\s\S]*flush\(true\)/)
  assert.match(read('../src/lib/confirm-api.ts'), /keepalive/)
  const call = read('../src/components/confirm/CallScreen.tsx')
  assert.match(call, /confirmApi\.claim\(orderId\)/)
  assert.match(call, /if \(!decided\.current\) confirmApi\.release\(orderId\)/)
})

test('every text of the app and the Équipe page exists in en, ar and es', () => {
  const files = ['../src/components/confirm/ConfirmApp.tsx', '../src/app/confirm/login/page.tsx', '../src/components/confirm/CallScreen.tsx', '../src/app/confirm/login/page.tsx',
    '../src/app/confirm/invite/page.tsx', '../src/app/(dashboard)/equipe/page.tsx']
  const keys = new Set()
  for (const f of files) for (const m of read(f).matchAll(/tx\(\s*'((?:[^'\\]|\\.)*)'/g)) keys.add(m[1])
  for (const k of [...C.CANCEL_REASONS, ...Object.values(C.MEMBER_STATUS).map((s) => s.label)]) keys.add(k)
  for (const lang of ['en', 'ar', 'es']) {
    const d = JSON.parse(read(`../messages/ui/${lang}.json`))
    for (const k of keys) assert.ok(d[k], `${lang}: ${k}`)
  }
})

test('places: renewal picks the places ended or ending within a week, held ones first', () => {
  const seats = [
    { id: 'a', paid_until: '2027-03-01', member: null },
    { id: 'b', paid_until: '2026-12-25', member: null },
    { id: 'c', paid_until: '2026-12-20', member: { id: 'm', name: 'Sara' } },
  ]
  assert.deepEqual(C.seatsToRenew(seats, '2026-12-21').map((s) => s.id), ['c', 'b'])
  assert.equal(C.BUY_SEAT_HREF, '/billing?team=1')
  const page = readFileSync('src/app/(dashboard)/equipe/page.tsx', 'utf8')
  assert.doesNotMatch(page, /solde actions|seatActions|actionsBalance/)   // never paid from the actions balance
  assert.match(page, /href=\{BUY_SEAT_HREF\}/)
})
