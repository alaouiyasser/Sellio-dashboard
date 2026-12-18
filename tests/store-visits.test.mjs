// Anonymous store visits, page side: where the beacon runs, what it sends, the owner flag, the privacy line,
// and the translations of the Ma boutique card. Run: npm test (node --test strips the types of src/lib/*.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  OWNER_FLAG_KEY, VISIT_PRIVACY_TEXT, fromAd, ownerDevice, ownerUrl, sendVisit, shouldCountVisits, visitOf, visitPrivacyText,
} from '../src/lib/store-visits.ts'

test('shouldCountVisits: the store host only, never the preview nor app.sellioagency.com/storefront', () => {
  assert.equal(shouldCountVisits({ preview: false, onStoreHost: true }), true)
  assert.equal(shouldCountVisits({ preview: true, onStoreHost: true }), false)
  assert.equal(shouldCountVisits({ preview: false, onStoreHost: false }), false)
})

test('visitOf: home, product (slug decoded, lower case, 60 chars), anything else = other', () => {
  assert.deepEqual(visitOf('/'), { kind: 'home' })
  assert.deepEqual(visitOf(''), { kind: 'home' })
  assert.deepEqual(visitOf('/products/Robe-Ete/'), { kind: 'product', productSlug: 'robe-ete' })
  assert.equal(visitOf(`/products/${'a'.repeat(80)}`).productSlug.length, 60)
  assert.deepEqual(visitOf('/products/a/b'), { kind: 'other' })
  assert.deepEqual(visitOf('/cart'), { kind: 'other' })
})

test('fromAd: fbclid / gclid / ttclid / utm_source, and the click id is never part of the body', () => {
  assert.equal(fromAd('?fbclid=IwAR123'), true)
  assert.equal(fromAd('?utm_source=instagram&utm_medium=paid'), true)
  assert.equal(fromAd('?gclid=x'), true)
  assert.equal(fromAd('?ref=home'), false)
  assert.equal(fromAd(''), false)
})

test('ownerUrl adds ?sellio_owner=1; ownerDevice stores the flag and cleans the address', () => {
  assert.equal(ownerUrl('https://test.sellioagency.store'), 'https://test.sellioagency.store/?sellio_owner=1')
  const store = new Map()
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }
  assert.deepEqual(ownerDevice('https://test.sellioagency.store/?sellio_owner=1&x=2', storage), { owner: true, cleanHref: 'https://test.sellioagency.store/?x=2' })
  assert.equal(store.get(OWNER_FLAG_KEY), '1')
  assert.deepEqual(ownerDevice('https://test.sellioagency.store/products/a', storage), { owner: true, cleanHref: null })
  assert.deepEqual(ownerDevice('https://test.sellioagency.store/', { getItem: () => null, setItem() {} }), { owner: false, cleanHref: null })
  // Storage blocked (private mode): the page is still not counted when the param is there, and never throws.
  const blocked = { getItem() { throw new Error('denied') }, setItem() { throw new Error('denied') } }
  assert.equal(ownerDevice('https://test.sellioagency.store/?sellio_owner=1', blocked).owner, true)
  assert.equal(ownerDevice('https://test.sellioagency.store/', blocked).owner, false)
})

test('sendVisit: one same-origin POST, keepalive, no credentials, JSON body; never throws', async () => {
  const calls = []
  sendVisit('test', { kind: 'product', productSlug: 'robe-ete', fromAd: true }, async (url, init) => { calls.push({ url, init }); return new Response(null, { status: 204 }) })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, '/storefront-api/test/visit')
  assert.equal(calls[0].init.method, 'POST')
  assert.equal(calls[0].init.keepalive, true)
  assert.equal(calls[0].init.credentials, 'omit')
  assert.deepEqual(JSON.parse(calls[0].init.body), { kind: 'product', productSlug: 'robe-ete', fromAd: true })
  sendVisit('test', { kind: 'home', fromAd: false }, async () => { throw new Error('offline') })
  sendVisit('test', { kind: 'home', fromAd: false }, () => { throw new Error('sync') })
  sendVisit('test', { kind: 'home', fromAd: false }, undefined)
})

test('privacy line: FR / EN / AR / ES, French by default', () => {
  for (const l of ['fr', 'en', 'ar', 'es']) assert.ok(VISIT_PRIVACY_TEXT[l].length > 20, l)
  assert.match(visitPrivacyText('fr'), /anonyme, sans cookie/)
  assert.match(visitPrivacyText('en'), /anonymously, without cookies/)
  assert.match(visitPrivacyText('es'), /anónima, sin cookies/)
  assert.match(visitPrivacyText('ar'), /كوكيز/)
  assert.equal(visitPrivacyText('xx'), VISIT_PRIVACY_TEXT.fr)
})

test('StoreShell renders the beacon and the privacy line only when visits are counted', () => {
  const src = readFileSync(new URL('../src/components/storefront/StoreShell.tsx', import.meta.url), 'utf8')
  assert.match(src, /shouldCountVisits\(\{ preview, onStoreHost: base === '' \}\)/)
  assert.match(src, /\{countVisits && <StoreVisitBeacon slug=\{store\.slug\} \/>\}/)
  // In the buyer's store language (FR / EN / AR switcher).
  assert.match(src, /\{countVisits && <p[^>]*>\{visitPrivacyText\(lang\)\}<\/p>\}/)
})

test('« Voir ma boutique » links of an online store carry the owner flag; « Copier le lien » does not', () => {
  const wizard = readFileSync(new URL('../src/components/store/StoreWizard.tsx', import.meta.url), 'utf8')
  const activate = readFileSync(new URL('../src/components/store/ActivateStep.tsx', import.meta.url), 'utf8')
  assert.equal((wizard.match(/status === 'online' \? ownerStoreUrl\(store\.slug\)/g) ?? []).length, 2)
  assert.match(wizard, /<CopyButton text=\{storeUrl\(store\.slug\)\}/)
  assert.match(activate, /href=\{ownerStoreUrl\(slug\)\}/)
  assert.match(activate, /<CopyButton text=\{storeUrl\(slug\)\}/)
})

test('Ma boutique card: every label translated in EN / AR / ES', () => {
  const card = readFileSync(new URL('../src/components/store/StoreVisitsCard.tsx', import.meta.url), 'utf8')
  const keys = [...card.matchAll(/tx\((['"])(.+?)\1\)/g)].map((m) => m[2])
  assert.ok(keys.includes('Visiteurs') && keys.includes('Visites') && keys.includes('Commandes / visites'))
  for (const l of ['en', 'ar', 'es']) {
    const dict = JSON.parse(readFileSync(new URL(`../messages/ui/${l}.json`, import.meta.url), 'utf8'))
    for (const k of keys) assert.ok(typeof dict[k] === 'string' && dict[k].length > 0, `${l}: ${k}`)
  }
})
