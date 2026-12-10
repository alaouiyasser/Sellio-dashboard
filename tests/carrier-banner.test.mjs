// « Connect a delivery company » banner (src/lib/carrier-banner.ts). Run: npm test.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { carrierBanner } from '../src/lib/carrier-banner.ts'

test('carrierBanner: only when the API says carrierConnected === false', () => {
  assert.equal(carrierBanner(null), null)
  assert.equal(carrierBanner({ balance: 0 }), null)                                      // older API: no field → connected
  assert.equal(carrierBanner({ balance: 0, carrierConnected: true }), null)
  assert.deepEqual(carrierBanner({ balance: 0, plan: 'croissance', carrierConnected: false }), { held: 0 })
  assert.deepEqual(carrierBanner({ balance: 0, plan: 'croissance', carrierConnected: false, heldOrders: 4 }), { held: 4 })
  assert.deepEqual(carrierBanner({ balance: 0, plan: 'demarrage', activated: true, carrierConnected: false, heldOrders: 2 }), { held: 2 })
})

test('carrierBanner: a Démarrage account not activated keeps its activation banner first', () => {
  assert.equal(carrierBanner({ balance: 0, plan: 'demarrage', activated: false, carrierConnected: false }), null)
})
