// Meta pixel on the public store: when it loads, and that it does nothing at all when it is off.
// Run: npm test  (node --test; Node ≥ 22.18 strips the types of src/lib/meta-pixel.ts, no dependency).
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  attributionIds, currentFbc, fbcFromFbclid, installFbq, orderAttribution, pixelActive, pixelToLoad, pixelsToLoad, productEvent, readCookie, track,
} from '../src/lib/meta-pixel.ts'

// ─── Minimal browser ─────────────────────────────────────────────────────────────────────────
let scripts
function fakeBrowser({ cookie = '', search = '', href = 'https://sara.sellioagency.store/' } = {}) {
  scripts = []
  globalThis.window = globalThis
  delete globalThis.fbq; delete globalThis._fbq; delete globalThis.__sellioPixelId; delete globalThis.__sellioPixelIds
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

test('pixelsToLoad: every pixel that is ON (several ad accounts), deduplicated, digits only, 10 at most; an older API\'s single id still works', () => {
  const on = { preview: false, onStoreHost: true }
  assert.deepEqual(pixelsToLoad({ ...on, metaPixelIds: ['1111111111', '2222222222', '1111111111', 'x<script>', 42] }), ['1111111111', '2222222222'])
  assert.deepEqual(pixelsToLoad({ ...on, metaPixelId: '1111111111' }), ['1111111111'])                  // older API: one id
  assert.deepEqual(pixelsToLoad({ ...on, metaPixelIds: ['2222222222'], metaPixelId: '1111111111' }), ['2222222222'])
  assert.deepEqual(pixelsToLoad({ ...on, metaPixelIds: [] }), [])
  assert.deepEqual(pixelsToLoad({ ...on, metaPixelIds: Array.from({ length: 12 }, (_, i) => String(1000000000 + i)) }).length, 10)
  assert.deepEqual(pixelsToLoad({ metaPixelIds: ['1111111111'], preview: true, onStoreHost: true }), [])
  assert.deepEqual(pixelsToLoad({ metaPixelIds: ['1111111111'], preview: false, onStoreHost: false }), [])
})

test('several Meta pixels: one script, one init per pixel, then each event once (fbq sends it to every inited pixel)', () => {
  assert.equal(installFbq(['1111111111', '2222222222', '1111111111', 'bad']), true)
  assert.equal(installFbq(['3333333333']), false)                                                       // already installed
  assert.deepEqual(scripts, ['https://connect.facebook.net/en_US/fbevents.js'])
  track('PageView')
  track('AddToCart', productEvent(['P1'], 100, 1))
  assert.deepEqual(globalThis.fbq.queue, [
    ['init', '1111111111'], ['init', '2222222222'],
    ['track', 'PageView', {}],
    ['track', 'AddToCart', { content_ids: ['P1'], content_type: 'product', value: 100, currency: 'MAD', num_items: 1 }],
  ])
})

test('pixel OFF: no fbq, no script, every event is a no-op and the order body gets no Meta field', () => {
  fakeBrowser({ cookie: '_fbp=fb.1.1733499999000.42', search: '?fbclid=IwAR0abc' })
  assert.equal(pixelActive(), false)
  for (const e of ['PageView', 'ViewContent', 'AddToCart', 'InitiateCheckout']) track(e, { value: 1 })
  assert.equal(globalThis.fbq, undefined)
  assert.deepEqual(scripts, [])
  assert.deepEqual(orderAttribution(), {})
  assert.equal(globalThis.document.cookie, '_fbp=fb.1.1733499999000.42')                              // no _fbc written either
})

test('StoreShell renders the pixels only through pixelsToLoad / tiktokToLoad (no id → no component, no script)', () => {
  const shell = readFileSync(new URL('../src/components/storefront/StoreShell.tsx', import.meta.url), 'utf8')
  // never on the review page (/avis/<token>): its URL holds a private token (Lot C)
  assert.match(shell, /const metaIds = reviewPage \? \[\] : pixelsToLoad\(\{ metaPixelIds, metaPixelId, preview, onStoreHost: base === '' \}\)/)
  assert.match(shell, /const tiktokIds = reviewPage \? \[\] : tiktokToLoad\(\{ tiktokPixelIds, preview, onStoreHost: base === '' \}\)/)
  assert.match(shell, /const reviewPage = \/\\\/avis\\\/\/\.test\(usePathname\(\) \?\? ''\)/)
  assert.match(shell, /\{metaIds\.length > 0 && <MetaPixel pixelIds=\{metaIds\} \/>\}/)
  assert.match(shell, /\{tiktokIds\.length > 0 && <TikTokPixel codes=\{tiktokIds\} \/>\}/)
  assert.equal((shell.match(/<MetaPixel\b/g) ?? []).length, 1)
  assert.equal((shell.match(/<TikTokPixel\b/g) ?? []).length, 1)
  const layout = readFileSync(new URL('../src/app/storefront/[slug]/layout.tsx', import.meta.url), 'utf8')
  assert.match(layout, /metaPixelIds=\{data\.metaPixelIds\} tiktokPixelIds=\{data\.tiktokPixelIds\}/)
})

test('pixel ON: Meta\'s script once, init then queued events (content ids by product, deduplicated)', () => {
  assert.equal(installFbq('1234567890123456'), true)
  assert.equal(installFbq('1234567890123456'), false)                                                // idempotent: one PageView
  assert.deepEqual(scripts, ['https://connect.facebook.net/en_US/fbevents.js'])
  track('PageView')
  track('InitiateCheckout', productEvent(['P1', 'P1', '', 'P2'], 448.5, 3))
  assert.deepEqual(globalThis.fbq.queue, [
    ['init', '1234567890123456'],
    ['track', 'PageView', {}],
    ['track', 'InitiateCheckout', { content_ids: ['P1', 'P2'], content_type: 'product', value: 448.5, currency: 'MAD', num_items: 3 }],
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

test('Purchase is NEVER fired by a store page (it means a confirmed order: the API sends it at the WhatsApp confirmation)', () => {
  const files = ['lib/meta-pixel.ts', 'lib/tiktok-pixel.ts', 'components/storefront/cart.tsx', 'components/storefront/ProductView.tsx',
    'components/storefront/MetaPixel.tsx', 'components/storefront/TikTokPixel.tsx', 'app/storefront/[slug]/merci/page.tsx']
  for (const f of files) {
    const src = readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')
    assert.doesNotMatch(src, /track\(\s*['"]Purchase|fbq\([^)]*['"]Purchase|['"]CompletePayment|trackPurchase|metaEventId/, f)
  }
})

test('Pixel cards (Meta and TikTok): every French string they show exists in the EN / AR / ES dictionaries (four languages in sync)', () => {
  const card = readFileSync(new URL('../src/components/integrations/PixelListCard.tsx', import.meta.url), 'utf8')
  const keys = [...card.matchAll(/tx\(("|')((?:(?!\1)[^\\]|\\.)*)\1/g)].map((m) => m[2].replace(/\\(.)/g, '$1'))
  assert.ok(keys.length > 60)
  // The API's own error messages that the cards show (tx() on the message) are translated too.
  keys.push('10 pixels au maximum', 'Ce pixel est déjà ajouté', 'Pixel introuvable', 'Ajoutez le token d’accès de l’API Events',
    'Ajoutez un code d’événement test (TikTok Events Manager → Tester les événements)', 'Code du pixel TikTok invalide (lettres et chiffres uniquement)')
  const mgr = readFileSync(new URL('../src/components/integrations/IntegrationsManager.tsx', import.meta.url), 'utf8')
  assert.match(mgr, /<PixelListCard tenantId=\{tid\} platform="meta" \/>/)
  assert.match(mgr, /<PixelListCard tenantId=\{tid\} platform="tiktok" \/>/)
  for (const lang of ['en', 'ar', 'es']) {
    const dict = JSON.parse(readFileSync(new URL(`../messages/ui/${lang}.json`, import.meta.url), 'utf8'))
    for (const k of keys) assert.ok(typeof dict[k] === 'string' && dict[k].trim() !== '', `${lang}: ${k}`)
  }
})
