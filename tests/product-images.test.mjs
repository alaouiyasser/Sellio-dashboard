// Product photos next to each order, in the dashboard and the phone app (founder, 22 Dec 2026).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as P from '../src/lib/product-images.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const U = '11111111-1111-4111-8111-111111111111'

test('safeImage keeps https pictures only', () => {
  assert.equal(P.safeImage(' https://cdn.youcan.shop/a.png '), 'https://cdn.youcan.shop/a.png')
  assert.equal(P.safeImage('http://x.com/a.png'), null)
  assert.equal(P.safeImage('javascript:alert(1)'), null)
  assert.equal(P.safeImage('https://x.com/"onerror="x'), null)
  assert.equal(P.safeImage(null), null)
})

test('missingIds: uuids not asked yet, once, 100 at most', () => {
  assert.deepEqual(P.missingIds([U, U, 'abc'], new Set()), [U])
  assert.deepEqual(P.missingIds([U], new Set([U])), [])
  const many = Array.from({ length: 130 }, (_, i) => `${String(i).padStart(8, '0')}-1111-4111-8111-111111111111`)
  assert.equal(P.missingIds(many, new Set()).length, 100)
})

test('the thumbnail shows a box icon when there is no photo or it fails to load', () => {
  const s = read('../src/components/ui/ProductThumb.tsx')
  assert.match(s, /safeImage\(src\)/)
  assert.match(s, /onError=\{\(\) => setBroken\(url\)\}/)
  assert.match(s, /<Package /)
  assert.match(s, /loading="lazy"/)
  assert.match(s, /referrerPolicy="no-referrer"/)
})

test('photos are shown in every list of the phone app and the dashboard', () => {
  const app = read('../src/components/confirm/ConfirmApp.tsx')
  assert.equal((app.match(/<ProductThumb src=\{c\.image\}/g) ?? []).length, 2, 'À appeler / Rappels and Chez l’agent IA')
  assert.match(read('../src/components/confirm/CallScreen.tsx'), /<ProductThumb src=\{i\.image\} size="lg"/)
  const team = read('../src/components/confirm/TeamTabs.tsx')
  assert.match(team, /<ProductThumb src=\{i\.image\} size="lg"/)
  assert.match(team, /<ProductThumb src=\{o\.items\.find\(\(i\) => i\.image\)\?\.image\}/)
  assert.equal((read('../src/components/confirm/DeliveryTab.tsx').match(/<ProductThumb src=\{o\.image\}/g) ?? []).length, 2)
  const orders = read('../src/components/confirm/OrdersTab.tsx')
  assert.match(orders, /useOrderImages\(\(rows \?\? \[\]\)\.map/)
  assert.match(orders, /<ProductThumb src=\{images\[o\.id\]\?\.image\}/)
  const list = read('../src/app/(dashboard)/orders/page.tsx')
  assert.match(list, /useOrderImages\(paginated\.map/)
  assert.equal((list.match(/<ProductThumb /g) ?? []).length, 2, 'table and phone cards')
  const detail = read('../src/app/(dashboard)/orders/[id]/page.tsx')
  assert.match(detail, /<ProductThumb src=\{photos\[String\(order\.id\)\]\?\.items\[i\]\}/)
  assert.match(read('../src/lib/confirm-api.ts'), /images: \(orderIds: string\[\]\) => post<.*>\('\/confirm\/images', \{ orderIds \}\)/)
})
