// Landing pages (lib/store-landing.ts, components/store/LandingPages.tsx, storefront). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  LANDING_LANGS, LANDING_MAX, MISSING_LABELS, emptyTexts, landingAdUrl, landingBlocker, landingFor, landingOf, landingState, landingToSave,
} from '../src/lib/store-landing.ts'
import { STORE_DICT } from '../src/lib/store-i18n.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const texts = (over = {}) => ({ title: 'Titre', subtitle: 'Sous-titre', benefits: [{ title: 'A', text: 'B' }], faq: [{ q: 'Q', a: 'R' }], ...over })

test('reading: junk or an older API → no landing page, never an error', () => {
  for (const x of [undefined, null, '', 'x', 3, [], {}, { texts: null }, { texts: { fr: null, es: texts() } }]) assert.equal(landingOf(x), null)
  const l = landingOf({ main: 'zz', texts: { ar: texts(), en: { title: 5 } } })
  assert.equal(l.main, 'ar'); assert.deepEqual(Object.keys(l.texts), ['ar']); assert.equal('enabled' in l, false)
})

test('buyer: his language when it is written, else the main one, with its own direction', () => {
  const l = landingOf({ main: 'ar', texts: { ar: texts({ title: 'عنوان' }), fr: texts(), en: texts({ title: '  ' }) } })
  assert.equal(landingFor(l, 'fr', 'Sac').title, 'Titre')
  assert.equal(landingFor(l, 'fr', 'Sac').lang, 'fr')
  const en = landingFor(l, 'en', 'Sac')
  assert.equal(en.title, 'عنوان'); assert.equal(en.lang, 'ar')
  // Half-written lines never reach a buyer; a page without a title shows the product's name.
  const half = landingFor({ v: 1, main: 'fr', texts: { fr: texts({ title: '', benefits: [{ title: '', text: ' ' }], faq: [{ q: 'Q', a: '' }] }) } }, 'fr', 'Sac')
  assert.equal(half.title, 'Sac'); assert.deepEqual(half.benefits, []); assert.deepEqual(half.faq, [])
})

test('state: online only when published and on sale', () => {
  const landing = { enabled: true, main: 'fr', texts: { fr: texts() } }
  assert.equal(landingState({ status: 'active' }), 'none')
  assert.equal(landingState({ status: 'active', landing }), 'online')
  assert.equal(landingState({ status: 'draft', landing }), 'draft')
  assert.equal(landingState({ status: 'active', landing: { ...landing, enabled: false } }), 'draft')
})

test('publishing: photo, price, title, answers and stock are checked before', () => {
  const l = { v: 1, main: 'fr', texts: { fr: texts() } }
  const p = { images: ['x'], price: 10, stock: 2 }
  assert.equal(landingBlocker(l, p), null)
  assert.match(landingBlocker(l, { ...p, images: [] }), /photo/)
  assert.match(landingBlocker(l, { ...p, price: 0 }), /prix/)
  assert.match(landingBlocker(l, { ...p, stock: 0 }), /stock/)
  assert.match(landingBlocker({ ...l, texts: { fr: emptyTexts() } }, p), /titre/)
  assert.match(landingBlocker({ ...l, texts: { fr: texts(), ar: texts({ faq: [{ q: 'س', a: '' }] }) } }, p), /réponse/)
})

test('saving: empty lines and empty languages are not sent', () => {
  const s = landingToSave({ v: 1, main: 'ar', texts: { fr: texts({ benefits: [{ title: ' ', text: '' }, { title: ' A ', text: 'B' }] }), ar: emptyTexts() } }, true)
  assert.deepEqual(Object.keys(s.texts), ['fr']); assert.equal(s.main, 'fr'); assert.equal(s.enabled, true)
  assert.deepEqual(s.texts.fr.benefits, [{ title: 'A', text: 'B' }])
  assert.equal(landingAdUrl('https://x.sellioagency.store/products/sac', 'ar'), 'https://x.sellioagency.store/products/sac?lang=ar')
})

test('store page: a product without a landing page keeps its blocks; with one, the order form comes right after the arguments', () => {
  const sf = read('../src/lib/storefront.ts')
  assert.match(sf, /productBlocks\(store: PublicStore, page\?: \{ questions: boolean \} \| null\)/)
  assert.match(sf, /const LANDING_PAGE_ORDER = \[\s*'product', 'landing_benefits', 'order', 'gallery'/)
  const pv = read('../src/components/storefront/ProductView.tsx')
  assert.match(pv, /const landing = hasDirectOrder\(store\) \|\| !!text/)
  assert.match(pv, /useLandingDraft\(preview\)/)
})

test('preview frame: only the owner’s preview listens, only to the page that holds it, same origin', () => {
  const b = read('../src/components/storefront/LandingBlocks.tsx')
  assert.match(b, /if \(!preview \|\| window\.parent === window\) return/)
  assert.match(b, /if \(e\.origin !== window\.location\.origin \|\| e\.source !== window\.parent\) return/)
  assert.doesNotMatch(b, /dangerouslySetInnerHTML/)
  const e = read('../src/components/store/LandingPages.tsx')
  assert.match(e, /if \(e\.origin !== window\.location\.origin \|\| e\.source !== frame\.current\?\.contentWindow\) return/)
  // The owner's view needs his session; a buyer adding ?apercu=1 on the store's address gets the public page.
  const s = read('../src/lib/storefront-server.ts')
  // In that frame nobody can order, even once the page is online.
  const page = read('../src/app/storefront/[slug]/products/[productSlug]/page.tsx')
  assert.match(page, /const framed = base !== '' && await ownerView\(searchParams\)/)
  assert.match(page, /preview=\{data\.preview \|\| framed\}/)
  assert.match(s, /const first = owner \? await ownerToken\(\) : null/)
  assert.match(s, /if \(\(await headers\(\)\)\.get\(STORE_HOST_HEADER\)\) return null/)
})

test('ad link: ?lang= only accepts the three languages, on store pages', () => {
  const p = read('../src/proxy.ts')
  assert.match(p, /if \(!isStoreLang\(lang\)\) return \(res\) => res/)
  assert.match(p, /startsWith\('\/storefront\/'\) \? storeLangFromUrl\(request\)/)
})

test('a new page is a draft; the product editor never publishes a draft', () => {
  const e = read('../src/components/store/LandingPages.tsx')
  assert.match(e, /status: 'draft', landing: landingToSave\(landing, false\)/)
  assert.match(read('../src/components/store/ProductEditor.tsx'), /status: draft \? 'draft' as const : 'active' as const/)
})

test('every text of the editor exists in English, Arabic and Spanish, with its placeholders', () => {
  const src = read('../src/components/store/LandingPages.tsx'), lib = read('../src/lib/store-landing.ts')
  const keys = new Set([...src.matchAll(/tx\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]))
  for (const m of lib.matchAll(/return '([^']+)'/g)) keys.add(m[1])
  for (const v of Object.values(MISSING_LABELS)) keys.add(v)
  keys.add(src.match(/FACTS_HINT = '([^']+)'/)[1]); keys.add('Brouillon'); keys.add('En ligne')
  assert.ok(keys.size > 75)
  const ph = (s) => [...s.matchAll(/\{\d+\}/g)].map((x) => x[0]).sort().join()
  for (const lang of ['en', 'ar', 'es']) {
    const ui = JSON.parse(read(`../messages/ui/${lang}.json`))
    for (const k of keys) { assert.ok(ui[k]?.trim(), `${lang}: ${k}`); assert.equal(ph(ui[k]), ph(k), `${lang}: ${k}`) }
  }
  assert.ok(STORE_DICT['Aperçu : seul vous voyez cette page tant qu’elle n’est pas publiée. Les commandes y sont désactivées.'])
  assert.deepEqual([...LANDING_LANGS].sort(), ['ar', 'en', 'fr']); assert.equal(LANDING_MAX.title, 90)
})
