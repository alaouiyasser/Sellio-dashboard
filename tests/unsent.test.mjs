// « Commandes confirmées non envoyées »: why they wait (src/lib/unsent.ts). Run: npm test.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { unsentExplain } from '../src/lib/unsent.ts'

const now = Date.parse('2026-12-23T12:00:00Z')
const ago = (h) => new Date(now - h * 3600_000).toISOString()

test('nothing to explain: no order waiting, or an older API without the reason', () => {
  assert.equal(unsentExplain(null, now), null)
  assert.equal(unsentExplain({ ready: 0, errored: 0, reason: null }, now), null)
  assert.equal(unsentExplain({ ready: 2, errored: 0 }, now), null)
})

test('no carrier connected: cannot leave, whatever the mode', () => {
  assert.deepEqual(unsentExplain({ ready: 2, errored: 0, reason: 'no_carrier', oldestReadyAt: ago(14 * 24), mode: 'auto', carriers: 0 }, now),
    { reason: 'no_carrier', days: 14, tone: 'danger', scheduleTime: null })
})

test('manual mode: the merchant has to send; a warning once the oldest has waited a day', () => {
  assert.equal(unsentExplain({ ready: 1, errored: 0, reason: 'manual', oldestReadyAt: ago(3) }, now).tone, 'info')
  const late = unsentExplain({ ready: 1, errored: 0, reason: 'manual', oldestReadyAt: ago(4 * 24 + 2) }, now)
  assert.equal(late.tone, 'warning'); assert.equal(late.days, 4)
})

test('scheduled mode: leaves at its hour; warning only past two days', () => {
  assert.deepEqual(unsentExplain({ ready: 3, errored: 0, reason: 'scheduled', scheduleTime: '18:00', oldestReadyAt: ago(5) }, now),
    { reason: 'scheduled', days: 0, tone: 'info', scheduleTime: '18:00' })
  assert.equal(unsentExplain({ ready: 3, errored: 0, reason: 'scheduled', scheduleTime: '18:00', oldestReadyAt: ago(50) }, now).tone, 'warning')
})

test('auto mode: silent while the parcel is being created, a warning after two hours', () => {
  assert.equal(unsentExplain({ ready: 1, errored: 0, reason: 'auto', oldestReadyAt: ago(1) }, now), null)
  assert.equal(unsentExplain({ ready: 1, errored: 0, reason: 'auto', oldestReadyAt: ago(3) }, now).tone, 'warning')
})

test('waitingToShip: confirmed, no parcel, not refused by the carrier, not the test order', async () => {
  const { waitingToShip } = await import('../src/lib/unsent.ts')
  assert.equal(waitingToShip({ status: 'confirmed', delivery_tracking_code: null, delivery_status: null }), true)
  assert.equal(waitingToShip({ status: 'confirmed', delivery_tracking_code: 'AMX1' }), false)
  assert.equal(waitingToShip({ status: 'confirmed', delivery_status: 'Erreur envoi ameex: ville' }), false)
  assert.equal(waitingToShip({ status: 'confirmed', delivery_status: 'Envoyé au transporteur — code en attente' }), false)
  assert.equal(waitingToShip({ status: 'confirmed', source: 'test' }), false)
  assert.equal(waitingToShip({ status: 'awaiting_delivery_check' }), false)
})
