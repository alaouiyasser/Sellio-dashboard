// The store editor's rules (src/lib/studio.ts) and the 6 styles (src/lib/store-styles.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  applyText, draftToPublic, emptyHistory, mergeInput, productChecklist, productToPublic, pushHistory, redo, restoreInput, storeQuality, undo, withSection,
} from '../src/lib/studio.ts'
import { STYLES, familyOf, styleOfTheme, themeIdOf } from '../src/lib/store-styles.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const store = (x = {}) => ({
  id: 's', slug: 'atlas', name: 'Atlas', profile: 'mode', site_type: 'boutique', theme: 'editorial', colors: null, font: 'Poppins', logo_url: null,
  whatsapp: null, city: null, delivery_text: null, return_text: null, sections: { hero: true, benefits: true }, status: 'draft', activated_at: null,
  hero: { mode: 'dark', opacity: 35, image_url: null }, announcement: null, banners: [], ...x,
})
const cats = [{ id: 'c1', parent_id: null, name: 'Homme', image_url: null, position: 0 }]

test('a text written on the store: the store as it looks now and what to save', () => {
  const s = store()
  const t = applyText(s, cats, 'hero.title', 'Collection   Hiver')
  assert.equal(t.store.hero.title, 'Collection Hiver')
  assert.deepEqual(t.input, { hero: { title: 'Collection Hiver' } })
  assert.equal(t.store.hero.opacity, 35, 'the rest of the hero is kept')
  // name: 1 letter is shown but not saved (the API wants 2)
  assert.equal(applyText(s, cats, 'store.name', 'A').input, null)
  assert.deepEqual(applyText(s, cats, 'store.name', ' Atlas Wear ').input, { name: 'Atlas Wear' })
  // announcement: empty = off
  assert.deepEqual(applyText(s, cats, 'announcement.text', 'Livraison gratuite').input, { announcement: { enabled: true, text: 'Livraison gratuite', link: null } })
  assert.equal(applyText(s, cats, 'announcement.text', '  ').input.announcement.enabled, false)
  // category rename, unknown category ignored
  const c = applyText(s, cats, 'category:c1', 'Hommes')
  assert.deepEqual(c.category, { id: 'c1', name: 'Hommes' })
  assert.equal(c.categories[0].name, 'Hommes')
  assert.equal(applyText(s, cats, 'category:zz', 'x').category, null)
  // limits
  assert.equal(applyText(s, cats, 'hero.cta', 'x'.repeat(90)).store.hero.cta.length, 40)
  assert.equal(applyText(s, cats, 'nope', 'x').input, null)
  // banners
  const b = applyText(store({ banners: [{ image_url: 'https://a/b.jpg', title: '', text: '', cta: '', target: 'catalog' }] }), cats, 'banner:0:title', 'Soldes')
  assert.equal(b.input.banners[0].title, 'Soldes')
})

test('saves waiting are merged; sections on / off keep the others', () => {
  assert.deepEqual(mergeInput({ hero: { title: 'A' } }, { hero: { cta: 'B' }, name: 'X' }), { hero: { title: 'A', cta: 'B' }, name: 'X' })
  assert.deepEqual(mergeInput(null, { name: 'X' }), { name: 'X' })
  const w = withSection(store(), 'faq', true)
  assert.deepEqual(w.input.sections, { hero: true, benefits: true, faq: true })
})

test('undo / redo, and what to save to go back', () => {
  const a = { store: store(), categories: cats }
  const b = { store: store({ name: 'Atlas Wear', sections: { hero: false, benefits: true } }), categories: [{ ...cats[0], name: 'Hommes' }] }
  let h = pushHistory(emptyHistory(), a)
  const u = undo(h, b)
  assert.equal(u.state, a)
  const back = restoreInput(b, a)
  assert.equal(back.input.name, 'Atlas')
  assert.deepEqual(back.input.sections, { hero: true, benefits: true })
  assert.deepEqual(back.categories, [{ id: 'c1', name: 'Homme' }])
  const r = redo(u.history, a)
  assert.equal(r.state, b)
  assert.equal(undo(emptyHistory(), a), null)
  h = pushHistory(r.history, b)
  assert.equal(h.future.length, 0, 'a new change clears redo')
})

test('the product being made shows as the store will show it', () => {
  const d = { id: null, name: 'Hoodie', price: '249', compareAt: '199', images: [], options: [{ name: 'Taille', values: ['S', 'M'] }, { name: 'Couleur', values: [] }],
    description: '', categoryId: 'c1', lines: [{ options: { Taille: 'S' }, price: '', stock: '3' }, { options: { Taille: 'M' }, price: '259', stock: '0' }], offers: [{ qty: '2', price: '449' }, { qty: '1', price: '9' }] }
  const p = draftToPublic(d)
  assert.equal(p.price, 249)
  assert.equal(p.compare_at_price, null, 'an old price lower than the price is not shown')
  assert.deepEqual(p.option_defs.map((o) => o.name), ['Taille'])
  assert.deepEqual(p.variants.map((v) => [v.price, v.inStock]), [[249, true], [259, false]])
  assert.deepEqual(p.bundle_offers, [{ qty: 2, price: 449 }])
  assert.deepEqual(productChecklist(d).filter((x) => !x.done).map((x) => x.key), ['photos', 'description'])
  const saved = productToPublic({ id: 'p', category_id: null, name: 'P', slug: 'p', description: null, images: ['https://a/1.jpg'], option_defs: [], price: 10, compare_at_price: null,
    reference: null, status: 'active', position: 1, store_variants: [{ options: {}, price: 10, stock: 2, sku: null }] }, [])
  assert.equal(saved.variants[0].inStock, true)
})

test('store quality: score and what is missing', () => {
  const prods = [1, 2, 3, 4].map((i) => ({ id: `p${i}`, status: 'active', images: ['a', 'b', 'c'], description: 'x', store_variants: [{ stock: 1 }] }))
  const full = storeQuality(store({ logo_url: 'https://l', hero: { image_url: 'https://h' }, whatsapp: '212600000000', city: 'Rabat', delivery_text: '24 h' }), prods, [...cats, { ...cats[0], id: 'c2' }])
  assert.equal(full.score, 100)
  const empty = storeQuality(store(), [], [])
  assert.ok(empty.score < 20)
  assert.deepEqual(empty.items.filter((x) => !x.done).map((x) => x.key), ['products', 'logo', 'hero', 'photos', 'descriptions', 'categories', 'infos'])
  // a landing page has no categories line
  assert.ok(!storeQuality(store({ site_type: 'landing' }), [], []).items.some((x) => x.key === 'categories'))
})

test('the 6 styles: every one known by the API, with an existing palette and font; older themes map to a family', () => {
  const api = read('../src/lib/store-api.ts')
  const palettes = [...api.matchAll(/\{ id: '([a-z]+)', label: '[^']+', colors:/g)].map((m) => m[1])
  assert.deepEqual(STYLES.map((s) => s.id), ['elegance', 'editorial', 'vitrine', 'naturel', 'tech', 'conversion'])
  for (const s of STYLES) {
    assert.ok(palettes.includes(s.palette), s.id)
    assert.ok(api.includes(`{ id: '${s.font}', label:`), s.id)
    assert.ok(api.includes(`{ id: '${s.id}', label:`), `${s.id} in THEMES`)
  }
  assert.equal(familyOf('vitrine'), 'impact')
  assert.equal(familyOf('tech'), 'essentiel')
  assert.equal(familyOf('nope'), 'impact')
  assert.equal(themeIdOf(null), 'impact')
  assert.equal(styleOfTheme('essentiel'), 'editorial')
  assert.equal(styleOfTheme('naturel'), 'naturel')
})

test('the public store draws nothing of the editor', () => {
  const edit = read('../src/components/storefront/edit.tsx')
  // Outside the editor each helper gives back exactly what it wraps.
  assert.match(edit, /if \(!edit\) return <>\{value\}<\/>/)
  assert.match(edit, /if \(!edit\) return <>\{children\}<\/>/)
  const home = read('../src/components/storefront/StoreHome.tsx')
  assert.match(home, /if \(!editing\) return <>\{blocks\.map\(render\)\}<\/>/)
})
