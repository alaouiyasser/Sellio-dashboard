// « Produits de la catégorie » (src/lib/category-products.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyPlaces, moveItem, pickerRows, placeLocally, productsOf } from '../src/lib/category-products.ts'

const P = (id, category_id, position, extra = {}) => ({ id, name: id, category_id, position, status: 'active', created_at: `2026-12-0${position + 1}`, ...extra })
const cats = [{ id: 'h', name: 'Homme', parent_id: null }, { id: 'f', name: 'Femme', parent_id: null }, { id: 'ht', name: 'T-shirts', parent_id: 'h' }]

test('a category shows its own products in the store order, never archived ones', () => {
  const list = [P('b', 'h', 2), P('a', 'h', 0), P('x', 'h', 1, { status: 'archived' }), P('c', 'f', 1)]
  assert.deepEqual(productsOf(list, 'h').map((p) => p.id), ['a', 'b'])
})

test('drag and drop and the arrows move one item', () => {
  assert.deepEqual(moveItem(['a', 'b', 'c'], 0, 2), ['b', 'c', 'a'])
  assert.deepEqual(moveItem(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b'])
  assert.deepEqual(moveItem(['a', 'b'], 1, 1), ['a', 'b'])
})

test('before the API answers, the list already follows the same rule as the API', () => {
  const list = [P('a', 'h', 0), P('b', 'f', 1), P('c', null, 2), P('d', 'h', 3)]
  const out = placeLocally(list, 'h', ['c', 'b', 'a'])
  const by = Object.fromEntries(out.map((p) => [p.id, p]))
  assert.deepEqual(['c', 'b', 'a'].map((id) => [by[id].category_id, by[id].position]), [['h', 0], ['h', 1], ['h', 2]])
  assert.equal(by.d.category_id, null)
  assert.deepEqual(productsOf(out, 'h').map((p) => p.id), ['c', 'b', 'a'])
  const back = applyPlaces(list, [{ id: 'b', category_id: 'h', position: 9 }])
  assert.deepEqual([back[1].category_id, back[1].position], ['h', 9])
})

test('the picker lists the other products, says where each one is now, and searches without accents', () => {
  const list = [P('Tee', 'h', 0), P('Robe été', 'f', 1), P('Jean', null, 2, { reference: 'JN-01' }), P('Old', null, 3, { status: 'archived' }), P('Polo', 'ht', 4)]
  const rows = pickerRows(list, cats, 'h', '')
  assert.deepEqual(rows.map((r) => [r.product.id, r.where]), [['Robe été', 'Femme'], ['Jean', null], ['Polo', 'Homme › T-shirts']])
  assert.deepEqual(pickerRows(list, cats, 'h', 'ete').map((r) => r.product.id), ['Robe été'])
  assert.deepEqual(pickerRows(list, cats, 'h', 'jn-0').map((r) => r.product.id), ['Jean'])
})
