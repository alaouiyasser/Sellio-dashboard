// Prévisions: settings kept in the browser, the query sent to the API, how figures are written, stock filters,
// the supplier order list (CSV), nav entry, API path, and four languages in sync.
// Run: npm test  (node --test; Node ≥ 22.18 strips the types of src/lib/forecast.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as F from '../src/lib/forecast.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('supplier delay 0..120 and days to cover 1..180, whole days only', () => {
  assert.equal(F.parseLead('0'), 0)
  assert.equal(F.parseLead('120'), 120)
  assert.equal(F.parseLead('121'), null)
  assert.equal(F.parseLead('-1'), null)
  assert.equal(F.parseLead('2.5'), null)
  assert.equal(F.parseLead(''), null)
  assert.equal(F.parseLead('  '), null)
  assert.equal(F.parseCover('0'), null)
  assert.equal(F.parseCover('1'), 1)
  assert.equal(F.parseCover('180'), 180)
  assert.equal(F.parseCover('181'), null)
  assert.equal(F.parseCover(undefined), null)
})

test('saved settings: defaults when missing, broken or out of range', () => {
  assert.deepEqual(F.readSettings(null), { leadDays: 7, coverDays: 30 })
  assert.deepEqual(F.readSettings('{oops'), { leadDays: 7, coverDays: 30 })
  assert.deepEqual(F.readSettings('{"leadDays":500,"coverDays":0}'), { leadDays: 7, coverDays: 30 })
  assert.deepEqual(F.readSettings(F.writeSettings({ leadDays: 14, coverDays: 60 })), { leadDays: 14, coverDays: 60 })
  assert.equal(F.forecastQuery(7, { leadDays: 3, coverDays: 45 }), '?horizon=7&leadDays=3&coverDays=45')
})

test('figures: rates, trends, counts and pace as the merchant reads them', () => {
  assert.equal(F.pctText(null), '—')
  assert.equal(F.pctText(0.876), '88 %')
  assert.equal(F.trendText(null), null)
  assert.equal(F.trendText(0.4), '=')
  assert.equal(F.trendText(12.5), '+13 %')
  assert.equal(F.trendText(-40), '−40 %')
  assert.equal(F.trendTone(-40), 'down')
  assert.equal(F.trendTone(0.2), 'flat')
  assert.equal(F.trendTone(3), 'up')
  assert.equal(F.trendTone(null), null)
  assert.equal(F.countText(null), '—')
  assert.equal(F.countText(0.44, 'en'), '0.4')
  assert.equal(F.countText(12.6, 'en'), '13')
  assert.deepEqual(F.paceParts(0), { kind: 'none' })
  assert.deepEqual(F.paceParts(2.46), { kind: 'per_day', value: 2.5 })
  assert.deepEqual(F.paceParts(0.25), { kind: 'every', days: 4 })
  assert.deepEqual(F.paceParts(0.9), { kind: 'every', days: 2 })
  assert.equal(F.daysLeftWhole(6.8), 6)
  assert.equal(F.daysLeftWhole(-1), 0)
  assert.equal(F.daysLeftWhole(null), null)
  assert.equal(F.daysBetween('2026-12-14', '2026-12-21'), 7)
  assert.equal(F.daysBetween('2026-12-30T10:00:00Z', '2027-01-02'), 3)
})

test('stock filters and their counts', () => {
  assert.ok(F.matchesStockFilter('out', 'urgent'))
  assert.ok(F.matchesStockFilter('order_now', 'urgent'))
  assert.ok(!F.matchesStockFilter('soon', 'urgent'))
  assert.ok(F.matchesStockFilter('soon', 'soon'))
  assert.ok(F.matchesStockFilter('no_sales', 'all'))
  const summary = { variants: 10, out: 1, order_now: 2, soon: 3, ok: 3, no_sales: 1 }
  assert.equal(F.countFor(summary, 'all'), 10)
  assert.equal(F.countFor(summary, 'urgent'), 3)
  assert.equal(F.countFor(summary, 'ok'), 3)
  for (const f of F.STOCK_FILTERS) assert.ok(F.STOCK_FILTER_LABEL[f])
})

test('supplier list: only what needs ordering, values with ; or quotes escaped', () => {
  const base = { productRef: 'x', variantId: 'v', stock: 2, pace: 1, daysLeft: 2, stockoutOn: '2026-12-16', status: 'order_now' }
  const csv = F.orderListCsv([
    { ...base, productName: 'Sac "cuir"; noir', variant: 'M', sku: 'S1', toOrder: 35, orderBy: '2026-12-09' },
    { ...base, productName: 'Montre', variant: null, sku: null, toOrder: 0, orderBy: null },
  ], ['Produit', 'Variante', 'SKU', 'Stock', 'À commander', 'Commander avant le'])
  const lines = csv.split('\n')
  assert.equal(lines.length, 2)
  assert.equal(lines[1], '"Sac ""cuir""; noir";M;S1;2;35;2026-12-09')
})

test('Prévisions is in the menu and calls GET /api/forecast', () => {
  assert.match(read('../src/components/layout/AppShell.tsx'), /href: '\/forecast', icon: TrendingUp/)
  assert.match(read('../src/lib/forecast-api.ts'), /\/api\/forecast\$\{forecastQuery\(/)
})

test('translations: every Prévisions text exists in en / ar / es, same placeholders', () => {
  const keys = new Set(['Prévisions'])
  for (const f of ['../src/app/(dashboard)/forecast/page.tsx', '../src/lib/forecast-api.ts']) {
    for (const m of read(f).matchAll(/tx\((['"])((?:(?!\1).)*)\1/g)) keys.add(m[2])
  }
  for (const map of [F.CONFIDENCE_LABEL, F.CONFIDENCE_HINT, F.STOCK_LABEL, F.STOCK_FILTER_LABEL]) for (const v of Object.values(map)) keys.add(v)
  assert.ok(keys.size > 60, String(keys.size))
  for (const lang of ['en', 'ar', 'es']) {
    const dict = JSON.parse(read(`../messages/ui/${lang}.json`))
    for (const k of keys) {
      assert.ok(typeof dict[k] === 'string' && dict[k].trim() !== '', `${lang}: ${k}`)
      const ph = (s) => [...s.matchAll(/\{\d+\}/g)].map((x) => x[0]).sort().join()
      assert.equal(ph(dict[k]), ph(k), `${lang} placeholders: ${k}`)
    }
  }
})
