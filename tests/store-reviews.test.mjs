// Store reviews on the dashboard side (src/lib/store-reviews.ts): JSON-LD aggregateRating rule, rating reading,
// spam rule of the review page, « Publier » availability. Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canPublish, fmtRating, jsonLdText, looksLikeSpam, productJsonLd, ratingOf } from '../src/lib/store-reviews.ts'

const product = (rating) => ({ name: 'Oud', description: 'Parfum', images: ['https://x/a.jpg'], price: 199, reference: null, variants: [{ price: 199, inStock: true }], rating })

test('JSON-LD: a published merchant review → no aggregateRating (API sends structured: null)', () => {
  const ld = productJsonLd(product({ avg: 4.7, count: 3, structured: null }), 'https://azn.sellioagency.store/products/oud')
  assert.equal(ld.aggregateRating, undefined)
  assert.equal(ld.offers.price, 199)
})

test('JSON-LD: only verified customer reviews → aggregateRating equals the visible average and count', () => {
  const rating = { avg: 4.3, count: 3, structured: { avg: 4.3, count: 3 } }
  const ld = productJsonLd(product(rating), 'https://azn.sellioagency.store/products/oud')
  assert.deepEqual(ld.aggregateRating, { '@type': 'AggregateRating', ratingValue: 4.3, reviewCount: 3, bestRating: 5, worstRating: 1 })
  assert.equal(ld.aggregateRating.ratingValue, ratingOf(rating).avg)
  assert.equal(ld.aggregateRating.reviewCount, ratingOf(rating).count)
  assert.equal(productJsonLd(product(null), 'u').aggregateRating, undefined)
  assert.equal(productJsonLd(product({ avg: 9, count: 3, structured: { avg: 9, count: 3 } }), 'u').aggregateRating, undefined)
})

test('JSON-LD text can never close its <script> tag', () => {
  const t = jsonLdText({ name: '</script><script>alert(1)</script>' })
  assert.doesNotMatch(t, /<\/script/i)
  assert.equal(JSON.parse(t).name, '</script><script>alert(1)</script>')
})

test('rating display and spam rule (same as the API)', () => {
  assert.equal(fmtRating(4.5), '4,5')
  assert.equal(fmtRating(5), '5')
  assert.equal(ratingOf({ avg: 0, count: 0 }), null)
  for (const s of ['voir www.x.com', 'https://a.io', 'wa.me/2126', '06 12 34 56 78']) assert.ok(looksLikeSpam(s), s)
  assert.ok(!looksLikeSpam('Très bon produit, livré en 2 jours, taille 42'))
})

test('« Publier »: customer review only when its order is delivered (or already approved); merchant ones always', () => {
  assert.equal(canPublish({ source: 'customer', verified: false, order_status: 'in_delivery' }), false)
  assert.equal(canPublish({ source: 'customer', verified: false, order_status: 'delivered' }), true)
  assert.equal(canPublish({ source: 'customer', verified: true, order_status: 'returned' }), true)
  assert.equal(canPublish({ source: 'merchant', verified: false, order_status: null }), true)
})
