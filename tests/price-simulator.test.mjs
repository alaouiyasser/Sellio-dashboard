// Pricing simulator (Facturation « Voir le simulateur »): the month of a merchant at the live prices of
// billing_settings (29 Dec 2026), the API's commission rounding, the minimum recharges, the plans compared.
// Run: npm test  (node --test; Node ≥ 22.18 strips the types of src/lib/price-simulator.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as S from '../src/lib/price-simulator.ts'

// billing_settings in production on 29 Dec 2026.
const live = {
  plans: { essentiel: 50, site_flat: 189 }, siteCommissionRate: 0.005, aiConfirmationPriceDh: 2.1, actionPriceDh: 0.2,
  actionsPerPush: 1, seats: { freeSeats: 1, seatPriceDh: 99 }, minRecharge: { site_commission: 100, ai_confirmation: 100, actions: 100 },
}
const base = { orders: 900, confirmRate: 70, aiShare: 100, shipShare: 100, storeShare: 100, basketDh: 250, members: 3, welcomeLeft: 0 }

test('commission rounding is the API one: per order, in cents, half up', () => {
  assert.equal(S.commissionFee(99, 0.005), 0.5)
  assert.equal(S.commissionFee(199, 0.005), 1)
  assert.equal(S.commissionFee(250, 0.005), 1.25)
  assert.equal(S.commissionFee(0.1, 0.005), 0)
  assert.equal(S.commissionFee(0, 0.005), 0)
  assert.equal(S.commissionFee(250, 0), 0)
})

test('orders per day become 30 days; per month as typed', () => {
  assert.equal(S.monthlyOrders(30, 'day'), 900)
  assert.equal(S.monthlyOrders('12', 'month'), 12)
  assert.equal(S.monthlyOrders(-4, 'day'), 0)
  assert.equal(S.monthlyOrders('abc', 'month'), 0)
})

test('Essentiel: plan + AI on confirmed orders + one action per parcel + extra places', () => {
  const r = S.simulate({ ...base, plan: 'essentiel' }, live)
  assert.deepEqual(r.counts, { received: 900, confirmed: 630, ai: 630, shipped: 630, store: 0 })
  assert.equal(r.planDh, 50)
  assert.equal(r.commission, null)
  assert.equal(r.ai.totalDh, 1323)          // 630 × 2,10
  assert.equal(r.actions.count, 630)
  assert.equal(r.actions.totalDh, 126)      // 630 × 0,20
  assert.deepEqual(r.seats, { paid: 2, free: 1, priceDh: 99, totalDh: 198 })
  assert.equal(r.totalDh, 1697)             // 50 + 1323 + 126 + 198
  assert.equal(r.perConfirmedDh, 2.69)      // 1697 / 630
  assert.deepEqual(r.recharges, { ai_confirmation: 1323, actions: 126, site_commission: 0 })
})

test('Site au pourcentage: commission on every order received on the store, not only the confirmed ones', () => {
  const r = S.simulate({ ...base, plan: 'site_pct' }, live)
  assert.equal(r.planDh, 0)
  assert.equal(r.commission.orders, 900)
  assert.equal(r.commission.perOrderDh, 1.25)
  assert.equal(r.commission.totalDh, 1125)  // 900 × 1,25
  assert.equal(r.totalDh, 1125 + 1323 + 126 + 198)
  assert.equal(r.recharges.site_commission, 1125)
  // Half the orders from the own site: no commission on those.
  assert.equal(S.simulate({ ...base, plan: 'site_pct', storeShare: 50 }, live).commission.totalDh, 562.5)
})

test('Site au pourcentage: no total without the basket, unless no order comes from the store', () => {
  const r = S.simulate({ ...base, plan: 'site_pct', basketDh: null }, live)
  assert.equal(r.commission.totalDh, null)
  assert.equal(r.totalDh, null)
  assert.equal(r.perConfirmedDh, null)
  assert.equal(S.simulate({ ...base, plan: 'site_pct', basketDh: null, storeShare: 0 }, live).totalDh, 1323 + 126 + 198)
})

test('welcome orders: shown as saved, the monthly total stays the usual month', () => {
  const r = S.simulate({ ...base, plan: 'site_pct', welcomeLeft: 20 }, live)
  assert.equal(r.commission.welcomeOrders, 20)
  assert.equal(r.commission.welcomeSavedDh, 25)
  assert.equal(r.commission.totalDh, 1125)
  assert.equal(S.simulate({ ...base, plan: 'site_pct', welcomeLeft: 5000 }, live).commission.welcomeOrders, 900)
})

test('Site forfait: the flat month, no commission', () => {
  const r = S.simulate({ ...base, plan: 'site_flat' }, live)
  assert.equal(r.planDh, 189)
  assert.equal(r.commission, null)
  assert.equal(r.totalDh, 189 + 1323 + 126 + 198)
})

test('confirmed by hand and not sent from Sellio: no AI fee, no action', () => {
  const r = S.simulate({ ...base, plan: 'essentiel', aiShare: 0, shipShare: 0, members: 1 }, live)
  assert.equal(r.ai.totalDh, 0)
  assert.equal(r.actions.totalDh, 0)
  assert.equal(r.seats.totalDh, 0)
  assert.equal(r.totalDh, 50)
  assert.deepEqual(r.recharges, { ai_confirmation: 0, actions: 0, site_commission: 0 })
})

test('small month: the recharge is at least the minimum of each balance', () => {
  const r = S.simulate({ ...base, plan: 'essentiel', orders: 20, members: 0 }, live)
  assert.equal(r.counts.confirmed, 14)
  assert.equal(r.ai.totalDh, 29.4)
  assert.equal(r.actions.totalDh, 2.8)
  assert.deepEqual(r.recharges, { ai_confirmation: 100, actions: 100, site_commission: 0 })
  assert.equal(S.rechargeFor(0, 100), 0)
  assert.equal(S.rechargeFor(100.01, 100), 100.01)
})

test('places free when the price is 0 or for this account (no seats pricing)', () => {
  assert.equal(S.simulate({ ...base, plan: 'essentiel' }, { ...live, seats: null }).seats.totalDh, 0)
  assert.equal(S.simulate({ ...base, plan: 'essentiel' }, { ...live, seats: { freeSeats: 1, seatPriceDh: 0 } }).seats.paid, 0)
  assert.equal(S.simulate({ ...base, plan: 'essentiel', members: 0 }, live).seats.paid, 0)
})

test('percentages are kept between 0 and 100; counts are whole orders', () => {
  const r = S.simulate({ ...base, plan: 'essentiel', confirmRate: 150, aiShare: -20, orders: 10.6 }, live)
  assert.equal(r.counts.received, 11)
  assert.equal(r.counts.confirmed, 11)
  assert.equal(r.counts.ai, 0)
  const odd = S.simulate({ ...base, plan: 'essentiel', orders: 7, confirmRate: 50 }, live)
  assert.equal(odd.counts.confirmed, 4)     // 3,5 → 4
  assert.equal(odd.ai.totalDh, 8.4)
})

test('plans compared: the cheapest that fits; Essentiel only without the Sellio store, Site plans only with it', () => {
  const store = S.comparePlans(base, live)
  assert.deepEqual(store.rows.map((r) => [r.plan, r.totalDh, r.fits]), [
    ['essentiel', 1697, false], ['site_pct', 2772, true], ['site_flat', 1836, true],
  ])
  assert.equal(store.best, 'site_flat')
  const own = S.comparePlans({ ...base, storeShare: 0 }, live)
  assert.equal(own.best, 'essentiel')
  assert.deepEqual(own.rows.map((r) => r.fits), [true, false, false])
  const small = S.comparePlans({ ...base, orders: 90, members: 0 }, live)
  assert.equal(small.best, 'site_pct')       // 90 × 1,25 = 112,50 < 189
  assert.equal(S.comparePlans({ ...base, basketDh: null }, live).best, null)
})

test('prefill from the last 30 days: only with 10 orders or more', () => {
  assert.equal(S.prefillFromFunnel(null), null)
  assert.equal(S.prefillFromFunnel({ received: 9, confirmed: 5, shipped: 5 }), null)
  assert.deepEqual(S.prefillFromFunnel({ received: 600, confirmed: 420, shipped: 399 }), { perDay: 20, confirmRate: 70, shipShare: 95 })
  assert.deepEqual(S.prefillFromFunnel({ received: 12, confirmed: 0, shipped: 0 }), { perDay: 1, confirmRate: 0, shipShare: 100 })
})

test('no price is written in the simulator: every number comes from the prices of the API', () => {
  const src = readFileSync(new URL('../src/components/billing/PriceSimulator.tsx', import.meta.url), 'utf8')
  for (const v of ['2.1', '2,10', '0.2', '0,20', '189', '0.005', '99']) assert.ok(!src.includes(v), v)
  const lib = readFileSync(new URL('../src/lib/price-simulator.ts', import.meta.url), 'utf8').split('\n').filter((l) => !l.trim().startsWith('//') && !l.trim().startsWith('*') && !l.trim().startsWith('/**'))
  assert.ok(!/\b(2\.1|189|0\.005|99)\b/.test(lib.join('\n')))
})
