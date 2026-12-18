// Product editor: "Prix (DH)" carries the combination lines (AZN bug, Dec 18), and four languages in sync.
// Run: npm test  (node --test; Node ≥ 22.18 strips the types of src/lib/variant-price.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as V from '../src/lib/variant-price.ts'

const rows = (o) => Object.fromEntries(Object.entries(o).map(([k, [sold, price]]) => [k, { sold, price, stock: '10', sku: '' }]))

test('AZN case: every line at 220, the product price goes 220 → 200, the lines follow', () => {
  let r = rows({ 'S|Vert': [true, '220'], 'L|Noir': [true, '220'], 'XL|Bleu': [false, '220'] })
  const keys = V.linkedKeys(r, '220')
  assert.deepEqual(keys.sort(), ['L|Noir', 'S|Vert', 'XL|Bleu'])
  for (const step of ['22', '2', '20', '200']) r = V.applyBasePrice(r, keys, step)
  for (const x of Object.values(r)) assert.equal(x.price, '200')
  assert.equal(r['S|Vert'].stock, '10')
})

test('a line priced apart is never caught while typing, even when the typed value passes by its price', () => {
  let r = rows({ a: [true, '220'], b: [true, '20'], c: [true, ''] })
  const keys = V.linkedKeys(r, '220')
  assert.deepEqual(keys.sort(), ['a', 'c'])
  for (const step of ['22', '2', '20', '200']) r = V.applyBasePrice(r, keys, step)
  assert.equal(r.a.price, '200'); assert.equal(r.b.price, '20'); assert.equal(r.c.price, '200')
})

test('220, 220.00 and 220,0 are the same price', () => {
  const r = rows({ a: [true, '220.00'], b: [true, '220,0'], c: [true, '230'] })
  assert.deepEqual(V.linkedKeys(r, '220').sort(), ['a', 'b'])
})

test('mismatch: shown only when all ticked lines share one price that is not the product price', () => {
  assert.equal(V.shownPriceMismatch(rows({ a: [true, '220'], b: [true, '220'], c: [false, '200'] }), '200'), 220)
  assert.equal(V.shownPriceMismatch(rows({ a: [true, '200'], b: [true, '200'] }), '200'), null)
  assert.equal(V.shownPriceMismatch(rows({ a: [true, '200'], b: [true, '250'] }), '200'), null)
  assert.equal(V.shownPriceMismatch(rows({ a: [false, '220'] }), '200'), null)
  assert.equal(V.shownPriceMismatch(rows({ a: [true, '220'] }), ''), null)
  assert.equal(V.shownPriceMismatch(rows({ a: [true, '220'] }), 'abc'), null)
})

test('the editor uses the helpers, and every new text has its EN / AR / ES translation', () => {
  const src = readFileSync(new URL('../src/components/store/ProductEditor.tsx', import.meta.url), 'utf8')
  assert.match(src, /linkedKeys\(/)
  assert.match(src, /applyBasePrice\(/)
  assert.match(src, /shownPriceMismatch\(/)
  const texts = [
    'Le site affiche {0} DH : les lignes du tableau n’ont pas le prix du produit ({1} DH).',
    'Mettre toutes les lignes à {0} DH',
    'Toutes les lignes sont à {0} DH',
    'Les lignes au même prix suivent ce prix.',
  ]
  for (const lang of ['en', 'ar', 'es']) {
    const dict = JSON.parse(readFileSync(new URL(`../messages/ui/${lang}.json`, import.meta.url), 'utf8'))
    for (const t of texts) {
      assert.ok(dict[t], `${lang}: ${t}`)
      assert.ok(src.includes(t), `editor uses: ${t}`)
      assert.equal((dict[t].match(/\{\d\}/g) ?? []).sort().join(), (t.match(/\{\d\}/g) ?? []).sort().join(), `${lang} placeholders: ${t}`)
    }
  }
})
