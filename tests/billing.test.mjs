// Modular billing in the dashboard: money and actions shown to the merchant, recharge checks, banners,
// plans offered, manual confirmation, AI mode, ledger labels, and every text in four languages.
// Run: npm test  (node --test; Node ≥ 22.18 strips the types of src/lib/billing.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import * as B from '../src/lib/billing.ts'

const prices = {
  plans: { essentiel: 149, site_flat: 199 }, siteCommissionRate: 0.03,
  actionCosts: { carrier_push: 1 }, actionPrice: 0.2, aiConfirmationPrice: 2.1,
  minRecharge: { site_commission: 50, ai_confirmation: 50, actions: 50 },
}

test('money in DH with two decimals, actions and confirmations left', () => {
  assert.match(B.fmtDh(50, 'en-US'), /^50\.00 DH$/)
  assert.match(B.fmtDh('2.1', 'en-US'), /^2\.10 DH$/)
  assert.match(B.fmtDh('abc', 'en-US'), /^0\.00 DH$/)
  assert.equal(B.actionsFor(50, 0.2), 250)
  assert.equal(B.actionsFor(0.39, 0.2), 1)
  assert.equal(B.confirmationsLeft(21, 2.1), 10)
  assert.equal(B.confirmationsLeft(2.09, 2.1), 0)
  assert.equal(B.confirmationsLeft(10, 0), 0)
})

test('recharge form: wallet, amount with 2 decimals, minimum, reference', () => {
  const ok = { kind: 'actions', amount: 50, transferRef: 'VIR-123' }
  assert.equal(B.rechargeError(ok, prices), null)
  assert.equal(B.rechargeError({ ...ok, kind: 'x' }, prices).msg, 'Choisissez un solde')
  assert.equal(B.rechargeError({ ...ok, amount: 0 }, prices).msg, 'Indiquez le montant du virement')
  assert.equal(B.rechargeError({ ...ok, amount: 50.123 }, prices).msg, 'Montant invalide (2 décimales au plus)')
  assert.deepEqual(B.rechargeError({ ...ok, amount: 49.99 }, prices), { msg: 'Recharge minimum : {0} DH', vars: [50] })
  assert.equal(B.rechargeError({ ...ok, transferRef: ' a ' }, prices).msg, 'Indiquez la référence du virement')
  assert.equal(B.rechargeError({ ...ok, transferRef: 'x'.repeat(101) }, prices).msg, 'Référence trop longue (100 caractères au plus)')
})

test('cart: lines in wallet order, plan months priced, one exact total, checks before the payment step and with the reference', () => {
  const c = { amounts: { actions: '50', ai_confirmation: '60,50' }, months: 2, planPriceDh: 50, transferRef: '' }
  assert.deepEqual(B.cartLines(c), [{ kind: 'ai_confirmation', amount_dh: 60.5 }, { kind: 'actions', amount_dh: 50 }])
  assert.equal(B.cartPlanAmount(c), 100)
  assert.equal(B.cartTotal(c), 210.5)
  assert.equal(B.cartTotal({ amounts: { actions: '0.1', ai_confirmation: '0.2' }, months: 0, planPriceDh: null }), 0.3)
  assert.equal(B.cartTotal({ amounts: { actions: 'abc' }, months: 1, planPriceDh: 189 }), 189)
  assert.equal(B.cartItemsError(c, prices), null)
  assert.equal(B.cartError(c, prices).msg, 'Indiquez la référence du virement')
  assert.equal(B.cartError({ ...c, transferRef: 'VIR-1' }, prices), null)
  assert.equal(B.cartItemsError({ amounts: {}, months: 0, planPriceDh: 50 }, prices).msg, 'Ajoutez au moins un élément au panier')
  assert.equal(B.cartItemsError({ amounts: {}, months: 13, planPriceDh: 50 }, prices).msg, 'Nombre de mois invalide (1 à 12)')
  assert.equal(B.cartItemsError({ amounts: {}, months: 1, planPriceDh: null }, prices).msg, 'Votre formule n’a pas d’abonnement à payer')
  assert.deepEqual(B.cartItemsError({ amounts: { actions: '40' }, months: 0, planPriceDh: null }, prices), { msg: 'Recharge minimum : {0} DH', vars: [50] })
  assert.equal(B.cartItemsError({ amounts: { actions: '' }, months: 0, planPriceDh: null }, prices).msg, 'Indiquez le montant du virement')
  assert.deepEqual(B.cartPayload({ ...c, transferRef: ' VIR-1 ' }),
    { transfer_ref: 'VIR-1', lines: [{ kind: 'ai_confirmation', amount_dh: 60.5 }, { kind: 'actions', amount_dh: 50 }], plan_months: 2 })
})

test('a site merchant is never offered Essentiel at signup', () => {
  assert.deepEqual(B.plansOffered(false), ['site_pct', 'site_flat'])
  assert.deepEqual(B.plansOffered(true), ['essentiel', 'site_pct', 'site_flat'])
  assert.deepEqual(B.plansOffered(null), ['essentiel', 'site_pct', 'site_flat'])
})

test('manual confirmation: who can decide, and recall dates', () => {
  for (const s of ['awaiting_manual_confirm', 'unreachable', 'postponed', 'awaiting_ai_balance']) assert.ok(B.canDecide(s), s)
  for (const s of ['confirmed', 'shipped', 'delivered', 'canceled', null, undefined]) assert.equal(B.canDecide(s), false, String(s))
  const now = Date.parse('2026-12-17T10:00:00Z')
  assert.equal(B.recallError('postpone', '', now), 'Choisissez quand rappeler le client')
  assert.equal(B.recallError('unreachable', '', now), null)
  assert.equal(B.recallError('postpone', 'nope', now), 'Date de rappel invalide')
  assert.equal(B.recallError('postpone', '2026-12-17T08:00:00Z', now), 'La date de rappel est passée')
  assert.equal(B.recallError('postpone', '2027-03-01T08:00:00Z', now), 'Rappel dans 60 jours au plus')
  assert.equal(B.recallError('postpone', '2026-12-18T09:00:00Z', now), null)
})

test('AI mode: same checks as the database, and only the fields of the chosen mode are sent', () => {
  assert.equal(B.aiModeError({ mode: 'all', params: {} }), null)
  assert.equal(B.aiModeError({ mode: 'night', params: { start: '20:00', end: '08:00' } }), null)
  assert.ok(B.aiModeError({ mode: 'night', params: { start: '20:00', end: '20:00' } }))
  assert.ok(B.aiModeError({ mode: 'night', params: { start: '24:00', end: '08:00' } }))
  assert.equal(B.aiModeError({ mode: 'percentage', params: { pct: 40 } }), null)
  assert.ok(B.aiModeError({ mode: 'percentage', params: { pct: 101 } }))
  assert.ok(B.aiModeError({ mode: 'percentage', params: { pct: 12.5 } }))
  assert.equal(B.aiModeError({ mode: 'source', params: { sources: ['shopify'] } }), null)
  assert.ok(B.aiModeError({ mode: 'source', params: { sources: [] } }))
  assert.ok(B.aiModeError({ mode: 'source', params: { sources: ['amazon'] } }))
  assert.deepEqual(B.aiModePayload({ mode: 'night', params: { start: '20:00', end: '08:00', pct: 3, sources: ['x'] } }),
    { mode: 'night', params: { start: '20:00', end: '08:00' } })
  assert.deepEqual(B.aiModePayload({ mode: 'off', params: { pct: 3 } }), { mode: 'off', params: {} })
})

test('ledger: AI reading of orders spends nothing; carrier push is the only action reason', () => {
  assert.equal(Object.keys(B.LEDGER_LABEL).some((k) => k.includes('ai_parse')), false)
  assert.equal(B.ledgerLabel('action_carrier_push'), 'Envoi au transporteur')
  assert.equal(B.ledgerLabel('something_new'), 'something_new')
  assert.equal(B.ledgerAmount({ kind: 'actions', amount: -1 }, 'en-US'), '−1')
  assert.match(B.ledgerAmount({ kind: 'ai_confirmation', amount: 50 }, 'en-US'), /^\+50\.00 DH$/)
})

const ALL_REASONS = ['plan_required', 'plan_pending_activation', 'subscription_expiring', 'subscription_grace', 'subscription_blocked',
  'site_commission', 'ai_balance', 'push_blocked', 'reconnect_app']
const sub = (over = {}) => ({ state: 'grace', plan: 'essentiel', periodEnd: null, graceEnd: '2026-12-20', daysLeft: 2, paymentDeclared: false, ...over })
const banner = (over = {}) => ({ reasons: ALL_REASONS, heldSiteOrders: 2, aiWaitingOrders: 3, pushBlockedOrders: 4, subscription: sub(), pendingPlanChange: null, ...over })

test('banner: every reason has a line, a link and the right recharge', () => {
  const lines = B.bannerLines(banner())
  assert.deepEqual(lines.map((l) => l.reason), ALL_REASONS)
  const by = Object.fromEntries(lines.map((l) => [l.reason, l]))
  assert.equal(by.site_commission.href, '/billing?recharge=site_commission')
  assert.equal(by.ai_balance.href, '/billing?recharge=ai_confirmation')
  assert.equal(by.push_blocked.href, '/billing?recharge=actions')
  for (const r of ['subscription_expiring', 'subscription_grace', 'subscription_blocked']) assert.equal(by[r].href, '/billing?pay=plan')
  assert.deepEqual(by.push_blocked.vars, [4])
  assert.equal(by.reconnect_app.href, '/integrations')
  assert.deepEqual(by.subscription_grace.vars, ['2026-12-20'])
  assert.equal(B.bannerLines(null).length, 0)
  for (const l of lines) assert.equal((l.text.match(/\{\d+\}/g) ?? []).length, l.vars.length, l.reason)
  const today = B.bannerLines(banner({ reasons: ['subscription_expiring'], subscription: sub({ daysLeft: 0 }) }))
  assert.equal(today[0].text, 'Votre abonnement se termine aujourd’hui')
})

// ---- every text of the billing screens exists in en, es and ar, with the same placeholders ----
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const lit = /tx\(\s*(['"])((?:\\.|(?!\1).)*?)\1/g
const unq = (s) => s.replace(/\\(['"\\])/g, '$1')
function txLiterals(src) { return [...src.matchAll(lit)].map((m) => unq(m[2])) }
function dictValues(src, name) {
  const m = src.match(new RegExp(`(?:const|let) ${name}\\b[^=]*=\\s*([\\[{][\\s\\S]*?\\n?[\\]}])\\s*\\n`))
  assert.ok(m, name)
  return [...m[1].matchAll(/(?:label:\s*|:\s*)'((?:\\.|[^'])*)'/g)].map((x) => unq(x[1])).filter((s) => !/^(all|night|percentage|source|off)$/.test(s))
}

const BILLING_FILES = [
  ...readdirSync(new URL('../src/components/billing/', import.meta.url)).map((f) => 'src/components/billing/' + f),
  'src/app/(dashboard)/billing/page.tsx',
]

function billingKeys() {
  const keys = new Set()
  for (const f of BILLING_FILES) for (const k of txLiterals(read(f))) keys.add(k)
  for (const k of Object.values(B.PLAN_NAME)) keys.add(k)
  for (const k of Object.values(B.LEDGER_LABEL)) keys.add(k)
  for (const l of B.bannerLines(banner())) keys.add(l.text)
  keys.add('Votre abonnement se termine aujourd’hui')
  const lib = read('src/lib/billing.ts')
  for (const m of lib.matchAll(/(?:msg: |return |\? |: )'([A-ZÀ-Ý][^']*)'/g)) keys.add(m[1])
  keys.add('Recharge minimum : {0} DH')
  for (const k of dictValues(read('src/components/billing/RechargeDialog.tsx'), 'WALLET_NAME')) keys.add(k)
  for (const k of dictValues(read('src/components/billing/PlanPicker.tsx'), 'BLURB')) keys.add(k)
  for (const k of dictValues(read('src/components/billing/AiModeSettings.tsx'), 'MODES')) keys.add(k)
  for (const k of dictValues(read('src/components/billing/AiModeSettings.tsx'), 'SOURCE_NAME')) keys.add(k)
  for (const k of dictValues(read('src/app/(dashboard)/billing/page.tsx'), 'STATE_TEXT')) keys.add(k)
  for (const k of dictValues(read('src/components/billing/OrderBillingLog.tsx'), 'OUTCOME')) keys.add(k)
  // activation screens with the modular billing (Instagram optional, plan chosen after)
  for (const f of ['src/components/store/AccountActivation.tsx', 'src/components/store/ActivateStep.tsx', 'src/components/store/RequestSent.tsx']) for (const k of txLiterals(read(f))) keys.add(k)
  // texts added to existing screens for billing
  for (const k of ['Facturation', 'À appeler', '{0} confirmations IA', '{0} actions', 'Voir la facturation', 'Plus d’actions : recharger',
    'Injoignable', 'Reporter', 'rappel {0}', '{0} appel(s)']) keys.add(k)
  return [...keys]
}

test('profit: real Sellio fees come from the API (ledger for modular orders), not 5 DH × delivered', () => {
  const profit = read('src/app/(dashboard)/profit/page.tsx')
  assert.match(profit, /fees: p\.fees, ads: p\.ads/)
  assert.match(profit, /fees: modular \? p\.fees : expDelivered \* fee,/)
})

test('activation screens: no free deliveries promised and Instagram optional when modular', () => {
  const act = read('src/components/store/AccountActivation.tsx')
  assert.match(act, /modular \? tx\('Après l’activation, vous choisissez votre formule dans « Facturation ».'\)/)
  for (const f of ['src/components/store/AccountActivation.tsx', 'src/components/store/ActivateStep.tsx'])
    assert.match(read(f), /modular \? tx\('Suivez @\{0\} sur Instagram \(facultatif\).'/, f)
  assert.match(read('src/components/store/RequestSent.tsx'), /optional \? tx\('Vous pouvez aussi suivre/)
})

test('every billing text is translated in en, es and ar with the same placeholders', () => {
  const keys = billingKeys()
  assert.ok(keys.length > 80, String(keys.length))
  const ph = (s) => [...s.matchAll(/\{\d+\}/g)].map((x) => x[0]).sort().join()
  const missing = []
  for (const lang of ['en', 'es', 'ar']) {
    const dict = JSON.parse(read(`messages/ui/${lang}.json`))
    for (const k of keys) {
      if (!(typeof dict[k] === 'string' && dict[k].trim() !== '')) { missing.push(`${lang}: ${k}`); continue }
      assert.equal(ph(dict[k]), ph(k), `${lang} placeholders: ${k}`)
    }
  }
  assert.deepEqual(missing, [])
})

export { billingKeys }

test('bank accounts: RIB digits only, grouped 3-3-16-2 as banks print it; the founder form is checked', () => {
  const rib = '1'.repeat(24)
  assert.equal(B.ribDigits(' 111 111 1111111111111111 11 '), rib)
  assert.equal(B.ribDigits('111-111.1111111111111111.11'), rib)
  assert.equal(B.fmtRib(rib), '111 111 1111111111111111 11')
  assert.equal(B.fmtRib('123'), '123')                                             // not 24 digits: shown as typed
  assert.equal(B.bankAccountsError([]), null)
  assert.equal(B.bankAccountsError([{ bank: 'A', holder: 'S', rib: B.fmtRib(rib) }]), null)
  assert.equal(B.bankAccountsError([{ bank: '', holder: 'S', rib }]).msg, 'Compte {0} : nom de la banque requis.')
  assert.equal(B.bankAccountsError([{ bank: 'A', holder: ' ', rib }]).msg, 'Compte {0} : titulaire requis.')
  assert.deepEqual(B.bankAccountsError([{ bank: 'A', holder: 'S', rib }, { bank: 'B', holder: 'S', rib: '12' }]), { msg: 'Compte {0} : le RIB doit avoir 24 chiffres.', vars: [2] })
  const three = [1, 2, 3].map(() => ({ bank: 'A', holder: 'S', rib }))
  assert.equal(B.bankAccountsError(three).msg, 'Deux comptes au plus.')
})

test('cart: confirmatrice places are a line of their own, priced per place and per month, sent without a price', () => {
  const team = { newSeats: 2, renewIds: ['s1'], months: 3, seatPriceDh: 99 }
  assert.equal(B.cartTeamSeats(team), 3)
  assert.equal(B.cartTeamAmount({ team }), 891)                      // 99 × 3 places × 3 months
  assert.equal(B.cartTotal({ amounts: { actions: '50' }, months: 0, planPriceDh: null, team }), 941)
  assert.equal(B.cartItemsError({ amounts: {}, months: 0, planPriceDh: null, team }, null), null)
  assert.deepEqual(B.cartItemsError({ amounts: {}, months: 0, planPriceDh: null, team: { ...team, newSeats: 0, renewIds: [] } }, null), { msg: 'Ajoutez au moins un élément au panier' })
  const body = B.cartPayload({ amounts: {}, months: 0, planPriceDh: null, team, transferRef: ' VIR-9 ' })
  assert.deepEqual(body, { transfer_ref: 'VIR-9', lines: [], plan_months: 0, team: { new_seats: 2, renew_seats: ['s1'], months: 3 } })
  assert.equal('team' in B.cartPayload({ amounts: { actions: '50' }, months: 0, planPriceDh: null, transferRef: 'VIR-9' }), false)
  // The places never take from a balance: no wallet line is added for them.
  assert.deepEqual(body.lines, [])
})

test('order page: one final cost of the parcel, refunds and given-back holds cancel out (founder, 23 Dec 2026)', async () => {
  const B = await import('../src/lib/billing.ts')
  // The order of the screenshot: AI hold then given back, commission, 5 sends of which 4 refused and given back.
  const fees = [
    { kind: 'ai_confirmation', amount: '-2.10' }, { kind: 'site_commission', amount: '-7.50' }, { kind: 'ai_confirmation', amount: '2.10' },
    ...Array.from({ length: 4 }, () => [{ kind: 'actions', amount: '-1.00' }, { kind: 'actions', amount: '1.00' }]).flat(),
    { kind: 'actions', amount: '-1.00' },
  ]
  assert.deepEqual(B.orderNetCost(fees), { dh: 7.5, actions: 1 })
  assert.deepEqual(B.orderNetCost([{ kind: 'actions', amount: '-1' }, { kind: 'actions', amount: '1' }]), { dh: 0, actions: 0 })
  const log = readFileSync(new URL('../src/components/billing/OrderBillingLog.tsx', import.meta.url), 'utf8')
  assert.match(log, /costText\(orderNetCost\(fees\), loc\)/)
  assert.doesNotMatch(log, /fees\.map\(/, 'no line-by-line fees on the order page')
})
