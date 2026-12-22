// Essentiel merchants (own YouCan / Shopify / WooCommerce) never see the Sellio store pages: menu, redirects,
// links. Everyone else keeps today's menu. Run: npm test (Node ≥ 22.18 strips the types of src/lib/store-mode.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import * as M from '../src/lib/store-mode.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const sub = (plan, over = {}) => ({ id: 's', plan, status: 'active', period_start: null, period_end: null, price_dh: 99, pending_plan: null, ...over })
const modular = (subscription, banner = {}) => ({
  model: 'modular', wallets: { site_commission: 0, ai_confirmation: 0, actions: 0, aiConfirmationsLeft: 0 }, state: subscription ? 'active' : 'none',
  subscription, signupHasSite: true, siteWelcomeLeft: 0,
  banner: { reasons: [], heldSiteOrders: 0, aiWaitingOrders: 0, pushBlockedOrders: 0, pendingPlanChange: null,
    subscription: { state: 'active', plan: subscription?.plan ?? null, periodEnd: null, graceEnd: null, daysLeft: null, paymentDeclared: false }, ...banner },
})

test('mode: Essentiel only for an open Essentiel plan with no Site plan requested', () => {
  assert.equal(M.storeModeOf(modular(sub('essentiel'))), 'essentiel')
  assert.equal(M.storeModeOf(modular(sub('essentiel', { status: 'pending_activation' }))), 'essentiel')
  assert.equal(M.storeModeOf(modular(sub('site_pct'))), 'sellio')
  assert.equal(M.storeModeOf(modular(sub('site_flat'))), 'sellio')
  // Essentiel → Site requested: he prepares his Sellio store, nothing is hidden.
  assert.equal(M.storeModeOf(modular(sub('essentiel', { pending_plan: 'site_pct' }))), 'sellio')
  assert.equal(M.storeModeOf(modular(sub('essentiel'), { pendingPlanChange: { plan: 'site_flat', from: null } })), 'sellio')
  // No plan yet, legacy billing (flag off, frozen wallets too): today's behaviour.
  assert.equal(M.storeModeOf(modular(null)), 'sellio')
  assert.equal(M.storeModeOf({ model: 'legacy' }), 'sellio')
  assert.equal(M.storeModeOf({ model: 'legacy', wallets: {} }), 'sellio')
  // Unknown (loading, API down): null, callers keep today's behaviour.
  assert.equal(M.storeModeOf(null), null)
  assert.equal(M.storeModeOf(undefined), null)
})

test('redirects: only Sellio-store pages, only for a known Essentiel mode', () => {
  for (const p of ['/store', '/store?ouvrir=produits', '/store/x', '/coupons', '/avis', '/stock']) assert.equal(M.storeRedirect(p, 'essentiel'), '/ma-boutique', p)
  for (const p of ['/storefront', '/stocks', '/orders', '/offers', '/ma-boutique', '/integrations']) assert.equal(M.storeRedirect(p, 'essentiel'), null, p)
  assert.equal(M.storeRedirect('/store', 'sellio'), null)
  assert.equal(M.storeRedirect('/store', null), null)
})

test('menu: Essentiel sees « Ma boutique » (connected store) and Offres, never the Sellio store pages; others unchanged', () => {
  const all = ['/dashboard', '/stock', '/ma-boutique', '/store', '/offers', '/coupons', '/avis', '/integrations']
  assert.deepEqual(all.filter((h) => M.visibleInNav(h, 'essentiel')), ['/dashboard', '/ma-boutique', '/offers', '/integrations'])
  assert.deepEqual(all.filter((h) => M.visibleInNav(h, 'sellio')), ['/dashboard', '/stock', '/store', '/offers', '/coupons', '/avis', '/integrations'])
  assert.deepEqual(all.filter((h) => M.visibleInNav(h, null)), all.filter((h) => M.visibleInNav(h, 'sellio')))
})

test('hint: a known mode wins; while loading only a saved « essentiel » hides the store pages', () => {
  assert.equal(M.effectiveMode('sellio', 'essentiel'), 'sellio')
  assert.equal(M.effectiveMode('essentiel', null), 'essentiel')
  assert.equal(M.effectiveMode(null, 'essentiel'), 'essentiel')
  assert.equal(M.effectiveMode(null, null), 'sellio')
  assert.equal(M.effectiveMode(null, 'junk'), 'sellio')
  assert.equal(M.storeHref('essentiel'), '/ma-boutique')
  assert.equal(M.storeHref('sellio'), '/store')
})

test('wiring: page exists, the gate redirects, the shell filters, the forecast links follow the mode, logout clears the hint', () => {
  assert.ok(existsSync(new URL('../src/app/(dashboard)/ma-boutique/page.tsx', import.meta.url)))
  const gate = read('../src/components/billing/BillingGate.tsx')
  assert.match(gate, /const redirect = known \? storeRedirect\(pathname, mode\) : null/)
  assert.match(gate, /router\.replace\(redirect\)/)
  // Logout and « Changer de compte » clear the hint with the other per-account keys (lib/account-switch.ts).
  assert.match(read('../src/lib/accounts.ts'), /ACCOUNT_LOCAL_KEYS = \['sellio_store_mode'/)
  assert.match(read('../src/lib/account-switch.ts'), /for \(const k of ACCOUNT_LOCAL_KEYS\) localStorage\.removeItem\(k\)/)
  const forecast = read('../src/app/(dashboard)/forecast/page.tsx')
  assert.ok(!forecast.includes('href="/store"'))
  assert.equal((forecast.match(/href=\{storeHref\(mode\)\}/g) ?? []).length, 2)
})
