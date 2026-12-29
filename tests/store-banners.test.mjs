// Home banners (src/lib/store-banners.ts, components/storefront/HeroSlider.tsx, components/store/BannersEditor.tsx). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BANNERS_MAX, bannerHref, bannersOf, parseTarget, targetOf } from '../src/lib/store-banners.ts'
import { STORE_DICT } from '../src/lib/store-i18n.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const CAT = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0'

test('slides read as the API reads them: junk dropped, 6 at most', () => {
  assert.deepEqual(bannersOf(null), [])
  assert.deepEqual(bannersOf([{ image_url: 'javascript:x' }, null, { image_url: 'https://a/b.jpg', title: '  Soldes  ', target: 'evil' }]),
    [{ image_url: 'https://a/b.jpg', title: 'Soldes', text: '', cta: '', target: 'catalog' }])
  assert.equal(bannersOf(Array.from({ length: 9 }, () => ({ image_url: 'https://a/b.jpg' }))).length, BANNERS_MAX)
})

test('a slide button only leads to what the store shows, else to the catalogue', () => {
  const cats = new Set([CAT]); const slugs = new Set(['robe-ete'])
  assert.equal(bannerHref('', { target: `category:${CAT}` }, cats, slugs), `/?c=${CAT}#catalogue`)
  assert.equal(bannerHref('/storefront/azn', { target: 'product:robe-ete' }, cats, slugs), '/storefront/azn/products/robe-ete')
  assert.equal(bannerHref('', { target: 'product:gone' }, cats, slugs), '/#catalogue')
  assert.equal(bannerHref('', { target: 'catalog' }, cats, slugs), '/#catalogue')
  for (const t of [{ kind: 'catalog' }, { kind: 'category', id: CAT }, { kind: 'product', slug: 'x' }]) assert.deepEqual(parseTarget(targetOf(t)), t)
})

test('slides replace the hero, never move by themselves on reduced motion, texts translated, saved with Apparence', () => {
  const home = read('../src/components/storefront/StoreHome.tsx')
  assert.match(home, /slides\.length \? <HeroSlider/)
  const slider = read('../src/components/storefront/HeroSlider.tsx')
  assert.match(slider, /prefers-reduced-motion: reduce/)
  assert.match(slider, /priority=\{i === 0\}/)
  for (const k of ['Bannières', 'Bannière précédente', 'Bannière suivante', 'Bannière {0} sur {1}', 'Voir', 'Découvrir']) assert.ok(STORE_DICT[k]?.en && STORE_DICT[k]?.ar, k)
  const w = read('../src/components/store/StoreWizard.tsx')
  assert.match(w, /imageDisplay: d\.imageDisplay, banners: d\.banners \}/)
  assert.match(w, /'imageDisplay', 'banners', 'sections'/)
  const editor = read('../src/components/store/BannersEditor.tsx')
  const texts = [...editor.matchAll(/tx\('([^']+)'/g)].map((m) => m[1])
  for (const lang of ['ar', 'en', 'es']) {
    const ui = JSON.parse(read(`../messages/ui/${lang}.json`))
    for (const t of texts) assert.ok(ui[t], `${lang}: ${t}`)
  }
})
