// Stock page: adjustment rules (same as the API), search, drift after a product save, and four languages in sync.
// Run: npm test  (node --test; Node ≥ 22.18 strips the types of src/lib/stock.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as S from '../src/lib/stock.ts'

test('stock level: 0 = rupture, ≤ threshold = faible, no threshold = never faible', () => {
  assert.equal(S.stockLevel(0, 3), 'out')
  assert.equal(S.stockLevel(-2, 3), 'out')
  assert.equal(S.stockLevel(3, 3), 'low')
  assert.equal(S.stockLevel(4, 3), 'ok')
  assert.equal(S.stockLevel(1, 0), 'ok')
  assert.equal(S.stockLevel(1, null), 'ok')
  assert.equal(S.stockLevel(0, null), 'out')
})

test('quantity: whole numbers only', () => {
  assert.equal(S.parseQty(' 12 '), 12)
  assert.equal(S.parseQty('0'), 0)
  for (const bad of ['', ' ', '-1', '1.5', '1,5', '2e3', 'abc', '12345678']) assert.equal(S.parseQty(bad), null, bad)
})

test('adjust preview: add / remove / set, and every refusal', () => {
  assert.deepEqual(S.checkAdjust('add', '4', 5), { ok: true, next: 9, delta: 4 })
  assert.deepEqual(S.checkAdjust('remove', '5', 5), { ok: true, next: 0, delta: -5 })
  assert.deepEqual(S.checkAdjust('set', '0', 5), { ok: true, next: 0, delta: -5 })
  assert.deepEqual(S.checkAdjust('set', '12', 5), { ok: true, next: 12, delta: 7 })
  assert.deepEqual(S.checkAdjust('add', '', 5), { ok: false, error: 'empty' })
  assert.deepEqual(S.checkAdjust('add', '1.5', 5), { ok: false, error: 'invalid' })
  assert.deepEqual(S.checkAdjust('add', '0', 5), { ok: false, error: 'zero' })
  assert.deepEqual(S.checkAdjust('remove', '6', 5), { ok: false, error: 'too_much' })
  assert.deepEqual(S.checkAdjust('add', '1000000', 5), { ok: false, error: 'max' })
  assert.deepEqual(S.checkAdjust('set', '5', 5), { ok: false, error: 'same' })
  // Same limits and default reasons as sellio/apps/api/src/modules/store-builder/stock.ts.
  assert.equal(S.STOCK_MAX, 1_000_000)
  assert.equal(S.THRESHOLD_MAX, 10_000)
  assert.equal(S.NOTE_MAX, 200)
  assert.deepEqual(S.DEFAULT_REASON, { add: 'restock', remove: 'loss', set: 'count' })
})

test('search: product, variant and SKU, accents and case ignored', () => {
  const i = { productName: 'Robe d’été', variant: 'Rouge / M', sku: 'RB-01' }
  for (const q of ['', 'robe', 'ETE', 'rouge / m', 'rb-01']) assert.equal(S.matchesSearch(i, q), true, q)
  assert.equal(S.matchesSearch(i, 'bleu'), false)
  assert.equal(S.matchesSearch({ productName: 'Sac', variant: null, sku: null }, 'sac'), true)
})

test('drift: only lines whose saved stock differs from what was typed', () => {
  assert.deepEqual(
    S.stockDrift([{ key: 'a', stock: 5 }, { key: 'b', stock: 3 }, { key: 'c', stock: 1 }], [{ key: 'a', stock: 4 }, { key: 'b', stock: 3 }]),
    [{ key: 'a', typed: 5, saved: 4 }],
  )
  assert.equal(S.signed(3), '+3')
  assert.equal(S.signed(-3), '-3')
})

test('every stock reason of the API has a label', () => {
  for (const r of ['created', 'edit', 'order_confirmed', 'order_canceled', 'order_returned', 'adjust_restock', 'adjust_loss', 'adjust_count', 'adjust_other']) {
    assert.ok(S.REASON_LABEL[r], r)
  }
  for (const r of S.ADJUST_REASONS) assert.ok(S.REASON_LABEL[`adjust_${r}`], r)
})

test('product page sends the stock it loaded (stockBase), so orders taken meanwhile are kept', () => {
  const src = readFileSync(new URL('../src/components/store/ProductEditor.tsx', import.meta.url), 'utf8')
  assert.match(src, /stockBase: loadedStock\.current\[key\]/)
  assert.match(src, /loadedStock\.current = after/)
  const shell = readFileSync(new URL('../src/components/layout/AppShell.tsx', import.meta.url), 'utf8')
  assert.match(shell, /href: '\/stock', icon: Boxes, label: tx\('Stock'\) \}/)
})

test('stock page: every French string exists in EN / AR / ES', () => {
  const keys = new Set()
  const src = readFileSync(new URL('../src/app/(dashboard)/stock/page.tsx', import.meta.url), 'utf8')
  for (const m of src.matchAll(/tx\((['"])((?:(?!\1).)*)\1/g)) keys.add(m[2])
  const editor = readFileSync(new URL('../src/components/store/ProductEditor.tsx', import.meta.url), 'utf8')
  for (const k of ['Stock mis à jour par des commandes pendant la modification', 'Vous avez saisi {0}, le stock est maintenant de {1}.', '{0} variantes : votre changement a été ajouté au stock réel.']) {
    assert.ok(editor.includes(`tx('${k}'`), k)
    keys.add(k)
  }
  for (const map of [S.MODE_LABEL, S.MODE_HINT, S.ADJUST_REASON_LABEL, S.REASON_LABEL, S.LEVEL_LABEL, S.QTY_LABEL, S.ADJUST_ERROR]) {
    for (const v of Object.values(map)) keys.add(v)
  }
  assert.ok(keys.size > 80)
  for (const lang of ['en', 'ar', 'es']) {
    const dict = JSON.parse(readFileSync(new URL(`../messages/ui/${lang}.json`, import.meta.url), 'utf8'))
    for (const k of keys) {
      assert.ok(typeof dict[k] === 'string' && dict[k].trim() !== '', `${lang}: ${k}`)
      assert.doesNotMatch(dict[k], /\p{Extended_Pictographic}/u, `${lang}: ${k}`)
      const ph = (s) => [...s.matchAll(/\{\d+\}/g)].map((x) => x[0]).sort().join()
      assert.equal(ph(dict[k]), ph(k), `${lang} placeholders: ${k}`)
    }
  }
})
