// Returns page: scan code rule (same as the API), carrier names, counts after « Colis reçu » / « perdu »,
// camera support check, nav entry enabled, and four languages in sync.
// Run: npm test  (node --test; Node ≥ 22.18 strips the types of src/lib/returns.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as R from '../src/lib/returns.ts'

test('scan code: spaces, dashes and case ignored, too short / long refused (same rule as the API)', () => {
  assert.equal(R.normalizeCode(' oz-123 456 7ab '), 'OZ1234567AB')
  assert.equal(R.normalizeCode(123456), '123456')
  for (const bad of ['', 'ab1', '---', 'x'.repeat(65), null, undefined, {}]) assert.equal(R.normalizeCode(bad), null)
})

test('carrier names and pieces', () => {
  assert.equal(R.carrierName('ozon'), 'Ozon Express')
  assert.equal(R.carrierName('Sendit'), 'Sendit')
  assert.equal(R.carrierName('elite'), 'Elite Delivery')
  assert.equal(R.carrierName('newco'), 'Newco')
  assert.equal(R.carrierName(null), '')
  assert.equal(R.pieces([{ name: 'a', variant: null, qty: 2 }, { name: 'b', variant: 'M', qty: 1 }]), 3)
})

const row = (id, over = {}) => ({
  id, ref: id.toUpperCase(), source: 'sellio_store', state: 'pending', customerName: 'X', customerPhone: null, city: null,
  total: 100, items: [], carrier: 'ozon', trackingCode: 'OZ1', returnedAt: null, days: 2, late: false, reason: null,
  restock: 2, closedAt: null, note: null, ...over,
})
const page = (state, items) => ({
  ready: true, state, lateDays: 7, counts: { pending: 2, received: 1, lost: 0, archived: 3 },
  pending: { count: 2, late: 1, value: 350, pieces: 2 }, carriers: [], truncated: false, total: items.length, limit: 300, items,
})

test('after « Colis reçu »: counts, value, pieces and late move at once; the row leaves the « en route » tab', () => {
  const p = page('pending', [row('a'), row('b', { late: true, total: 250, restock: null, source: 'youcan' })])
  const a = R.afterClose(p, 'a', 'received', '2026-12-14T10:00:00Z')
  assert.deepEqual(a.counts, { pending: 1, received: 2, lost: 0, archived: 3 })
  assert.deepEqual(a.pending, { count: 1, late: 1, value: 250, pieces: 0 })
  assert.deepEqual(a.items.map((r) => r.id), ['b'])
  assert.equal(a.total, 1)
  const b = R.afterClose(p, 'b', 'lost', '2026-12-14T10:00:00Z', 'carton écrasé')
  assert.deepEqual(b.pending, { count: 1, late: 0, value: 100, pieces: 2 })
  assert.equal(b.counts.lost, 1)
  const all = R.afterClose(page('all', [row('a')]), 'a', 'lost', '2026-12-14T10:00:00Z', 'x')
  assert.equal(all.items[0].state, 'lost'); assert.equal(all.items[0].note, 'x'); assert.equal(all.items.length, 1)
  assert.equal(R.afterClose(p, 'zzz', 'received'), p)
})

test('camera scan only where the browser reads barcodes', () => {
  assert.equal(R.cameraScanSupported(undefined), false)
  assert.equal(R.cameraScanSupported({ navigator: { mediaDevices: { getUserMedia() {} } } }), false)
  assert.equal(R.cameraScanSupported({ BarcodeDetector: function () {}, navigator: { mediaDevices: { getUserMedia() {} } } }), true)
  assert.ok(R.SCAN_FORMATS.includes('code_128') && R.SCAN_FORMATS.includes('qr_code'))
})

test('nav: Retours enabled; page calls the API module, never another tenant id', () => {
  const shell = readFileSync(new URL('../src/components/layout/AppShell.tsx', import.meta.url), 'utf8')
  assert.match(shell, /\{ href: '\/returns', icon: Undo2, label: tx\('Retours'\) \}/)
  const api = readFileSync(new URL('../src/lib/returns-api.ts', import.meta.url), 'utf8')
  assert.match(api, /\/api\/returns/)
  assert.ok(!/tenant/i.test(api))
})

test('translations: every Returns page text exists in en / ar / es, same placeholders', () => {
  const keys = new Set()
  const src = readFileSync(new URL('../src/app/(dashboard)/returns/page.tsx', import.meta.url), 'utf8')
  for (const m of src.matchAll(/tx\((['"])((?:(?!\1).)*)\1/g)) keys.add(m[2])
  for (const map of [R.STATE_LABEL, R.STATE_BADGE, R.EMPTY_TEXT]) for (const v of Object.values(map)) keys.add(v)
  assert.ok(keys.size > 60)
  for (const lang of ['en', 'ar', 'es']) {
    const dict = JSON.parse(readFileSync(new URL(`../messages/ui/${lang}.json`, import.meta.url), 'utf8'))
    for (const k of keys) {
      assert.ok(typeof dict[k] === 'string' && dict[k].trim() !== '', `${lang}: ${k}`)
      const ph = (s) => [...s.matchAll(/\{\d+\}/g)].map((x) => x[0]).sort().join()
      assert.equal(ph(dict[k]), ph(k), `${lang} placeholders: ${k}`)
    }
  }
})
