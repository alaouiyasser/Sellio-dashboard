// Short order number (display only) + Orders search. The CASES table is identical to
// Sellio apps/api/test/order-ref.test.ts. Run: npm test (Node ≥ 22.18 strips the TS types).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { displayOrderRef, orderRefMatches } from '../src/lib/order-ref.ts'

const ID = 'a1b2c3d4-0000-4000-8000-000000000001'
const CASES = [
  // [label, external_id, id, expected]
  ['sellio_store', 'store-3d3eeb68-e132-45c5-a638-a585ac235d39', ID, '3D3EEB68'],
  ['youcan uuid', '9b9b88aa-fb76-44b6-99c6-7af17f3910e6', ID, '9B9B88AA'],
  ['youcan uuid uppercase', '9B9B88AA-FB76-44B6-99C6-7AF17F3910E6', ID, '9B9B88AA'],
  ['shopify numeric id', '6123456789012', ID, '6123456789012'],
  ['woocommerce', '15', ID, '15'],
  ['manual', 'TEST-1783122230106', ID, 'TEST-1783122230106'],
  ['demo', 'DEMO-T011', ID, 'DEMO-T011'],
  ['no external_id', null, ID, 'A1B2C3D4'],
  ['empty external_id', '  ', ID, 'A1B2C3D4'],
  ['nothing at all', null, null, ''],
  ['surrounding spaces', '  store-3d3eeb68-e132-45c5-a638-a585ac235d39 ', ID, '3D3EEB68'],
  // near-misses: unchanged
  ['near-miss store-abc', 'store-abc', ID, 'store-abc'],
  ['near-miss store- + 35-char uuid', 'store-3d3eeb68-e132-45c5-a638-a585ac235d3', ID, 'store-3d3eeb68-e132-45c5-a638-a585ac235d3'],
  ['near-miss 36-char non-hex', 'zzzzzzzz-zzzz-zzzz-zzzz-zzzzzzzzzzzz', ID, 'zzzzzzzz-zzzz-zzzz-zzzz-zzzzzzzzzzzz'],
  ['near-miss 36 chars, no dashes', '9b9b88aafb7644b699c67af17f3910e6abcd', ID, '9b9b88aafb7644b699c67af17f3910e6abcd'],
  ['near-miss uuid + suffix', '9b9b88aa-fb76-44b6-99c6-7af17f3910e6x', ID, '9b9b88aa-fb76-44b6-99c6-7af17f3910e6x'],
  ['near-miss STORE- uppercase prefix', 'STORE-3d3eeb68-e132-45c5-a638-a585ac235d39', ID, 'STORE-3d3eeb68-e132-45c5-a638-a585ac235d39'],
  ['already short', '3D3EEB68', ID, '3D3EEB68'],
]

for (const [label, ext, id, want] of CASES) {
  test(`displayOrderRef: ${label}`, () => {
    assert.equal(displayOrderRef(ext, id), want)
    if (want) assert.equal(displayOrderRef(want, id), want)   // idempotent: its own output never changes
  })
}

test('same table as the API test', async () => {
  const { readFileSync, existsSync } = await import('node:fs')
  const api = new URL('../../sellio/apps/api/test/order-ref.test.ts', import.meta.url)
  if (!existsSync(api)) return   // API repo not checked out next to this one (CI): nothing to compare
  const rows = (s) => [...s.matchAll(/^\s*\['([^']+)'/gm)].map((m) => m[1])
  assert.deepEqual(rows(readFileSync(new URL(import.meta.url), 'utf8')), rows(readFileSync(api, 'utf8')))
})

test('search: short number, case-insensitive (merchant types 3d3eeb68), raw reference still works', () => {
  const store = { id: ID, external_id: 'store-3d3eeb68-e132-45c5-a638-a585ac235d39' }
  for (const typed of ['3d3eeb68', '3D3EEB68', '3d3E', 'store-3d3e', 'a638']) {
    assert.equal(orderRefMatches(store, typed.trim().toLowerCase()), true, typed)
  }
  const noExt = { id: 'abcdef12-0000-4000-8000-000000000001', external_id: null }
  assert.equal(orderRefMatches(noExt, 'abcdef12'), true)
  assert.equal(orderRefMatches({ id: ID, external_id: '15' }, '15'), true)
  assert.equal(orderRefMatches(store, 'zzzz'), false)
  assert.equal(orderRefMatches(store, ''), false)
})
