// Encaissements page: amounts typed by the merchant, fees math, which parcels can go in one payment,
// late delay per carrier, carrier names, nav entry, API path, and four languages in sync.
// Run: npm test  (node --test; Node ≥ 22.18 strips the types of src/lib/cash.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as C from '../src/lib/cash.ts'

const row = (id, over = {}) => ({
  id, ref: '#' + id, source: 'sellio_store', customerName: 'X', city: 'Rabat', amount: 100, carrier: 'ozon',
  trackingCode: 'OZ' + id, deliveredAt: '2026-12-01T10:00:00Z', days: 13, late: true, paid: false, paidAt: null,
  settlementId: null, ...over,
})

test('amount typed by the merchant: spaces and comma accepted, bad values refused', () => {
  assert.equal(C.parseAmount('1 250,50'), 1250.5)
  assert.equal(C.parseAmount('1250.5'), 1250.5)
  assert.equal(C.parseAmount(' 0 '), 0)
  assert.equal(C.parseAmount('12 000'), 12000)
  for (const bad of ['', 'abc', '-5', '1.234', '1,2,3', '100000000', '1e5']) assert.equal(C.parseAmount(bad), null, bad)
})

test('payment math: cash collected, fees kept and their share; extra received is negative fees', () => {
  assert.deepEqual(C.paymentMath([{ amount: 199.9 }, { amount: 300.1 }], 450), { cod: 500, fees: 50, feesPct: 10 })
  assert.deepEqual(C.paymentMath([{ amount: 200 }], 210), { cod: 200, fees: -10, feesPct: -5 })
  assert.deepEqual(C.paymentMath([{ amount: 200 }], null), { cod: 200, fees: null, feesPct: null })
  assert.deepEqual(C.paymentMath([], 0), { cod: 0, fees: 0, feesPct: null })
})

test('one payment = unpaid parcels of one carrier, at most 2000', () => {
  assert.deepEqual(C.selectionState([]), { ok: false, reason: 'empty' })
  assert.deepEqual(C.selectionState([row('1'), row('2')]), { ok: true, carrier: 'ozon' })
  assert.deepEqual(C.selectionState([row('1'), row('2', { carrier: 'sendit' })]), { ok: false, reason: 'mixed' })
  assert.deepEqual(C.selectionState([row('1'), row('2', { paid: true })]), { ok: false, reason: 'paid' })
  const many = Array.from({ length: C.MAX_ORDERS + 1 }, (_, i) => row(String(i)))
  assert.deepEqual(C.selectionState(many), { ok: false, reason: 'too_many' })
  assert.deepEqual(C.selectionState([row('1', { carrier: 'none' })]), { ok: true, carrier: 'none' })
})

test('adding parcels from a statement keeps the order and never adds one twice', () => {
  const m = C.mergeRows([row('1'), row('2')], [row('2'), row('3'), row('3')])
  assert.deepEqual(m.map((r) => r.id), ['1', '2', '3'])
})

test('late delay per carrier: whole days within 1..90, default 7', () => {
  assert.equal(C.LATE_DAYS_DEFAULT, 7)
  assert.equal(C.parseLateDays('7'), 7)
  assert.equal(C.parseLateDays(' 14 '), 14)
  assert.equal(C.parseLateDays('1'), 1)
  assert.equal(C.parseLateDays('90'), 90)
  for (const bad of ['0', '91', '', '7.5', '-3', 'abc', '1000']) assert.equal(C.parseLateDays(bad), null, bad)
  assert.equal(C.parseLateDays('5', 5, 6), 5)
  assert.equal(C.parseLateDays('7', 5, 6), null)
})

test('carrier names; no carrier reads « Sans transporteur »', () => {
  assert.equal(C.carrierName('ozon'), 'Ozon Express')
  assert.equal(C.carrierName('elite'), 'Elite Delivery')
  assert.equal(C.carrierName('newco'), 'Newco')
  assert.equal(C.carrierName('none'), 'Sans transporteur')
  assert.equal(C.carrierName(null), 'Sans transporteur')
})

test('payment ids are UUIDs (same id sent twice records the payment once)', () => {
  const re = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
  assert.match(C.newPaymentId(), re)
  assert.match(C.newPaymentId({}), re)
  assert.notEqual(C.newPaymentId({}), C.newPaymentId({}))
})

test('nav: Encaissements first in « Argent », then Rentabilité (founder’s order, 19 Dec); the API module never sends a tenant id', () => {
  const shell = readFileSync(new URL('../src/components/layout/AppShell.tsx', import.meta.url), 'utf8')
  assert.match(shell, /\{ href: '\/cash', icon: Banknote, label: tx\('Encaissements'\) \}/)
  assert.ok(shell.indexOf("href: '/cash'") < shell.indexOf("href: '/profit'"))
  const api = readFileSync(new URL('../src/lib/cash-api.ts', import.meta.url), 'utf8')
  assert.match(api, /\/api\/cod-cash/)
  assert.ok(!/tenant/i.test(api))
})

test('translations: every Encaissements text exists in en / ar / es, same placeholders', () => {
  const keys = new Set(['Sans transporteur'])
  const src = readFileSync(new URL('../src/app/(dashboard)/cash/page.tsx', import.meta.url), 'utf8')
  for (const m of src.matchAll(/tx\((['"])((?:(?!\1).)*)\1/g)) keys.add(m[2])
  for (const map of [C.STATE_LABEL, C.EMPTY_TEXT]) for (const v of Object.values(map)) keys.add(v)
  assert.ok(keys.size > 80)
  for (const lang of ['en', 'ar', 'es']) {
    const dict = JSON.parse(readFileSync(new URL(`../messages/ui/${lang}.json`, import.meta.url), 'utf8'))
    for (const k of keys) {
      assert.ok(typeof dict[k] === 'string' && dict[k].trim() !== '', `${lang}: ${k}`)
      const ph = (s) => [...s.matchAll(/\{\d+\}/g)].map((x) => x[0]).sort().join()
      assert.equal(ph(dict[k]), ph(k), `${lang} placeholders: ${k}`)
    }
  }
})
