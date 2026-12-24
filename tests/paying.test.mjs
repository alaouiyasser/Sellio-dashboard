// « Payant » in the founder console: when to ask, the amount typed, the words of each state, and the screens wired.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseAmount, shouldAsk, statusText } from '../src/lib/paying.ts'

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8')
const state = (o = {}) => ({ ready: true, paying: false, record: null, test: null, founder: false,
  payment: { source: 'transfer', id: 'T1', amountDh: 189, at: '2026-12-24T10:00:00Z' }, ...o })
const rec = (o = {}) => ({ amountDh: 189, source: 'transfer', markedAt: '2026-12-24T10:00:00Z', status: 'waiting', sentAt: null, lastError: null, lastErrorAt: null, ...o })

test('« Payant ? » is asked once, for a real payment only: never for a test account, the founder, a decided merchant or before the SQL', () => {
  assert.equal(shouldAsk(state()), true)
  for (const o of [{ ready: false }, { payment: null }, { record: rec() }, { record: rec({ status: 'sent' }), paying: true }, { test: { undoable: true } }, { founder: true }]) {
    assert.equal(shouldAsk(state(o)), false, JSON.stringify(o))
  }
})

test('amount typed: comma, spaces, two decimals; everything else refused', () => {
  assert.equal(parseAmount('189'), 189); assert.equal(parseAmount(' 1 189,50 '), 1189.5); assert.equal(parseAmount('1\u202f000.5'), 1000.5)
  for (const v of ['', '0', '0,5', '-5', '10,555', '1e3', 'abc', '100001', '12,3,4']) assert.equal(parseAmount(v), null, v)
})

test('states: only « à vérifier » offers a retry; « envoyé » is final even when « Payant » is taken off', () => {
  assert.equal(statusText(rec({ status: 'sent' }), true).tone, 'success')
  assert.equal(statusText(rec({ status: 'sent' }), false).label, 'Envoyé à Meta')
  assert.equal(statusText(rec(), false).label, 'Pas envoyé')
  assert.equal(statusText(rec(), true).label, 'En attente')
  assert.equal(statusText(rec({ lastError: 'blocked' }), true).label, 'Bloqué chez lui')
  assert.deepEqual(['waiting', 'claimed', 'sent', 'unsure'].map((s) => statusText(rec({ status: s }), true).retry), [false, false, false, true])
})

test('wired: the four validations of the queue ask, a refusal never does; the merchant page and the list show it', () => {
  const q = read('app/admin/billing/page.tsx')
  assert.equal((q.match(/, (t|r|s)\)\n/g) ?? []).length, 4)
  for (const f of ['rejectTransfer', 'rejectRecharge', 'rejectPayment', 'cancelChoice', 'rejectUpgrade']) {
    const line = q.split('\n').find((l) => l.includes(`adminBillingApi.${f}(`))
    assert.doesNotMatch(line, /, [trs]\)$/, f)
  }
  assert.match(q, /if \(state && shouldAsk\(state\)\) setAsk/)
  assert.match(read('app/admin/merchants/[id]/page.tsx'), /<MerchantPaying tenantId=\{m\.id\} name=\{m\.name\} \/>/)
  assert.match(read('app/admin/merchants/page.tsx'), /paying\.has\(m\.id\)/)
})
