// « Ma boutique » (Essentiel): pure rules of the connected-store page and its texts in four languages.
// Run: npm test (Node ≥ 22.18 strips the types of src/lib/connected-store.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as C from '../src/lib/connected-store.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('title: platform answer, then stored name, then domain, then platform', () => {
  const card = { platform: 'youcan', name: 'Stored', domain: 'a.youcan.shop' }
  assert.equal(C.storeTitle(card, { name: 'Live' }), 'Live')
  assert.equal(C.storeTitle(card, null), 'Stored')
  assert.equal(C.storeTitle({ ...card, name: null }, null), 'a.youcan.shop')
  assert.equal(C.storeTitle({ platform: 'woocommerce', name: null, domain: null }), 'WooCommerce')
})

test('connection badge: disabled, reconnect (stored or refused live), connected', () => {
  assert.equal(C.connectionBadge({ status: 'disabled', needsReconnect: false }).text, 'Désactivée')
  assert.equal(C.connectionBadge({ status: 'error', needsReconnect: true }).tone, 'danger')
  assert.equal(C.connectionBadge({ status: 'connected', needsReconnect: false }, 'reconnect').text, 'À reconnecter')
  assert.equal(C.connectionBadge({ status: 'connected', needsReconnect: false }, 'unreachable').text, 'Connectée')
})

test('status buckets: display order, empty dropped, percentages of the total', () => {
  const r = C.bucketRows({ in_progress: 1, delivered: 2, cancelled: 1, confirmed: 0 })
  assert.equal(r.total, 4)
  assert.deepEqual(r.rows.map((x) => [x.key, x.n, x.pct]), [['in_progress', 1, 25], ['delivered', 2, 50], ['cancelled', 1, 25]])
  assert.deepEqual(C.bucketRows(null), { total: 0, rows: [] })
})

test('stock badge: tracked quantity first, then the platform flag, else nothing', () => {
  assert.deepEqual(C.stockBadge({ stock: 0, inStock: false }), { text: 'Rupture', vars: [], tone: 'danger' })
  assert.deepEqual(C.stockBadge({ stock: 2, inStock: true }), { text: '{0} en stock', vars: [2], tone: 'warning' })
  assert.deepEqual(C.stockBadge({ stock: 40, inStock: true }), { text: '{0} en stock', vars: [40], tone: 'ok' })
  assert.equal(C.stockBadge({ stock: null, inStock: true }).text, 'En stock')
  assert.equal(C.stockBadge({ stock: null, inStock: null }), null)
})

test('price: DH for MAD, a range when variants differ, nothing without a price', () => {
  assert.equal(C.priceText({ price: 199, priceMax: null, currency: 'MAD' }, 'fr-MA'), '199 DH')
  assert.equal(C.priceText({ price: 199, priceMax: 249, currency: null }, 'fr-MA'), '199 – 249 DH')
  assert.equal(C.priceText({ price: 20, priceMax: 20, currency: 'EUR' }, 'fr-MA'), '20 EUR')
  assert.equal(C.priceText({ price: null, priceMax: null, currency: 'MAD' }), null)
})

test('search ignores case and accents; tabs keep a valid pick', () => {
  const items = [{ name: 'Écouteurs Pro' }, { name: 'Lampe LED' }]
  assert.deepEqual(C.filterProducts(items, 'ecout').map((p) => p.name), ['Écouteurs Pro'])
  assert.equal(C.filterProducts(items, '  ').length, 2)
  const stores = [{ platform: 'woocommerce' }, { platform: 'shopify' }]
  assert.equal(C.pickTab(stores, null), 'shopify')
  assert.equal(C.pickTab(stores, 'woocommerce'), 'woocommerce')
  assert.equal(C.pickTab(stores, 'youcan'), 'shopify')
  assert.equal(C.pickTab([], null), null)
})

test('reasons: YouCan products get their own text; every reason has a text', () => {
  for (const r of ['not_connected', 'reconnect', 'not_permitted', 'unreachable', 'error']) {
    for (const w of ['shop', 'products']) assert.ok(C.reasonText(r, w, 'shopify').length > 10)
  }
  assert.match(C.reasonText('not_permitted', 'products', 'youcan'), /YouCan/)
})

test('every text of the page, its rules and its menu entry exists in en, ar and es', () => {
  const page = read('../src/app/(dashboard)/ma-boutique/page.tsx')
  const lib = read('../src/lib/connected-store.ts')
  const keys = new Set([...page.matchAll(/tx\(\s*'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]))
  for (const r of ['not_connected', 'reconnect', 'not_permitted', 'unreachable', 'error']) {
    for (const w of ['shop', 'products']) for (const p of ['shopify', 'youcan', 'woocommerce']) keys.add(C.reasonText(r, w, p))
  }
  for (const b of C.BUCKETS) keys.add(b.label)
  for (const v of Object.values(C.PRODUCT_STATUS_LABEL)) keys.add(v)
  for (const s of [{ stock: 0 }, { stock: 9 }, { stock: null, inStock: true }]) keys.add(C.stockBadge(s).text)
  for (const s of ['disabled', 'error', 'connected']) keys.add(C.connectionBadge({ status: s, needsReconnect: s === 'error' }).text)
  keys.add('Mon site'); keys.add('Ma boutique')
  assert.ok(lib.includes('PLATFORM_NAME'))
  for (const lang of ['en', 'ar', 'es']) {
    const d = JSON.parse(read(`../messages/ui/${lang}.json`))
    const missing = [...keys].filter((k) => !d[k])
    assert.deepEqual(missing, [], `${lang} is missing ${missing.length} text(s)`)
    // Placeholders survive the translation.
    for (const k of keys) for (const ph of k.match(/\{\d\}/g) ?? []) assert.ok(d[k].includes(ph), `${lang}: ${k} lost ${ph}`)
  }
})
