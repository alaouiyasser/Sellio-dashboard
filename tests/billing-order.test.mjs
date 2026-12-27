// Facturation: the plan section comes before the balances (founder, 26 Dec 2026), and the banner does not repeat
// the plan line on that page.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const page = readFileSync(new URL('../src/app/(dashboard)/billing/page.tsx', import.meta.url), 'utf8')
const banner = readFileSync(new URL('../src/components/billing/BillingBanner.tsx', import.meta.url), 'utf8')

test('Facturation: « Votre formule » before the AI confirmations and actions balances', () => {
  const plan = page.indexOf("tx('Votre formule')")
  const wallets = page.indexOf('walletCards.filter((c) => c.show).map((c) => (')
  assert.ok(plan > 0 && wallets > 0 && plan < wallets)
})

test('Facturation: no banner line about choosing or activating the plan on that page only', () => {
  assert.match(banner, /usePathname\(\) === '\/billing'/)
  assert.match(banner, /SAID_ON_BILLING = new Set\(\['plan_required', 'plan_pending_activation'\]\)/)
})

// After the founder's activation (26 Dec 2026): Site 0,5 % starts on the click, a monthly plan is paid first.
import * as B from '../src/lib/billing.ts'
const prices = { plans: { essentiel: 149, site_flat: 189 }, siteCommissionRate: 0.005, graceDays: 3 }
const f = { dh: (n) => `${n} DH`, date: (d) => d, pct: (r) => `${r * 100} %` }
const ctx = (o = {}) => ({ state: 'none', plan: null, today: '2026-12-27', ...o })
const msgs = (c) => c.lines.map((l) => l.msg)

test('plan choice after activation: 0,5 % starts now; forfait and Essentiel « Choisir et payer », active once the transfer is checked', () => {
  const pct = B.planChange(ctx({ activated: true }), 'site_pct', prices, f)
  assert.equal(pct.cta, 'Choisir cette formule')
  assert.ok(msgs(pct).includes('La formule commence tout de suite : vous pouvez travailler avec Sellio et publier votre boutique.'))
  for (const p of ['site_flat', 'essentiel']) {
    const c = B.planChange(ctx({ activated: true }), p, prices, f)
    assert.equal(c.cta, 'Choisir et payer')
    assert.ok(msgs(c).includes('La formule s’active dès que l’équipe Sellio a vérifié votre virement.'))
  }
  // Replacing a waiting forfait by 0,5 %.
  const r = B.planChange(ctx({ activated: true, state: 'setup', plan: 'site_flat' }), 'site_pct', prices, f)
  assert.ok(msgs(r).includes('La formule commence tout de suite : vous pouvez travailler avec Sellio et publier votre boutique.'))
  // Before the activation: unchanged, the call comes first.
  assert.ok(msgs(B.planChange(ctx(), 'site_pct', prices, f)).includes('Rien n’est payé maintenant : l’équipe Sellio vous appelle pour activer la formule.'))
})

test('plan messages and banner after activation: active, pay the first month, payment being checked', () => {
  const d = { date: (x) => x }
  assert.equal(B.planActionText('activated', 'site_pct', null, d).msg, 'Formule {0} active : vous pouvez travailler avec Sellio.')
  assert.equal(B.planActionText('chosen', 'site_flat', null, d, true).msg, 'Formule {0} choisie : payez le premier mois pour l’activer.')
  assert.equal(B.planActionText('chosen', 'site_flat', null, d).msg, 'Formule {0} choisie : l’équipe Sellio vous appelle pour l’activer.')
  const banner = (paymentDeclared) => ({ reasons: ['plan_pending_activation'], heldSiteOrders: 0, aiWaitingOrders: 0, pushBlockedOrders: 0,
    subscription: { state: 'setup', plan: 'site_flat', periodEnd: null, graceEnd: null, daysLeft: null, paymentDeclared }, pendingPlanChange: null })
  assert.deepEqual(B.bannerLines(banner(false), true).map((l) => [l.text, l.href]), [['Payez le premier mois de votre formule pour l’activer', '/billing?pay=plan']])
  assert.deepEqual(B.bannerLines(banner(true), true).map((l) => l.text), ['Paiement de votre formule en vérification par l’équipe Sellio'])
  assert.deepEqual(B.bannerLines(banner(false)).map((l) => l.text), ['Formule choisie : en attente d’activation par l’équipe Sellio'])
})
