// TikTok pixels on the public store: when they load, the events each pixel gets (same event id as the Events API),
// and that nothing at all happens when no TikTok pixel is ON.
// Run: npm test  (node --test; Node ≥ 22.18 strips the types of src/lib/tiktok-pixel.ts, no dependency).
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import {
  currentTtclid, installTtq, tiktokActive, tiktokAttribution, tiktokIds, tiktokProps, tiktokToLoad, ttPage, ttTrack, ttTrackPurchase,
} from '../src/lib/tiktok-pixel.ts'

let scripts
function fakeBrowser({ cookie = '', search = '', href = 'https://sara.sellioagency.store/' } = {}) {
  scripts = []
  globalThis.window = globalThis
  delete globalThis.ttq; delete globalThis.TiktokAnalyticsObject; delete globalThis.__sellioTiktokIds
  globalThis.document = { cookie, head: { appendChild: (s) => scripts.push(s.src) }, createElement: () => ({}) }
  globalThis.location = { search, href }
}
beforeEach(() => fakeBrowser())

const A = 'C4ABCDEF1234567890AB'
const B = 'CXYZ98765432100000ZZ'
const ID = 'purchase_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const calls = () => [...globalThis.ttq].map((c) => [...c])

test('tiktokToLoad: only codes the API sent (pixels ON), letters and digits, deduplicated, 10 at most; never in preview or off the store host', () => {
  const on = { preview: false, onStoreHost: true }
  assert.deepEqual(tiktokToLoad({ ...on, tiktokPixelIds: [A, B, A, 'c4lower123456', "x');alert(1)//", 7] }), [A, B])
  assert.deepEqual(tiktokToLoad({ ...on }), [])
  assert.deepEqual(tiktokToLoad({ ...on, tiktokPixelIds: 'C4ABCDEF1234567890AB' }), [])
  assert.equal(tiktokToLoad({ ...on, tiktokPixelIds: Array.from({ length: 12 }, (_, i) => `CODE${String(i).padStart(10, '0')}`) }).length, 10)
  assert.deepEqual(tiktokToLoad({ tiktokPixelIds: [A], preview: true, onStoreHost: true }), [])
  assert.deepEqual(tiktokToLoad({ tiktokPixelIds: [A], preview: false, onStoreHost: false }), [])
})

test('no TikTok pixel: no ttq, no script, every event is a no-op and the order body gets no TikTok field', () => {
  fakeBrowser({ cookie: '_ttp=abcdefgh123', search: '?ttclid=E.C.P.abcdefgh' })
  assert.equal(tiktokActive(), false)
  ttPage(); ttTrack('ViewContent', {}); assert.equal(ttTrackPurchase({ metaEventId: ID }, {}), false)
  assert.equal(globalThis.ttq, undefined)
  assert.deepEqual(scripts, [])
  assert.deepEqual(tiktokAttribution(), {})
  assert.equal(globalThis.document.cookie, '_ttp=abcdefgh123')                                   // no ttclid cookie written
})

test('several TikTok pixels: one script per pixel (ttq.load), then each event once with the same event_id', () => {
  assert.equal(installTtq([A, B, A, 'bad']), true)
  assert.equal(installTtq([A]), false)                                                           // idempotent
  assert.deepEqual(scripts, [
    `https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=${A}&lib=ttq`,
    `https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=${B}&lib=ttq`,
  ])
  assert.deepEqual(Object.keys(globalThis.ttq._i), [A, B])
  assert.equal(globalThis.TiktokAnalyticsObject, 'ttq')
  assert.equal(tiktokActive(), true)
  ttPage()
  ttTrack('AddToCart', tiktokProps({ content_ids: ['P1'], value: 199.999, num_items: 2, content_name: 'Riggs' }))
  assert.equal(ttTrackPurchase({ ok: true, total: 448.5, metaEventId: ID }, tiktokProps({ content_ids: ['P1', 'P2', 'P1'], value: 400, num_items: 3 })), true)
  assert.deepEqual(calls(), [
    ['page'],
    ['track', 'AddToCart', { contents: [{ content_id: 'P1', quantity: 2, content_name: 'Riggs' }], content_type: 'product', value: 200, currency: 'MAD' }],
    ['track', 'Purchase', { contents: [{ content_id: 'P1' }, { content_id: 'P2' }], content_type: 'product', value: 448.5, currency: 'MAD' }, { event_id: ID }],
  ])
})

test('Purchase only with the API\'s event id (blocked order, duplicate without id, bad id → nothing)', () => {
  installTtq([A])
  assert.equal(ttTrackPurchase({ ok: true, total: 448 }, {}), false)
  assert.equal(ttTrackPurchase({ ok: true, duplicate: true }, {}), false)
  assert.equal(ttTrackPurchase({ ok: true, metaEventId: 'not-an-id' }, {}), false)
  assert.deepEqual(calls(), [])
})

test('ttclid / ttp: ?ttclid= wins and is kept 30 days in its own cookie; sent in the order body (with the page) only with a TikTok pixel', () => {
  assert.equal(currentTtclid('OLDCLICK123', '?ttclid=NEWCLICK456'), 'NEWCLICK456')
  assert.equal(currentTtclid('OLDCLICK123', ''), 'OLDCLICK123')
  assert.equal(currentTtclid('OLDCLICK123', '?ttclid=bad%20value'), 'OLDCLICK123')
  assert.equal(currentTtclid('short', ''), null)
  assert.deepEqual(tiktokIds('_ttp=2abcDEF_123.x; a=1', ''), { ttclid: null, ttp: '2abcDEF_123.x' })
  assert.deepEqual(tiktokIds('_ttp=<bad>', ''), { ttclid: null, ttp: null })

  fakeBrowser({ cookie: '_ttp=2abcDEF_123', search: '?ttclid=E.C.P.CLICK123', href: 'https://sara.sellioagency.store/products/riggs?ttclid=E.C.P.CLICK123' })
  installTtq([A])
  assert.equal(globalThis.document.cookie, '_sellio_ttclid=E.C.P.CLICK123; path=/; max-age=2592000; SameSite=Lax; Secure')
  globalThis.document.cookie = '_ttp=2abcDEF_123; _sellio_ttclid=E.C.P.CLICK123'                 // what the browser then holds
  globalThis.location.search = ''                                                                // a later page, no click id
  assert.deepEqual(tiktokAttribution(), { ttclid: 'E.C.P.CLICK123', ttp: '2abcDEF_123', eventSourceUrl: 'https://sara.sellioagency.store/products/riggs?ttclid=E.C.P.CLICK123' })
})

test('the product page and the checkout fire TikTok events next to Meta\'s, and the order body carries tiktokAttribution()', async () => {
  const { readFileSync } = await import('node:fs')
  const view = readFileSync(new URL('../src/components/storefront/ProductView.tsx', import.meta.url), 'utf8')
  assert.match(view, /ttTrack\('ViewContent', tiktokProps\(params\)\)/)
  assert.match(view, /ttTrack\('AddToCart', tiktokProps\(params\)\)/)
  const cart = readFileSync(new URL('../src/components/storefront/cart.tsx', import.meta.url), 'utf8')
  assert.match(cart, /ttTrack\('InitiateCheckout', tiktokProps\(params\)\)/)
  assert.match(cart, /\.\.\.tiktokAttribution\(\), \.\.\.orderAttribution\(\)/)
  assert.match(cart, /ttTrackPurchase\(data, /)
})
