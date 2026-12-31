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
  assert.equal(m.name, 'Sellio Confirmation')
  assert.equal(m.start_url, '/confirm')
  assert.equal(m.scope, '/confirm')
  assert.equal(m.id, '/confirm')
  assert.match(read('../src/app/confirm/layout.tsx'), /manifest: '\/confirm-manifest\.webmanifest'/)
  assert.match(read('../src/lib/confirm-push.ts'), /register\('\/confirm-sw\.js', \{ scope: SCOPE, updateViaCache: 'none' \}\)/)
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
  assert.match(call, /if \(!decided\.current && renew\) confirmApi\.release\(orderId\)/)   // only an order it took (decidable)
})

test('every text of the app and the Équipe page exists in en, ar and es', () => {
  const files = ['../src/components/confirm/ConfirmApp.tsx', '../src/app/confirm/login/page.tsx', '../src/components/confirm/CallScreen.tsx', '../src/app/confirm/login/page.tsx',
    '../src/app/confirm/invite/page.tsx', '../src/app/(dashboard)/equipe/page.tsx', '../src/components/confirm/TeamTabs.tsx', '../src/components/confirm/ScanBox.tsx',
    '../src/components/team/EquipeTabs.tsx', '../src/components/team/PerfBits.tsx', '../src/app/(dashboard)/equipe/performance/page.tsx',
    '../src/app/(dashboard)/equipe/performance/[key]/page.tsx', '../src/components/billing/RechargeDialog.tsx', '../src/components/billing/OrderBillingLog.tsx',
    '../src/components/confirm/DeliveryTab.tsx', '../src/components/confirm/HomeTab.tsx', '../src/components/confirm/OrdersTab.tsx', '../src/components/confirm/BottomNav.tsx', '../src/components/confirm/InstallCard.tsx',
    '../src/components/confirm/NotifySettings.tsx', '../src/components/confirm/AfterConfirm.tsx',
    '../src/components/confirm/LiveBoard.tsx', '../src/components/confirm/UpsellTab.tsx']
  const keys = new Set()
  for (const f of files) for (const m of read(f).matchAll(/tx\(\s*'((?:[^'\\]|\\.)*)'/g)) keys.add(m[1])
  for (const k of [...C.CANCEL_REASONS, ...Object.values(C.MEMBER_STATUS).map((s) => s.label)]) keys.add(k)
  for (const k of [...Object.values(C.ROLE_LABEL), ...Object.values(C.PERMISSION_LABEL), ...Object.values(C.FOLLOW_LABEL), ...C.PERF_PERIODS.map((p) => p.label),
    ...Object.values(C.NAV_LABEL), ...Object.values(C.PROBLEM_LABEL), ...C.ORDER_CHIPS.map((c) => c.label),
    ...Object.values(C.TEAM_PUSH_LABEL).flatMap((l) => [l.title, l.hint])]) keys.add(k)
  for (const f of ['../src/components/confirm/ConfirmApp.tsx', '../src/app/(dashboard)/equipe/performance/[key]/page.tsx', '../src/components/confirm/DeliveryTab.tsx', '../src/components/confirm/HomeTab.tsx']) {
    for (const m of read(f).matchAll(/(?:label|[a-z]+): '((?:[^'\\]|\\.)*)'/g)) if (/[A-ZÀ-ÿ]/.test(m[1][0]) && /[a-zà-ÿ]/.test(m[1]) && !m[1].includes('/')) keys.add(m[1])
  }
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

test('roles: each user sees only the tabs of her permissions', () => {
  assert.deepEqual(C.tabsFor(C.ROLE_DEFAULTS.confirmation), ['todo', 'recall', 'today'])
  assert.deepEqual(C.tabsFor(C.ROLE_DEFAULTS.emballage), ['pack', 'returns', 'today'])
  assert.deepEqual(C.tabsFor(C.ROLE_DEFAULTS.suivi), ['follow', 'today'])
  assert.deepEqual(C.tabsFor(C.ROLE_DEFAULTS.retours), ['returns', 'today'])
  assert.deepEqual(C.sortPerms(['ship', 'x', 'confirm', 'confirm']), ['confirm', 'ship'])
  const app = read('../src/components/confirm/ConfirmApp.tsx')
  assert.match(app, /me\.tabs/)
})

test('call time is an estimate, counted only when the dialer opened, at most one hour', () => {
  const t0 = Date.parse('2026-12-21T10:00:00Z')
  assert.equal(C.callTiming(t0, false, t0 + 60_000), null)
  assert.equal(C.callTiming(null, true, t0), null)
  assert.deepEqual(C.callTiming(t0, true, t0 + 95_000), { callMs: 95_000, callStartedAt: '2026-12-21T10:00:00.000Z' })
  assert.equal(C.callTiming(t0, true, t0 + 3_600_001), null)
  assert.equal(C.fmtDuration(45_000), '45 s')
  assert.equal(C.fmtDuration(12 * 60_000), '12 min')
  assert.equal(C.fmtMinutes(65), '1 h 05')
  assert.equal(C.pct(null), '—')
})

test('packing: a scanned carrier label is compared in a fixed form', () => {
  assert.equal(C.cleanScan(' ozn-1234 56 '), 'OZN123456')
  assert.equal(C.cleanScan('12'), null)
  const tabs = read('../src/components/confirm/TeamTabs.tsx')
  assert.doesNotMatch(tabs, /window\.print|printLabel/)   // labels are printed on the carrier's platform, never by Sellio
})

test('performance periods: today starts at midnight in Casablanca', () => {
  const now = new Date('2026-12-21T15:30:00Z')
  assert.equal(C.casablancaDayStartIso(now), '2026-12-21T00:00:00.000Z')
  assert.equal(C.perfRange('7', now).from, '2026-12-14T15:30:00.000Z')
  assert.equal(C.perfRange('today', now).to, now.toISOString())
})

test('Équipe has two branches: the team overview links each user to her own page', () => {
  const team = read('../src/app/(dashboard)/equipe/performance/page.tsx')
  assert.match(team, /href=\{`\/equipe\/performance\/\$\{u\.key\}`\}/)
  assert.match(team, /teamApi\.performance/)
  assert.doesNotMatch(team, /agent|Adam/i)   // the AI agent stays on its own page, never mixed with the team
  const person = read('../src/app/(dashboard)/equipe/performance/[key]/page.tsx')
  assert.match(person, /teamApi\.person\(key/)
  assert.match(read('../src/components/team/EquipeTabs.tsx'), /\/equipe\/performance/)
})

test('a user saved before the roles SQL (« confirmatrice ») shows as Confirmation', () => {
  assert.equal(C.roleKey('confirmatrice'), 'confirmation')
  assert.equal(C.roleKey('suivi'), 'suivi')
})

test('orders with the AI agent show in « À appeler » apart, with when they come to the team', () => {
  assert.equal(C.minutesUntil('2026-12-22T19:39:00Z', Date.parse('2026-12-22T18:48:10Z')), 51)
  assert.equal(C.minutesUntil('2026-12-22T18:00:00Z', Date.parse('2026-12-22T18:48:10Z')), 1)
  const app = read('../src/components/confirm/ConfirmApp.tsx')
  assert.match(app, /visible\(data\?\.ai\)/)
  assert.match(app, /<AiList list=\{withAi\} onOpen=\{setOpenId\} alone \/>/)   // never « Rien à appeler » while the AI holds orders
  assert.doesNotMatch(app, /min-w-\[5\.5rem\] flex-1 shrink-0/)                  // tabs sized to their text (no overlap on a phone)
})

test('phone menu: the language is four buttons, not a dropdown that opens off the screen', () => {
  const shell = read('../src/components/layout/AppShell.tsx')
  assert.match(shell, /<LangSwitcher inline \/>/)
  assert.match(read('../src/components/layout/LangSwitcher.tsx'), /role="radiogroup"/)
})

test('phone app: the merchant gets Accueil, Commandes, Confirmer, Livraison, Plus; a team user her tabs then Plus', () => {
  assert.deepEqual(C.navFor({ isOwner: true, perms: [] }), ['home', 'orders', 'confirm', 'delivery', 'more'])
  assert.deepEqual(C.navFor({ isOwner: false, perms: C.ROLE_DEFAULTS.confirmation }), ['confirm', 'more'])
  assert.deepEqual(C.navFor({ isOwner: false, perms: C.ROLE_DEFAULTS.emballage }), ['pack', 'returns', 'more'])
  assert.deepEqual(C.navFor({ isOwner: false, perms: C.ROLE_DEFAULTS.suivi }), ['delivery', 'more'])
  assert.ok(C.navFor({ isOwner: false, perms: ['confirm', 'pack', 'follow', 'returns'] }).length <= 5)
  const app = read('../src/components/confirm/ConfirmApp.tsx')
  assert.match(app, /<BottomNav items=\{items\}/)
  assert.match(app, /<HomeTab /)
  assert.match(app, /<OrdersTab /)
  assert.match(app, /<DeliveryTab /)
})

test('orders search: user text cannot break the filter', () => {
  assert.equal(C.searchTerm(' Sara, (0612) % * '), 'Sara 0612')
  assert.equal(C.searchTerm('a'.repeat(80)).length, 60)
})

test('Livraison: problems first by kind, message ready for the carrier, labels never printed by Sellio', () => {
  const t = C.carrierRelaunchText({ tracking: 'OZN123', name: 'Sara', phone: '0612345678', city: 'Tanger' }, 'Nouvelle adresse : Rue 5')
  assert.match(t, /Tracking : OZN123/)
  assert.match(t, /Sara · 0612345678 · Tanger/)
  assert.match(t, /Info : Nouvelle adresse : Rue 5/)
  assert.deepEqual(Object.keys(C.PROBLEM_LABEL), ['declared', 'attempt', 'carrier_cancel', 'stuck'])
  const tab = read('../src/components/confirm/DeliveryTab.tsx')
  assert.match(tab, /needsNote: true/)            // « Nouvelle adresse » asks the address in the note
  assert.match(tab, /confirmApi\.followCall/)
})

test('notifications for each event: labels, saved choices and links from a notification', () => {
  assert.deepEqual(Object.keys(C.TEAM_PUSH_LABEL), [...C.TEAM_PUSH_KINDS])
  assert.deepEqual(C.TEAM_PUSH_KINDS, ['new_order', 'ai_no_answer', 'recall_due', 'to_pack', 'delivery_problem', 'returned'])
  assert.equal(C.kindsToSave(['new_order', 'recall_due'], ['new_order', 'recall_due']), null, 'all on = null (all)')
  assert.deepEqual(C.kindsToSave(['new_order'], ['new_order', 'recall_due']), ['new_order'])
  assert.deepEqual(C.kindsToSave([], ['to_pack']), [])
  const id = '11111111-1111-4111-8111-111111111111'
  assert.deepEqual(C.deepLinkOf(`?o=${id}`), { nav: null, orderId: id })
  assert.deepEqual(C.deepLinkOf(`?tab=delivery&o=${id}`), { nav: 'delivery', orderId: id })
  assert.deepEqual(C.deepLinkOf('?tab=pack'), { nav: 'pack', orderId: null })
  assert.deepEqual(C.deepLinkOf('?tab=admin&o=x'), { nav: null, orderId: null })
  const app = read('../src/components/confirm/ConfirmApp.tsx')
  assert.match(app, /deepLinkOf\(window\.location\.search\)/)
  assert.match(app, /\{push === 'on' && <NotifySettings \/>\}/)
  assert.match(app, /focusId=\{focusId\}/)
  const n = read('../src/components/confirm/NotifySettings.tsx')
  assert.match(n, /confirmApi\.savePushKinds\(endpoint, kindsToSave\(next, offered\)\)/)
  assert.match(n, /if \(!r\.saved\)/)
  assert.match(read('../src/lib/confirm-api.ts'), /'\/confirm\/push\/kinds\/read', \{ endpoint \}/)
})

test('emballage, livraison, retours polish: carriers, search, next parcel, product checklist, returns on the way', () => {
  assert.deepEqual(C.carrierCounts([{ carrier: 'Ozon' }, { carrier: 'Cathedis' }, { carrier: 'Ozon' }, { carrier: null }]),
    [{ name: 'Ozon', count: 2 }, { name: 'Cathedis', count: 1 }, { name: '—', count: 1 }])
  const p = { name: 'Salma Idrissi', phone: '0612345678', city: 'Tétouan', tracking: 'OZ123', products: 'Parfum Oud' }
  assert.equal(C.matchesParcel(p, 'tetouan'), true)
  assert.equal(C.matchesParcel(p, 'oz123'), true)
  assert.equal(C.matchesParcel(p, '5678'), true)
  assert.equal(C.matchesParcel(p, '56'), false)
  assert.equal(C.matchesParcel(p, 'rabat'), false)
  assert.equal(C.matchesParcel(p, '  '), true)
  const list = [{ id: 'a', lastCall: null }, { id: 'b', lastCall: { at: 1 } }, { id: 'c', lastCall: null }]
  assert.equal(C.nextParcel(list, 'a')?.id, 'c')
  assert.equal(C.nextParcel(list, 'c')?.id, 'a')
  assert.equal(C.nextParcel([{ id: 'a', lastCall: null }], 'a'), null)
  assert.equal(C.packReady(1, 0), true)
  assert.equal(C.packReady(3, 2), false)
  assert.equal(C.packReady(3, 3), true)
  const team = read('../src/components/confirm/TeamTabs.tsx')
  assert.match(team, /disabled=\{busy \|\| !ready\}/)
  assert.match(team, /confirmApi\.returnReceived\(o\.id\)/)
  assert.match(team, /carrierCounts\(list \?\? \[\]\)/)
  const del = read('../src/components/confirm/DeliveryTab.tsx')
  assert.match(del, /setOpen\(nextParcel\(problems, open\.id\)\)/)
  assert.match(del, /matchesParcel\(o, q\)/)
  for (const f of ['../src/components/confirm/TeamTabs.tsx', '../src/components/confirm/DeliveryTab.tsx']) {
    for (const lang of ['en', 'ar', 'es']) {
      const d = JSON.parse(read(`../messages/ui/${lang}.json`))
      for (const m of read(f).matchAll(/tx\(\s*'((?:[^'\\]|\\.)*)'/g)) assert.ok(d[m[1]], `${lang}: ${m[1]}`)
    }
  }
})

test('after « Confirmer »: parcel and tracking link before the next order; swipe between orders', () => {
  // Up and down like Reels (founder, 30 Dec 2026): up = next, down = previous, only from the sheet's edge.
  assert.equal(C.swipeDir(10, -100), 'next')
  assert.equal(C.swipeDir(-20, 100), 'prev')
  assert.equal(C.swipeDir(0, -50), null, 'too short')
  assert.equal(C.swipeDir(-100, -90), null, 'mostly sideways')
  assert.equal(C.swipeDir(0, -100, { atTop: true, atBottom: false }), null, 'still reading the sheet: it scrolls')
  assert.equal(C.swipeDir(0, 100, { atTop: false, atBottom: true }), null, 'not at the top: it scrolls back up')
  assert.deepEqual(C.scrollEdge(0, 800, 800), { atTop: true, atBottom: true })
  assert.deepEqual(C.scrollEdge(300, 800, 2000), { atTop: false, atBottom: false })
  assert.deepEqual(C.scrollEdge(1199, 800, 2000), { atTop: false, atBottom: true })
  const l = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  assert.deepEqual(C.neighbours(l, 'b'), { prev: 'a', next: 'c', pos: 2, total: 3 })
  assert.deepEqual(C.neighbours(l, 'a'), { prev: null, next: 'b', pos: 1, total: 3 })
  assert.deepEqual(C.neighbours(l, 'z'), { prev: null, next: null, pos: 0, total: 3 })
  assert.equal(C.safeWaUrl('https://wa.me/212612345678?text=Salam'), 'https://wa.me/212612345678?text=Salam')
  assert.equal(C.safeWaUrl('https://evil.example/?text=x'), null)
  assert.equal(C.safeWaUrl('javascript:alert(1)'), null)
  const app = read('../src/components/confirm/ConfirmApp.tsx')
  assert.match(app, /if \(decision\.body\.action === 'confirm'\) \{\s*(\/\/[^\n]*\n\s*)+setAfter\(/)
  assert.match(app, /<AfterConfirm key=\{after\.orderId\}/)
  assert.match(app, /nav=\{around \? \{ \.\.\.around, go: \(id, dir\) => \{ setEnter\(dir\); setOpenId\(id\) \} \} : undefined\}/)
  const after = read('../src/components/confirm/AfterConfirm.tsx')
  assert.match(after, /confirmApi\.afterConfirm\(orderId\)/)
  assert.match(after, /if \(r\?\.step === 'sending'\)/)
  assert.match(after, /confirmApi\.ship\(orderId\)/)
  assert.match(after, /safeWaUrl\(d\?\.share\?\.whatsappUrl\)/)
  assert.match(after, /\(facultatif\)/)
  const call = read('../src/components/confirm/CallScreen.tsx')
  assert.match(call, /swipeDir\(e\.changedTouches\[0\]!\.clientX - s0\.x, e\.changedTouches\[0\]!\.clientY - s0\.y, s0\.edge\)/)
  assert.match(call, /closest\('input, textarea, select, \[data-no-swipe\]'\)/)
})

test('week 3 picks: injoignable count, double orders, live board, upsell page', () => {
  assert.equal(C.unreachableLabel(0), null)
  assert.equal(C.unreachableLabel(3), 3)
  const list = [{ id: 'a', siblings: ['c'] }, { id: 'b' }, { id: 'c', siblings: ['a'] }, { id: 'd' }]
  assert.deepEqual(C.groupSiblings(list).map((c) => c.id), ['a', 'c', 'b', 'd'])
  assert.equal(C.nextAfterWithSiblings(C.groupSiblings(list), 'a'), 'c')
  assert.equal(C.nextAfterWithSiblings(C.groupSiblings(list), 'b'), 'd')
  assert.equal(C.durationLabel(35), '35 min')
  assert.equal(C.durationLabel(80), '1 h 20')
  assert.equal(C.durationLabel(120), '2 h')
  const u = { product: 'Parfum Oud', offer: { extraQty: 1, extra: 99, normal: 199, newTotal: 298 } }
  assert.match(C.upsellWaText('Salma Idrissi', 'Twins', u), /^Salam Salma, .*zid 1 mn Parfum Oud b 99 DH .*298 DH/)
  const app = read('../src/components/confirm/ConfirmApp.tsx')
  assert.match(app, /groupSiblings\(visible\(data\?\.todo\)\)/)
  assert.match(app, /\{me\?\.isOwner && <div className="mb-4"><LiveBoard onOpen=\{setOpenId\} \/><\/div>\}/)
  assert.match(app, /seg === 'upsell' && <UpsellTab /)
  assert.match(app, /tx\('Injoignable \{0\} fois', \[c\.attempts\]\)/)
  const up = read('../src/components/confirm/UpsellTab.tsx')
  assert.match(up, /confirmApi\.upsellResult\(u\.id, accepted\)/)
  assert.match(read('../src/app/(dashboard)/equipe/page.tsx'), /<LiveBoard \/>/)
  assert.match(read('../src/components/confirm/CallScreen.tsx'), /chaque commande se décide à part/)
})

test('a confirmation never waits (founder, 30 Dec 2026): sent at once, next order free, error shown if refused', () => {
  const app = read('../src/components/confirm/ConfirmApp.tsx')
  const fn = app.slice(app.indexOf('function onDecide'), app.indexOf('function afterNext'))
  const conf = fn.slice(fn.indexOf("if (decision.body.action === 'confirm')"))
  assert.ok(conf.indexOf('void send(') > 0 && conf.indexOf('void send(') < conf.indexOf('return'), 'sent right away, no 5 s wait')
  assert.ok(fn.indexOf('UNDO_MS') > fn.indexOf("if (decision.body.action === 'confirm')"), 'the undo wait stays for the other decisions only')
  assert.match(app, /toast\.error\(p\.decision\.name \? `\$\{p\.decision\.name\} · \$\{why\}` : why/)
  const after = read('../src/components/confirm/AfterConfirm.tsx')
  assert.doesNotMatch(after, /La confirmation part dans/)
  assert.doesNotMatch(after, /phase !== 'pending' && \(/, '« Commande suivante » is there from the first second')
})

test('the confirmation space: in the menu, installed apart as « Confirmation », accounts given by the merchant', () => {
  const shell = read('../src/components/layout/AppShell.tsx')
  assert.match(shell, /\{ href: '\/confirm', icon: PhoneCall, label: tx\('Confirmation'\) \}/)
  const m = JSON.parse(read('../public/confirm-manifest.webmanifest'))
  assert.equal(m.short_name, 'Confirmation')
  assert.equal(m.id, '/confirm', 'phones that installed it keep it')
  const p = C.newPassword()
  assert.match(p, /^[a-hj-km-np-z2-9]{4}-[a-hj-km-np-z2-9]{4}$/)
  assert.notEqual(C.newPassword(), p)
  const t = C.credentialsText('Salma Idrissi', 'Nexa', 'https://app.sellioagency.com/confirm/login', '0612345678', 'k7m2-q9fa')
  for (const part of ['Bonjour Salma', 'de Nexa', '/confirm/login', 'Identifiant : 0612345678', 'Mot de passe : k7m2-q9fa']) assert.ok(t.includes(part), part)
  const page = read('../src/app/(dashboard)/equipe/page.tsx')
  assert.match(page, /teamApi\.add\(\{ name, phone, password: password\.trim\(\), \.\.\.body \}\)/)
  assert.match(page, /teamApi\.setPassword\(m\.id, password\.trim\(\)\)/)
})
