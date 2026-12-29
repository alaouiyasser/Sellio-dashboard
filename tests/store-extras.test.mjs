// Lot A of the public store (src/lib/store-extras.ts): announcement, social links, search, free-delivery
// progress, city policy, thank-you summary. Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  announcementHref, announcementOf, cityRuleOf, freeItemsLeft, freeShippingProgress, matchesSearch, parseSummary, searchKey,
  socialLinks, socialOf, socialUrlFromInput, summaryKey, SUMMARY_MAX_AGE_MS,
} from '../src/lib/store-extras.ts'

test('announcement: off unless enabled with a text; link https or a store path, prefixed with the base', () => {
  assert.deepEqual(announcementOf(undefined), { enabled: false, text: '', link: null })
  assert.equal(announcementOf({ enabled: true, text: ' ' }).enabled, false)
  const a = announcementOf({ enabled: true, text: 'Livraison  24h', link: '/products/veste' })
  assert.deepEqual(a, { enabled: true, text: 'Livraison 24h', link: '/products/veste' })
  assert.deepEqual(announcementHref(a, ''), { href: '/products/veste', external: false })
  assert.deepEqual(announcementHref(a, '/storefront/azn'), { href: '/storefront/azn/products/veste', external: false })
  assert.equal(announcementOf({ link: 'javascript:alert(1)' }).link, null)
  assert.equal(announcementOf({ link: '//evil.com' }).link, null)
  assert.equal(announcementHref(announcementOf({ enabled: true, text: 'x', link: 'https://a.ma/p' }), '').external, true)
})

test('social: only https links on the network’s own domain are shown; input → the URL the API saves', () => {
  assert.deepEqual(socialOf({ instagram: 'https://www.instagram.com/azn', tiktok: 'https://evil.com/@x', facebook: 'http://facebook.com/azn' }),
    { instagram: 'https://www.instagram.com/azn', tiktok: null, facebook: null })
  assert.deepEqual(socialLinks(socialOf({ facebook: 'https://fb.com/azn' })).map((x) => x.network), ['facebook'])
  assert.equal(socialUrlFromInput('instagram', '@azn.store'), 'https://www.instagram.com/azn.store')
  assert.equal(socialUrlFromInput('tiktok', 'azn'), 'https://www.tiktok.com/@azn')
  assert.equal(socialUrlFromInput('facebook', 'facebook.com/azn'), 'https://facebook.com/azn')
  assert.equal(socialUrlFromInput('instagram', 'https://instagram.com.evil.com/x'), null)
  assert.equal(socialUrlFromInput('tiktok', 'https://www.instagram.com/x'), null)
})

test('search: every word, start of a word, accents and Arabic letter forms ignored', () => {
  assert.equal(searchKey('Éléphant'), 'elephant')
  const fields = ['Veste bomber', 'VB-01', 'Vestes', 'Homme', 'Noir', 'KAKI', 'إطار']
  assert.ok(matchesSearch(fields, ''))
  assert.ok(matchesSearch(fields, 'veste'))
  assert.ok(matchesSearch(fields, 'BOMB noir'))
  assert.ok(matchesSearch(fields, 'kaki'))
  assert.ok(matchesSearch(fields, 'اطار'))                       // أ/إ/ا unified
  assert.ok(!matchesSearch(fields, 'omber'))                     // start of a word only
  assert.ok(!matchesSearch(fields, 'veste rouge'))
})

test('free delivery: nothing without threshold; amount left and percentage; reached at the threshold (centimes)', () => {
  assert.equal(freeShippingProgress(null, 100), null)
  assert.equal(freeShippingProgress(0, 100), null)
  assert.deepEqual(freeShippingProgress(300, 199), { state: 'left', left: 101, pct: 66 })
  assert.deepEqual(freeShippingProgress(0.3, 0.1 + 0.2), { state: 'reached' })
  assert.deepEqual(freeShippingProgress(300, 450), { state: 'reached' })
})

test('city rule: only with acceptOtherCities false and zones; junk → any city', () => {
  assert.equal(cityRuleOf(undefined), null)
  assert.equal(cityRuleOf({ zones: [{ key: 'casablanca', name: 'Casablanca' }], acceptOtherCities: true }), null)
  assert.equal(cityRuleOf({ zones: [], acceptOtherCities: false }), null)
  assert.deepEqual(cityRuleOf({ zones: [{ key: 'casablanca', name: 'Casablanca' }, { key: 5 }], acceptOtherCities: false }), { zones: [{ key: 'casablanca', name: 'Casablanca' }] })
})

test('thank-you summary: this store only, recent, well-formed; anything else → plain thank-you', () => {
  const now = 1_800_000_000_000
  const ok = { storeSlug: 'azn', at: now - 1000, lines: [{ name: 'Veste', variant: 'M / Noir', quantity: 1, total: 299, image: 'https://x/y.jpg' }], subtotal: 299, shippingFee: 30, total: 329, city: 'Casablanca' }
  assert.equal(summaryKey('azn'), 'sellio-order-summary:azn')
  assert.deepEqual(parseSummary(JSON.stringify(ok), 'azn', now)?.total, 329)
  // A pack keeps its mark (its articles are shown one per line); anything else is not one.
  assert.deepEqual(parseSummary(JSON.stringify({ ...ok, lines: [{ ...ok.lines[0], pack: true }, { ...ok.lines[0], pack: 'x' }] }), 'azn', now)?.lines.map((x) => x.pack), [true, undefined])
  assert.equal(parseSummary(JSON.stringify(ok), 'other', now), null)
  assert.equal(parseSummary(JSON.stringify({ ...ok, at: now - SUMMARY_MAX_AGE_MS - 1 }), 'azn', now), null)
  assert.equal(parseSummary('{not json', 'azn', now), null)
  assert.equal(parseSummary(null, 'azn', now), null)
  assert.equal(parseSummary(JSON.stringify({ ...ok, lines: [{ name: 'x', quantity: 'a', total: 1 }, { ...ok.lines[0], image: 'javascript:x' }] }), 'azn', now)?.lines.map((l) => l.image).join(), '')
})

test('free delivery from N products: how many units are left, only when the rule is on and delivery not already free', () => {
  assert.equal(freeItemsLeft({ freeMinItems: 3, items: 1, freeShipping: false }), 2)
  assert.equal(freeItemsLeft({ freeMinItems: 2, items: 1, freeShipping: false }), 1)
  assert.equal(freeItemsLeft({ freeMinItems: 2, items: 2, freeShipping: true }), null)
  assert.equal(freeItemsLeft({ freeMinItems: 3, items: 1, freeShipping: true }), null)     // already free (product, city…)
  assert.equal(freeItemsLeft({ freeMinItems: null, items: 1, freeShipping: false }), null)
  assert.equal(freeItemsLeft({ items: 1, freeShipping: false }), null)                       // older API
  assert.equal(freeItemsLeft(null), null)
})
