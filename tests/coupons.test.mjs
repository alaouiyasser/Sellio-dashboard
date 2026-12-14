// Codes promo: code shape, ?code= links, the dialog's checks (same as the API), share link, list order, what the
// store's form sends, the order summary, nav entry, API path, the order form wiring, and four languages in sync.
// Run: npm test  (node --test; Node ≥ 22.18 strips the types of src/lib/coupons.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as C from '../src/lib/coupons.ts'
import { parseSummary, summaryKey } from '../src/lib/store-extras.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('codes: upper case, no spaces, 3 to 30 letters, digits, - or _', () => {
  assert.equal(C.normalizeCode(' promo 10 '), 'PROMO10')
  assert.equal(C.normalizeCode('été-20'), null)
  assert.equal(C.normalizeCode('ab'), null)
  assert.equal(C.normalizeCode('A'.repeat(31)), null)
  assert.equal(C.normalizeCode('Ｐｒｏｍｏ'), 'PROMO')
  assert.equal(C.normalizeCode(null), null)
  assert.equal(C.typedCode('promo 10%!'), 'PROMO10')
  assert.equal(C.typedCode('x'.repeat(40)).length, 30)
})

test('?code= of a store link → the code; anything else → nothing', () => {
  assert.equal(C.codeFromSearch('?code=story10'), 'STORY10')
  assert.equal(C.codeFromSearch('?utm=x&code=INFLU-50'), 'INFLU-50')
  assert.equal(C.codeFromSearch('?code=<script>'), null)
  assert.equal(C.codeFromSearch(''), null)
  assert.equal(C.codeFromSearch(undefined), null)
  assert.equal(C.couponStorageKey('ma-boutique'), 'sellio-coupon:ma-boutique')
})

test('share link: the store address with the code', () => {
  assert.equal(C.shareLink('ma-boutique', 'STORY10'), 'https://ma-boutique.sellioagency.store/?code=STORY10')
})

test('suggested codes are readable and valid', () => {
  let i = 0
  const seq = [0, 0.5, 0.99, 0.2]
  const code = C.suggestCode('PROMO', () => seq[i++ % seq.length])
  assert.match(code, /^PROMO-[A-HJ-NP-Z2-9]{4}$/)
  for (let k = 0; k < 50; k++) assert.ok(C.normalizeCode(C.suggestCode()))
})

test('value text', () => {
  assert.equal(C.valueText({ kind: 'percent', value: 20 }), '-20 %')
  assert.equal(C.valueText({ kind: 'amount', value: 49.5 }), '-49.5 DH')
  assert.equal(C.valueText({ kind: 'free_shipping', value: null }), 'Livraison offerte')
})

const form = (over = {}) => ({ ...C.emptyForm('STORY10'), value: '10', ...over })

test('dialog checks: same rules and messages as the API', () => {
  const ok = C.bodyOf(form())
  assert.ok(ok.ok)
  assert.deepEqual(ok.body, {
    code: 'STORY10', kind: 'percent', value: 10, min_subtotal: null, max_uses: null, uses_per_customer: 1,
    starts_at: null, ends_at: null, product_ids: null, note: null, active: true,
  })
  const bad = (over, field) => { const r = C.bodyOf(form(over)); assert.equal(r.ok, false, JSON.stringify(over)); assert.equal(r.field, field) }
  bad({ code: 'x' }, 'code')
  bad({ value: '0' }, 'value')
  bad({ value: '91' }, 'value')
  bad({ value: '10.5' }, 'value')
  bad({ kind: 'amount', value: '' }, 'value')
  bad({ kind: 'amount', value: '150', minSubtotal: '100' }, 'value')
  bad({ minSubtotal: 'abc' }, 'min_subtotal')
  bad({ maxUses: '0' }, 'max_uses')
  bad({ maxUses: '2.5' }, 'max_uses')
  bad({ usesPerCustomer: '101' }, 'uses_per_customer')
  bad({ startsAt: '2026-12-20T10:00', endsAt: '2026-12-19T10:00' }, 'ends_at')
  // free delivery has no value; empty per-customer = no limit; products deduplicated; note cleaned
  const fs = C.bodyOf(form({ kind: 'free_shipping', value: '', minSubtotal: '300', usesPerCustomer: '', productIds: ['a', 'a'], note: '  story   Salma ' }))
  assert.ok(fs.ok)
  assert.equal(fs.body.value, null)
  assert.equal(fs.body.min_subtotal, 300)
  assert.equal(fs.body.uses_per_customer, null)
  assert.deepEqual(fs.body.product_ids, ['a'])
  assert.equal(fs.body.note, 'story Salma')
  const amount = C.bodyOf(form({ kind: 'amount', value: '50,5', minSubtotal: '200', maxUses: '100' }))
  assert.ok(amount.ok)
  assert.equal(amount.body.value, 50.5)
  assert.equal(amount.body.max_uses, 100)
  const dated = C.bodyOf(form({ startsAt: '2026-12-20T10:00', endsAt: '2026-12-31T23:59' }))
  assert.ok(dated.ok)
  assert.equal(dated.body.starts_at, new Date('2026-12-20T10:00').toISOString())
})

test('edit: a code becomes its form and back without change', () => {
  const c = {
    id: '1', code: 'INFLU50', kind: 'amount', value: 50, minSubtotal: 200, maxUses: 100, usesPerCustomer: 1,
    startsAt: '2026-12-20T09:00:00.000Z', endsAt: null, productIds: ['p1'], note: 'Salma', active: false, createdAt: null,
    state: 'paused', stats: { uses: 0, discount: 0, revenue: 0, delivered: 0, deliveredRevenue: 0, canceled: 0 },
  }
  const r = C.bodyOf(C.formOf(c))
  assert.ok(r.ok)
  assert.deepEqual(r.body, {
    code: 'INFLU50', kind: 'amount', value: 50, min_subtotal: 200, max_uses: 100, uses_per_customer: 1,
    starts_at: '2026-12-20T09:00:00.000Z', ends_at: null, product_ids: ['p1'], note: 'Salma', active: false,
  })
  assert.equal(C.isoToLocal(null), '')
  assert.equal(C.localToIso(''), null)
  assert.equal(C.localToIso('nope'), undefined)
})

test('list: usable codes first, then the newest; delivered rate', () => {
  const s = { uses: 0, discount: 0, revenue: 0, delivered: 0, deliveredRevenue: 0, canceled: 0 }
  const c = (id, state, createdAt) => ({ id, state, createdAt, stats: s })
  assert.deepEqual(C.sortCoupons([c('a', 'ended', '3'), c('b', 'active', '1'), c('c', 'active', '2'), c('d', 'paused', '9')]).map((x) => x.id), ['c', 'b', 'd', 'a'])
  assert.equal(C.deliveredRate({ ...s, uses: 4, delivered: 3 }), 75)
  assert.equal(C.deliveredRate(s), null)
})

test('the store form sends a code only when the latest quote did not refuse it', () => {
  assert.equal(C.couponToSend(null, undefined), null)
  assert.equal(C.couponToSend('STORY10', undefined), 'STORY10')
  assert.equal(C.couponToSend('STORY10', { ok: true, code: 'STORY10', kind: 'percent', discount: 30, freeShipping: false }), 'STORY10')
  assert.equal(C.couponToSend('STORY10', { ok: false, message: 'Code promo invalide' }), null)
})

test('thank-you summary keeps the code and its discount; a bad code is dropped', () => {
  const now = Date.now()
  const base = { storeSlug: 's', lines: [], subtotal: 300, shippingFee: 30, total: 300, city: 'Rabat', at: now }
  const ok = parseSummary(JSON.stringify({ ...base, couponCode: 'STORY10', discount: 30 }), 's', now)
  assert.equal(ok.couponCode, 'STORY10')
  assert.equal(ok.discount, 30)
  const bad = parseSummary(JSON.stringify({ ...base, couponCode: '<b>', discount: 30 }), 's', now)
  assert.equal(bad.couponCode, undefined)
  const none = parseSummary(JSON.stringify(base), 's', now)
  assert.equal(none.couponCode, undefined)
  assert.equal(summaryKey('s'), 'sellio-order-summary:s')
})

test('nav: Codes promo after the offers; the API module never sends a tenant id', () => {
  const shell = read('../src/components/layout/AppShell.tsx')
  assert.match(shell, /\{ href: '\/coupons', icon: TicketPercent, label: tx\('Codes promo'\) \}/)
  assert.ok(shell.indexOf("href: '/offers'") < shell.indexOf("href: '/coupons'"))
  const api = read('../src/lib/coupons-api.ts')
  assert.match(api, /\/api\/coupons/)
  assert.ok(!/tenant/i.test(api))
})

test('store: couponsEnabled reaches the forms; the quote and the order carry the code; a refused order code is shown', () => {
  const layout = read('../src/app/storefront/[slug]/layout.tsx')
  assert.match(layout, /couponsEnabled=\{data\.couponsEnabled === true\}/)
  const shell = read('../src/components/storefront/StoreShell.tsx')
  assert.match(shell, /<CouponProvider slug=\{store\.slug\} enabled=\{couponsEnabled\} preview=\{preview\}>/)
  const cart = read('../src/components/storefront/cart.tsx')
  assert.match(cart, /couponCode: coupon\.code/)
  assert.match(cart, /couponToSend\(coupon\.code, quote\?\.coupon\)/)
  assert.match(cart, /data\.field === 'coupon'/)
  assert.match(cart, /subtotal=\{quote\.subtotal - discount\}/)
  const provider = read('../src/components/storefront/coupon.tsx')
  assert.match(provider, /codeFromSearch\(window\.location\.search\)/)
  assert.match(provider, /sessionStorage/)
})

test('translations: every Codes promo text exists in en / ar / es, same placeholders', () => {
  const keys = new Set(['Codes promo'])
  for (const f of ['../src/app/(dashboard)/coupons/page.tsx', '../src/lib/coupons-api.ts']) {
    const src = read(f)
    for (const m of src.matchAll(/tx\((['"])((?:(?!\1).)*)\1/g)) keys.add(m[2])
    for (const m of src.matchAll(/title: '([^']+)'/g)) keys.add(m[1])
  }
  const orders = read('../src/app/(dashboard)/orders/[id]/page.tsx')
  for (const k of ['Code promo {0} : -{1} MAD (déjà déduit)', 'Code promo {0} : livraison offerte', 'Code promo {0}', 'utilisation rendue au code']) {
    assert.ok(orders.includes(k), k)
    keys.add(k)
  }
  for (const map of [C.STATE_LABEL, C.KIND_LABEL]) for (const v of Object.values(map)) keys.add(v)
  const lib = read('../src/lib/coupons.ts')
  for (const m of lib.matchAll(/message: '([^']+)'/g)) keys.add(m[1])
  for (const k of ['Ce code existe déjà dans votre boutique', 'Ce code a déjà servi : créez un nouveau code au lieu de le renommer',
    'Produit introuvable dans votre boutique', 'Les codes promo seront disponibles dans quelques minutes', 'Code promo introuvable', 'Créez d’abord votre boutique']) keys.add(k)
  assert.ok(keys.size > 90, String(keys.size))
  for (const lang of ['en', 'ar', 'es']) {
    const dict = JSON.parse(read(`../messages/ui/${lang}.json`))
    for (const k of keys) {
      assert.ok(typeof dict[k] === 'string' && dict[k].trim() !== '', `${lang}: ${k}`)
      const ph = (s) => [...s.matchAll(/\{\d+\}/g)].map((x) => x[0]).sort().join()
      assert.equal(ph(dict[k]), ph(k), `${lang} placeholders: ${k}`)
    }
  }
})
