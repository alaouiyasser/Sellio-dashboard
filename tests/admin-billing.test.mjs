// Founder admin of the modular billing: queue rules, months, wallet corrections, welcome offers and every
// setting checked like the API and SQL do; pages and menu wired. Run: npm test (Node ≥ 22.18 strips types).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import * as A from '../src/lib/admin-billing.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const sub = (over = {}) => ({ id: 's1', tenant_id: 't1', plan: 'essentiel', status: 'pending_activation', period_start: null, period_end: null,
  price_dh: 50, pending_plan: null, pending_from: null, payment_ref: null, created_at: '2027-01-02T10:00:00Z', tenants: null, ...over })

test('queue: what each plan row waits for, months prefilled and checked like subscription_activate', () => {
  assert.equal(A.subscriptionTask(sub()), 'activate')
  assert.equal(A.subscriptionTask(sub({ status: 'pending_payment' })), 'activate')
  assert.equal(A.subscriptionTask(sub({ status: 'active', payment_ref: 'VIR-1' })), 'payment')
  assert.equal(A.subscriptionTask(sub({ status: 'active' })), null)
  assert.equal(A.defaultMonths('site_pct'), 0)
  assert.equal(A.defaultMonths('site_flat'), 1)
  assert.equal(A.monthsError('site_pct', 0), null)
  assert.ok(A.monthsError('site_flat', 0))
  assert.equal(A.monthsError('essentiel', 0, 1), null) // free months of a welcome offer: the API decides
  assert.ok(A.monthsError('essentiel', 25))
  assert.ok(A.monthsError('essentiel', 1.5))
  assert.equal(A.amountDue(sub({ plan: 'site_flat', price_dh: '189' }), 3), 567)
  assert.equal(A.amountDue(sub({ plan: 'site_pct', price_dh: 0 }), 5), 0)
  assert.equal(A.tenantName({ tenant_id: 'abcdef123456', tenants: { name: 'Nexa', company_name: null } }), 'Nexa')
  assert.equal(A.tenantName({ tenant_id: 'abcdef123456', tenants: null }), 'abcdef12')
})

test('wallet correction: same checks as adjustWallet', () => {
  assert.equal(A.adjustError('actions', 250, 'geste'), null)
  assert.equal(A.adjustError('actions', -10, 'erreur'), null)
  assert.ok(A.adjustError('actions', 2.5, 'x'))
  assert.equal(A.adjustError('ai_confirmation', 2.1, 'x'), null)
  assert.ok(A.adjustError('ai_confirmation', 2.105, 'x'))
  assert.ok(A.adjustError('site_commission', 0, 'x'))
  assert.ok(A.adjustError('site_commission', 100_001, 'x'))
  assert.ok(A.adjustError('actions', 10, '   '))
})

test('welcome offer form: same checks as parseOffer, and a readable summary', () => {
  const ok = A.offerBody({ name: ' Lancement ', actions: '250', ai_confirmation_dh: '21,00', site_welcome_orders: '10', free_months_essentiel: '1' })
  assert.deepEqual(ok, { body: { name: 'Lancement', actions: 250, ai_confirmation_dh: 21, site_welcome_orders: 10, free_months_essentiel: 1 } })
  assert.ok('error' in A.offerBody({ ...A.emptyOffer, name: 'x' }))
  assert.ok('error' in A.offerBody({ ...A.emptyOffer, name: 'Ok', actions: '1.5' }))
  assert.ok('error' in A.offerBody({ ...A.emptyOffer, name: 'Ok', ai_confirmation_dh: '1.234' }))
  assert.ok('error' in A.offerBody({ ...A.emptyOffer, name: 'Ok', free_months_essentiel: '25' }))
  assert.equal(A.offerSummary({ actions: 250, ai_confirmation_dh: '21', site_welcome_orders: 0, free_months_essentiel: 0 }), '250 actions · 21,00 DH IA')
  assert.equal(A.offerSummary({ actions: 0, ai_confirmation_dh: 0, site_welcome_orders: 0, free_months_essentiel: 0 }), 'Rien')
  assert.deepEqual(A.offerToForm({ id: 'o', name: 'N', actions: 1, ai_confirmation_dh: '2.10', site_welcome_orders: 3, free_months_essentiel: 0, active: false }),
    { name: 'N', actions: '1', ai_confirmation_dh: '2.1', site_welcome_orders: '3', free_months_essentiel: '0' })
})

test('settings: every key billing_setting_set accepts, and no removed one', () => {
  // The latest billing_setting_set: the confirmatrice seats file (20 Dec 2026) redefines it with two more keys.
  const apiSql = new URL('../../sellio/docs/sql/2026-12-20-team-confirm.sql', import.meta.url)
  const sql = existsSync(apiSql) ? readFileSync(apiSql, 'utf8').match(/function public\.billing_setting_set[\s\S]*?end \$function\$;/)?.[0] : null
  const keys = A.SETTINGS.map((s) => s.key)
  if (sql) for (const k of keys) assert.match(sql, new RegExp(`'${k}'`), k) // only when the API repo sits beside this one
  assert.deepEqual([...keys].sort(), ['action_price_dh', 'actions_min_recharge_dh', 'actions_per_carrier_push', 'ai_confirmation_min_recharge_dh',
    'ai_confirmation_price_dh', 'ai_max_reminders', 'ai_max_replies', 'modular_enabled', 'plan_prices_dh', 'site_commission_floor_dh',
    'site_commission_min_recharge_dh', 'site_commission_rate', 'subscription_grace_days', 'team_free_seats', 'team_seat_price_dh', 'wallet_low_thresholds'])
  for (const gone of ['action_packs', 'actions_per_ai_parse', 'actions_per_tracking_link', 'actions_per_driver_message']) assert.equal(A.settingMeta(gone), null, gone)
})

test('settings: form text in, the JSON value the SQL accepts out', () => {
  const m = (k) => A.settingMeta(k)
  assert.deepEqual(A.settingFromForm(m('site_commission_rate'), { value: '0,5' }), { value: 0.005 })
  assert.deepEqual(A.settingToForm(m('site_commission_rate'), 0.005), { value: '0.5' })
  assert.ok('error' in A.settingFromForm(m('site_commission_rate'), { value: '100' }))
  assert.ok('error' in A.settingFromForm(m('site_commission_rate'), { value: '0' }))
  assert.deepEqual(A.settingFromForm(m('action_price_dh'), { value: '0.20' }), { value: 0.2 })
  assert.ok('error' in A.settingFromForm(m('action_price_dh'), { value: '0' }))
  assert.ok('error' in A.settingFromForm(m('ai_confirmation_price_dh'), { value: '2.105' }))
  assert.deepEqual(A.settingFromForm(m('actions_per_carrier_push'), { value: '1' }), { value: 1 })
  assert.deepEqual(A.settingFromForm(m('team_seat_price_dh'), { value: '0' }), { value: 0 })
  assert.deepEqual(A.settingFromForm(m('team_seat_price_dh'), { value: '99' }), { value: 99 })
  assert.ok('error' in A.settingFromForm(m('team_seat_price_dh'), { value: '-1' }))
  assert.deepEqual(A.settingFromForm(m('team_free_seats'), { value: '2' }), { value: 2 })
  assert.ok('error' in A.settingFromForm(m('team_free_seats'), { value: '51' }))
  assert.ok('error' in A.settingFromForm(m('subscription_grace_days'), { value: '1.5' }))
  assert.deepEqual(A.settingFromForm(m('site_commission_floor_dh'), { value: '-100' }), { value: -100 })
  assert.ok('error' in A.settingFromForm(m('site_commission_floor_dh'), { value: '5' }))
  assert.deepEqual(A.settingFromForm(m('plan_prices_dh'), { essentiel: '50', site_flat: '189' }), { value: { essentiel: 50, site_flat: 189 } })
  assert.ok('error' in A.settingFromForm(m('plan_prices_dh'), { essentiel: '0', site_flat: '189' }))
  assert.deepEqual(A.settingFromForm(m('wallet_low_thresholds'), { actions: '20', ai_confirmation_count: '20', site_commission_dh: '50' }),
    { value: { actions: 20, ai_confirmation_count: 20, site_commission_dh: 50 } })
  assert.deepEqual(A.settingToForm(m('wallet_low_thresholds'), { actions: 20, ai_confirmation_count: 20, site_commission_dh: 50 }),
    { actions: '20', ai_confirmation_count: '20', site_commission_dh: '50' })
  assert.deepEqual(A.settingFromForm(m('modular_enabled'), { value: 'true' }), { value: true })
  assert.equal(A.settingText(m('site_commission_rate'), 0.005), '0,5 %')
  assert.equal(A.settingText(m('modular_enabled'), false), 'Non')
  assert.equal(A.settingText(null, { a: 1 }), '{"a":1}')
})

test('revenue range: last N Morocco days, today included', () => {
  assert.deepEqual(A.rangeFor(1, new Date('2026-12-17T12:00:00Z')), { from: '2026-12-17', to: '2026-12-17' })
  assert.deepEqual(A.rangeFor(30, new Date('2026-12-17T12:00:00Z')), { from: '2026-11-18', to: '2026-12-17' })
  assert.deepEqual(A.rangeFor(365, new Date('2026-12-17T12:00:00Z')).from, '2025-12-18')
})

test('pages exist, menu entry, flag switch retyped, merchant page swaps the credits grant', () => {
  for (const p of ['billing', 'billing/settings', 'billing/welcome-offers']) assert.ok(existsSync(new URL(`../src/app/admin/${p}/page.tsx`, import.meta.url)), p)
  assert.match(read('../src/app/admin/layout.tsx'), /\{ href: '\/admin\/billing', label: 'Facturation', icon: Wallet \}/)
  const settings = read('../src/app/admin/billing/settings/page.tsx')
  assert.match(settings, /retype\.trim\(\) !== 'modular_enabled'/)
  assert.match(settings, /setSetting\('modular_enabled', next, 'modular_enabled'\)/)
  const merchant = read('../src/app/admin/merchants/[id]/page.tsx')
  assert.match(merchant, /modular !== true && <GrantCredits/)
  assert.match(merchant, /modular === true && <MerchantBilling tenantId=\{m\.id\} \/>/)
  const api = read('../src/lib/admin-billing-api.ts')
  for (const r of ['/queue', '/recharges/', '/reject-payment', '/upgrade/approve', '/upgrade/reject', '/adjust', '/tenants/', '/welcome-offers', '/overview?from=', '/settings']) assert.ok(api.includes(r), r)
})

test('duplicateText: says what the other declaration of the same transfer paid for, and whether it went through', async () => {
  const { duplicateText } = await import('../src/lib/admin-billing.ts')
  const mad = (n) => `${n.toFixed(2)} DH`
  assert.equal(duplicateText({ id: 'a', tenantId: 't', source: 'recharge', what: 'actions', status: 'validated', amountDh: 50, requestedAt: null }, mad), 'recharge Actions déjà validé(e), 50.00 DH')
  assert.equal(duplicateText({ id: 'b', tenantId: 't', source: 'plan', what: 'essentiel', status: 'declared', amountDh: 50, requestedAt: null }, mad), 'paiement de la formule Essentiel en attente, 50.00 DH')
  assert.equal(duplicateText({ id: 'c', tenantId: 't', source: 'plan_paid', what: 'site_flat', status: 'validated', amountDh: null, requestedAt: null }, mad), 'paiement de la formule Site forfait déjà validé(e)')
  assert.equal(duplicateText({ id: 'd', tenantId: 't', source: 'transfer', what: 'cart', status: 'requested', amountDh: 210, requestedAt: null }, mad), 'panier (un virement, plusieurs lignes) en attente, 210.00 DH')
})

test('transferLines: each line of a cart, wallets first then the plan, actions with their count', async () => {
  const { transferLines } = await import('../src/lib/admin-billing.ts')
  const mad = (n) => `${n.toFixed(2)} DH`
  assert.deepEqual(transferLines({
    lines: [{ id: '1', kind: 'actions', amount_dh: '50.00', units: 250, status: 'requested' }, { id: '2', kind: 'ai_confirmation', amount_dh: 60, units: null, status: 'requested' }],
    plan: 'essentiel', plan_months: 2, plan_amount_dh: '100.00',
  }, mad), ['Confirmation IA : 60.00 DH', 'Actions : 50.00 DH (250 actions)', 'Formule Essentiel : 2 mois, 100.00 DH'])
  assert.deepEqual(transferLines({ lines: [], plan: 'site_flat', plan_months: 1, plan_amount_dh: 189 }, mad), ['Formule Site forfait : 1 mois, 189.00 DH'])
})
