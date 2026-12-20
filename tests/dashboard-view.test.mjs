// Tableau de bord (founder's ask, 20 Dec 2026): compact period button, « À faire maintenant », four figures with
// their change; order page with the customer and products on top, details and fees at the bottom.
// Run: npm test  (Node ≥ 22.18 strips the types of src/lib/dashboard-view.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as D from '../src/lib/dashboard-view.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const now = new Date('2026-12-20T12:00:00Z')

test('« À faire maintenant »: one count per kind of open order', () => {
  const c = D.todoCounts([
    { status: 'awaiting_manual_confirm' }, { status: 'unreachable' }, { status: 'postponed' },
    { status: 'awaiting_merchant_change' },
    { status: 'confirmed' }, { status: 'confirmed', delivery_tracking_code: 'ABC' }, { status: 'confirmed', carrier_code_pending: true },
    { status: 'needs_merchant_confirm' },
    { status: 'in_delivery', out_for_delivery_at: '2026-12-10T10:00:00Z' }, { status: 'in_delivery', out_for_delivery_at: '2026-12-19T10:00:00Z' }, { status: 'in_delivery' },
  ], now)
  assert.deepEqual(c, { toCall: 3, changes: 1, toShip: 1, toSettle: 1, late: 1 })
  for (const k of D.TODO_ORDER) assert.match(D.TODO[k].href, /^\/orders\?group=(to_call|pending|confirmed|shipping)$/, k)
  for (const s of ['awaiting_manual_confirm', 'awaiting_merchant_change', 'confirmed', 'needs_merchant_confirm', 'in_delivery']) assert.ok(D.TODO_STATUSES.includes(s), s)
})

test('figures: confirmation over received, delivery over parcels that reached an end, delivered revenue', () => {
  const k = D.kpisOf([
    { status: 'delivered', total_price: '200' }, { status: 'delivered', total_price: 150 }, { status: 'returned', total_price: 100 },
    { status: 'in_delivery' }, { status: 'canceled' }, { status: 'pending' }, { status: 'pending', confirmed_at: '2026-12-01' },
  ])
  assert.equal(k.total, 7)
  assert.equal(k.confirmed, 5)
  assert.equal(k.cancelled, 1)
  assert.equal(k.confirmRate, 71.4)
  assert.equal(k.deliveryRate, 66.7)
  assert.equal(k.revenue, 350)
  assert.deepEqual(D.kpisOf([]), { total: 0, confirmed: 0, cancelled: 0, delivered: 0, returned: 0, revenue: 0, confirmRate: null, deliveryRate: null })
})

test('changes against the previous period', () => {
  assert.equal(D.changeOf(120, 100, 'amount'), 20)
  assert.equal(D.changeOf(80, 0, 'amount'), null)
  assert.equal(D.changeOf(72.5, 70, 'rate'), 2.5)
  assert.equal(D.changeOf(null, 70, 'rate'), null)
  const p = D.previousPeriod({ from: new Date('2026-12-10T00:00:00Z'), to: new Date('2026-12-20T00:00:00Z') })
  assert.equal(p.from.toISOString(), '2026-11-30T00:00:00.000Z')
  assert.equal(p.to.toISOString(), '2026-12-10T00:00:00.000Z')
})

test('dashboard: period in the header, no duplicate plan pill, no pie, no big banner, customers moved to Analyse clients', () => {
  const page = read('../src/app/(dashboard)/dashboard/page.tsx')
  assert.match(page, /end=\{<PeriodFilter value=\{period\} onChange=\{setPeriod\} \/>\}/)
  assert.ok(!page.includes('StatusPie'), 'pie removed')
  assert.ok(!page.includes("tx(PLAN_LABEL"), 'plan pill removed (the top bar shows the balances)')
  assert.ok(!page.includes("t('top.clients')"), 'top clients moved')
  assert.match(page, /href="\/clients"/)
  assert.match(page, /tx\('À faire maintenant'\)/)
  // The orders list opens on the group a tile links to.
  assert.match(read('../src/app/(dashboard)/orders/page.tsx'), /useSearchParams\(\)\.get\('group'\)/)
})

test('period: one compact button with the range, the choices in a menu', () => {
  const f = read('../src/components/common/PeriodFilter.tsx')
  assert.match(f, /aria-haspopup="dialog"/)
  assert.match(f, /aria-expanded=\{open\}/)
  assert.match(f, /key === 'Escape'/)
})

test('order page: customer and products first, actions beside them, fees and archive at the bottom', () => {
  const p = read('../src/app/(dashboard)/orders/[id]/page.tsx')
  assert.match(p, /gridTemplateAreas: isMobile \? '"client" "side" "rest"' : '"client side" "rest side"'/)
  const at = (s) => { const i = p.indexOf(s); assert.ok(i >= 0, s); return i }
  assert.ok(at('aria-label={tx("Client et commande")}') < at('<ManualConfirm'))
  assert.ok(at('<ManualConfirm') < at('part="calls"'))
  assert.ok(at('part="calls"') < at('part="fees"'))
  assert.ok(at('part="fees"') < at('<OrderArchivePanel'))
  assert.match(p, /href=\{telHref\(deliveryPhone \|\| phone\)\}/)
  assert.match(p, /href=\{waHref\(phone\)\}/)
  assert.match(read('../src/components/billing/OrderBillingLog.tsx'), /part = 'all'/)
})

test('new texts exist in en, ar and es', () => {
  const keys = new Set()
  for (const f of ['../src/app/(dashboard)/dashboard/page.tsx', '../src/components/common/PeriodFilter.tsx']) {
    for (const m of read(f).matchAll(/tx\(\s*'((?:[^'\\]|\\.)*)'/g)) keys.add(m[1])
  }
  for (const k of D.TODO_ORDER) { keys.add(D.TODO[k].label); keys.add(D.TODO[k].hint) }
  for (const k of ['Client et commande', 'Détails de la commande', 'Appeler']) keys.add(k)
  for (const lang of ['en', 'ar', 'es']) {
    const d = JSON.parse(read(`../messages/ui/${lang}.json`))
    for (const k of keys) assert.ok(d[k], `${lang}: ${k}`)
  }
})
