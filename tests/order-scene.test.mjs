// The « Commander » scene of each niche (src/lib/order-scene.ts, components/storefront/OrderCelebration.tsx). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { SCENE_MS, orderAnimationOn, sceneOf } from '../src/lib/order-scene.ts'
import { STORE_DICT } from '../src/lib/store-i18n.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('each niche has its scene: perfume sprays, clothes go in a bag, others in a parcel', () => {
  assert.equal(sceneOf('parfums').kind, 'spray')
  assert.deepEqual(['mode', 'streetwear', 'modeste', 'enfants'].map((n) => sceneOf(n).kind), ['bag', 'bag', 'bag', 'bag'])
  assert.equal(sceneOf('modeste').item, 'abaya')
  assert.equal(sceneOf('bijoux').kind, 'jewel')
  assert.deepEqual([sceneOf('beaute').kind, sceneOf('beldi').kind, sceneOf('beldi').drop], ['glow', 'glow', true])
  assert.deepEqual([sceneOf('gadgets').item, sceneOf('auto').item, sceneOf('maison').item], ['phone', 'gear', 'vase'])
  for (const n of ['autre', 'mono', null, 'nouveau']) assert.deepEqual([sceneOf(n).kind, sceneOf(n).item], ['box', 'parcel'])
  assert.equal(sceneOf('parfums').particles.length, 16)
  assert.deepEqual(sceneOf('parfums'), sceneOf('parfums'))   // same mist on every visit
  assert.ok(SCENE_MS <= 2000)
})

test('on by default, off only when the merchant turned it off', () => {
  assert.deepEqual([orderAnimationOn(null), orderAnimationOn({}), orderAnimationOn({ order_animation: true }), orderAnimationOn({ order_animation: false })], [true, true, true, false])
})

test('the order form plays it only after its own checks, skips it on reduced motion, and its texts are translated', () => {
  const form = read('../src/components/storefront/cart.tsx')
  assert.match(form, /prefers-reduced-motion: reduce/)
  assert.match(form, /orderAnimationOn\(l\.store\.sections\)/)
  // Shown only once the order is sent (after checkOrder), closed on an error.
  assert.ok(form.indexOf('setCelebrating(true)') > form.indexOf('checkOrder('))
  assert.match(form, /setCelebrating\(false\)/)
  for (const k of ['Commande envoyée !', 'Merci pour votre commande', 'Un instant…']) assert.ok(STORE_DICT[k]?.en && STORE_DICT[k]?.ar, k)
})
