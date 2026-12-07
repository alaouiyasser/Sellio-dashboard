// Meta pixel on the public store: when it loads, and that it does nothing at all when it is off.
// Run: npm test  (node --test; Node ≥ 22.18 strips the types of src/lib/meta-pixel.ts, no dependency).
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  attributionIds, fbcFromFbclid, installFbq, orderAttribution, pixelActive, pixelToLoad, productEvent, readCookie, track, trackPurchase,
} from '../src/lib/meta-pixel.ts'

// ─── Minimal browser ─────────────────────────────────────────────────────────────────────────
let scripts
function fakeBrowser({ cookie = '', search = '', href = 'https://sara.sellioagency.store/' } = {}) {
  scripts = []
  globalThis.window = globalThis
  delete globalThis.fbq; delete globalThis._fbq; delete globalThis.__sellioPixelId
  globalThis.document = {
    cookie,
    head: { appendChild: (s) => scripts.push(s.src) },
    createElement: () => ({}),
  }
  globalThis.location = { search, href }
}
beforeEach(() => fakeBrowser())

test('pixelToLoad: an id only when the merchant\'s pixel is ON, on the store\'s own address, outside the preview', () => {
  assert.equal(pixelToLoad({ metaPixelId: '1234567890123456', preview: false, onStoreHost: true }), '1234567890123456')
  assert.equal(pixelToLoad({ metaPixelId: undefined, preview: false, onStoreHost: true }), null)     // pixel off / none: the API sends no id
  assert.equal(pixelToLoad({ metaPixelId: null, preview: false, onStoreHost: true }), null)
  assert.equal(pixelToLoad({ metaPixelId: '1234567890123456', preview: true, onStoreHost: true }), null)   // merchant's preview
  assert.equal(pixelToLoad({ metaPixelId: '1234567890123456', preview: false, onStoreHost: false }), null) // dashboard host
  assert.equal(pixelToLoad({ metaPixelId: "1');alert(1);//", preview: false, onStoreHost: true }), null)  // digits only
})

test('pixel OFF: no fbq, no script, every event is a no-op and the order body gets no Meta field', () => {
  fakeBrowser({ cookie: '_fbp=fb.1.1733499999000.42', search: '?fbclid=IwAR0abc' })
  assert.equal(pixelActive(), false)
  for (const e of ['PageView', 'ViewContent', 'AddToCart', 'InitiateCheckout', 'Purchase']) track(e, { value: 1 }, 'purchase_x')
  assert.equal(globalThis.fbq, undefined)
  assert.deepEqual(scripts, [])
  assert.deepEqual(orderAttribution(), {})
  assert.equal(globalThis.document.cookie, '_fbp=fb.1.1733499999000.42')                              // no _fbc written either
})

test('StoreShell renders the pixel only through pixelToLoad (no id → no component, no script)', () => {
  const shell = readFileSync(new URL('../src/components/storefront/StoreShell.tsx', import.meta.url), 'utf8')
  assert.match(shell, /const pixel = pixelToLoad\(\{ metaPixelId, preview, onStoreHost: base === '' \}\)/)
  assert.match(shell, /\{pixel && <MetaPixel pixelId=\{pixel\} \/>\}/)
  assert.equal((shell.match(/<MetaPixel\b/g) ?? []).length, 1)
})

test('pixel ON: Meta\'s script once, init then queued events; Purchase carries the API\'s eventID', () => {
  assert.equal(installFbq('1234567890123456'), true)
  assert.equal(installFbq('1234567890123456'), false)                                                // idempotent: one PageView
  assert.deepEqual(scripts, ['https://connect.facebook.net/en_US/fbevents.js'])
  track('PageView')
  track('Purchase', productEvent(['P1', 'P1', '', 'P2'], 448.5, 3), 'purchase_abc')
  assert.deepEqual(globalThis.fbq.queue, [
    ['init', '1234567890123456'],
    ['track', 'PageView', {}],
    ['track', 'Purchase', { content_ids: ['P1', 'P2'], content_type: 'product', value: 448.5, currency: 'MAD', num_items: 3 }, { eventID: 'purchase_abc' }],
  ])
})

test('fbp / fbc: cookies first; no _fbc but ?fbclid= → fb.1.<ms>.<fbclid>; sent in the order body only when the pixel is on', () => {
  assert.equal(fbcFromFbclid('IwAR0abc-_', 1733500000000), 'fb.1.1733500000000.IwAR0abc-_')
  assert.equal(fbcFromFbclid('bad value'), null)
  assert.equal(readCookie('a=1; _fbp=fb.1.1.2; b=3', '_fbp'), 'fb.1.1.2')
  assert.deepEqual(attributionIds('_fbp=fb.1.1.2; _fbc=fb.1.5.CLICK', '?fbclid=OTHER', 9), { fbp: 'fb.1.1.2', fbc: 'fb.1.5.CLICK' })
  assert.deepEqual(attributionIds('_fbp=fb.1.1.2', '?fbclid=IwAR0abc', 1733500000000), { fbp: 'fb.1.1.2', fbc: 'fb.1.1733500000000.IwAR0abc' })
  assert.deepEqual(attributionIds('', '', 1), { fbp: null, fbc: null })

  fakeBrowser({ cookie: '_fbp=fb.1.1733499999000.42', search: '?fbclid=IwAR0abc', href: 'https://sara.sellioagency.store/products/riggs?fbclid=IwAR0abc' })
  installFbq('1234567890123456')
  assert.match(globalThis.document.cookie, /^_fbc=fb\.1\.\d{13}\.IwAR0abc; path=\/; max-age=7776000; SameSite=Lax; Secure$/)   // kept for later pages
  globalThis.document.cookie = '_fbp=fb.1.1733499999000.42; _fbc=fb.1.1733500000000.IwAR0abc'
  assert.deepEqual(orderAttribution(), { fbp: 'fb.1.1733499999000.42', fbc: 'fb.1.1733500000000.IwAR0abc', eventSourceUrl: 'https://sara.sellioagency.store/products/riggs?fbclid=IwAR0abc' })
})

test('Purchase after the order: only with the API\'s metaEventId; an answer without one (blocked order, pixel off) fires nothing', () => {
  installFbq('1234567890123456')
  const before = globalThis.fbq.queue.length
  assert.equal(trackPurchase({ ok: true, total: 448 }, ['P1'], 448, 1), false)                         // blocked order: no id
  assert.equal(trackPurchase({ ok: true, duplicate: true }, ['P1'], 448, 1), false)                   // duplicate without id
  assert.equal(trackPurchase({ ok: true, total: 448, metaEventId: 'not-an-id' }, ['P1'], 448, 1), false)
  assert.equal(globalThis.fbq.queue.length, before)
  const id = 'purchase_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  assert.equal(trackPurchase({ ok: true, duplicate: true, metaEventId: id }, ['P1'], 448, 1), true)   // duplicate WITH id fires
  assert.deepEqual(globalThis.fbq.queue.at(-1), ['track', 'Purchase', { content_ids: ['P1'], content_type: 'product', value: 448, currency: 'MAD', num_items: 1 }, { eventID: id }])
})
