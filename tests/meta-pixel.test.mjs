// Meta pixel on the public store: when it loads, and that it does nothing at all when it is off.
// Run: npm test  (node --test; Node ≥ 22.18 strips the types of src/lib/meta-pixel.ts, no dependency).
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  attributionIds, currentFbc, fbcFromFbclid, installFbq, orderAttribution, pixelActive, pixelToLoad, productEvent, readCookie, track, trackPurchase,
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
  // never on the review page (/avis/<token>): its URL holds a private token (Lot C)
  assert.match(shell, /const pixel = !reviewPage && pixelToLoad\(\{ metaPixelId, preview, onStoreHost: base === '' \}\)/)
  assert.match(shell, /const reviewPage = \/\\\/avis\\\/\/\.test\(usePathname\(\) \?\? ''\)/)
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

test('fbp / fbc: ?fbclid= in the URL wins over an older _fbc; no fbclid → the _fbc cookie; sent in the order body only when the pixel is on', () => {
  assert.equal(fbcFromFbclid('IwAR0abc-_', 1733500000000), 'fb.1.1733500000000.IwAR0abc-_')
  assert.equal(fbcFromFbclid('bad value'), null)
  assert.equal(readCookie('a=1; _fbp=fb.1.1.2; b=3', '_fbp'), 'fb.1.1.2')
  assert.deepEqual(attributionIds('_fbp=fb.1.1.2; _fbc=fb.1.5.CLICK', '?fbclid=OTHER', 9), { fbp: 'fb.1.1.2', fbc: 'fb.1.9.OTHER' })   // new click wins
  assert.deepEqual(attributionIds('_fbp=fb.1.1.2; _fbc=fb.1.5.CLICK', '', 9), { fbp: 'fb.1.1.2', fbc: 'fb.1.5.CLICK' })               // no click: cookie
  assert.deepEqual(attributionIds('_fbc=fb.1.5.CLICK', '?fbclid=CLICK', 9).fbc, 'fb.1.5.CLICK')                                      // same click: first time kept
  assert.equal(currentFbc('fb.1.5.CLICK', '?fbclid=bad%20value', 9), 'fb.1.5.CLICK')                                                // unusable fbclid: cookie
  assert.equal(currentFbc(null, '?utm_source=x', 9), null)
  assert.deepEqual(attributionIds('_fbp=fb.1.1.2', '?fbclid=IwAR0abc', 1733500000000), { fbp: 'fb.1.1.2', fbc: 'fb.1.1733500000000.IwAR0abc' })
  assert.deepEqual(attributionIds('', '', 1), { fbp: null, fbc: null })

  fakeBrowser({ cookie: '_fbp=fb.1.1733499999000.42', search: '?fbclid=IwAR0abc', href: 'https://sara.sellioagency.store/products/riggs?fbclid=IwAR0abc' })
  installFbq('1234567890123456')
  assert.match(globalThis.document.cookie, /^_fbc=fb\.1\.\d{13}\.IwAR0abc; path=\/; max-age=7776000; SameSite=Lax; Secure$/)   // kept for later pages
  globalThis.document.cookie = '_fbp=fb.1.1733499999000.42; _fbc=fb.1.1733500000000.IwAR0abc'
  assert.deepEqual(orderAttribution(), { fbp: 'fb.1.1733499999000.42', fbc: 'fb.1.1733500000000.IwAR0abc', eventSourceUrl: 'https://sara.sellioagency.store/products/riggs?fbclid=IwAR0abc' })
})

test('landing with ?fbclid= over an older _fbc (another ad / another store): the cookie is overwritten and the order sends the new click', () => {
  fakeBrowser({ cookie: '_fbp=fb.1.1733499999000.42; _fbc=fb.1.1700000000000.OLDCLICK', search: '?fbclid=NEWCLICK', href: 'https://sara.sellioagency.store/?fbclid=NEWCLICK' })
  installFbq('1234567890123456')
  assert.match(globalThis.document.cookie, /^_fbc=fb\.1\.\d{13}\.NEWCLICK; path=\/; max-age=7776000; SameSite=Lax; Secure$/)
  const written = decodeURIComponent(globalThis.document.cookie.split(';')[0].slice('_fbc='.length))
  globalThis.document.cookie = `_fbp=fb.1.1733499999000.42; _fbc=${written}`
  assert.equal(orderAttribution().fbc, written)                                                         // same click: its first timestamp kept
  // orderAttribution alone (pixel cookie still old, e.g. written after install by another tab): the URL's click wins.
  globalThis.document.cookie = '_fbp=fb.1.1733499999000.42; _fbc=fb.1.1700000000000.OLDCLICK'
  assert.match(orderAttribution().fbc, /^fb\.1\.\d{13}\.NEWCLICK$/)
})

test('no fbclid in the URL: an existing _fbc is left untouched and used for the order', () => {
  fakeBrowser({ cookie: '_fbp=fb.1.1733499999000.42; _fbc=fb.1.1700000000000.OLDCLICK', search: '' })
  installFbq('1234567890123456')
  assert.equal(globalThis.document.cookie, '_fbp=fb.1.1733499999000.42; _fbc=fb.1.1700000000000.OLDCLICK')   // nothing written
  assert.equal(orderAttribution().fbc, 'fb.1.1700000000000.OLDCLICK')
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

test('Meta pixel card: every French string it shows exists in the EN / AR / ES dictionaries (four languages in sync)', () => {
  const card = readFileSync(new URL('../src/components/integrations/MetaPixelCard.tsx', import.meta.url), 'utf8')
  const keys = [...card.matchAll(/tx\("((?:[^"\\]|\\.)*)"/g)].map((m) => m[1])
  assert.ok(keys.length > 20)
  for (const lang of ['en', 'ar', 'es']) {
    const dict = JSON.parse(readFileSync(new URL(`../messages/ui/${lang}.json`, import.meta.url), 'utf8'))
    for (const k of keys) assert.ok(typeof dict[k] === 'string' && dict[k].trim() !== '', `${lang}: ${k}`)
  }
})
