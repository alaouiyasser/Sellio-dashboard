// Store menu (src/lib/store-nav.ts): the merchant's categories as Homme › T-shirts…, only those with products. Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { categoryFromSearch, categoryHref, navPath, navTree } from '../src/lib/store-nav.ts'
import { STORE_DICT, STORE_PLURALS } from '../src/lib/store-i18n.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const cat = (id, name, parent_id = null, position = 0, image_url = null) => ({ id, name, parent_id, position, image_url })
const prod = (category_id, position = 0, images = ['https://x/p.jpg']) => ({ category_id, position, images })
const cats = [
  cat('h', 'Homme', null, 0), cat('h-ts', 'T-shirts', 'h', 1), cat('h-hd', 'Hoodies', 'h', 0), cat('h-sn', 'Sneakers', 'h', 2),
  cat('f', 'Femme', null, 1, 'https://x/femme.jpg'), cat('f-ts', 'T-shirts', 'f', 0),
  cat('acc', 'Accessoires', null, 2), cat('vide', 'Vide', null, 3),
]

test('menu: top categories in the merchant order, sub-categories under them, empty ones left out', () => {
  const t = navTree(cats, [prod('h-ts', 2), prod('h-hd', 1, []), prod('h', 3), prod('f-ts'), prod('acc')])
  assert.deepEqual(t.map((x) => [x.name, x.count, x.children.map((k) => [k.name, k.count])]), [
    ['Homme', 3, [['Hoodies', 1], ['T-shirts', 1]]], ['Femme', 1, [['T-shirts', 1]]], ['Accessoires', 1, []],
  ])
  // The merchant's category photo first, else the first product photo in the merchant order (never a stock image).
  assert.equal(t[1].image, 'https://x/femme.jpg')
  assert.equal(t[0].image, 'https://x/p.jpg')
  assert.deepEqual(navTree(cats, []), [])
  assert.deepEqual(navTree(cats, [prod(null)]), [])
})

test('menu: a sub-category whose parent is missing shows as a top one; a loop in the data does not hang', () => {
  assert.deepEqual(navTree([cat('x', 'Orphelin', 'gone')], [prod('x')]).map((x) => x.name), ['Orphelin'])
  const loop = [cat('a', 'A', 'b'), cat('b', 'B', 'a')]
  assert.deepEqual(navTree(loop, [prod('a')]), [])
})

test('menu links: ?c=<id>#catalogue on the store address, only a category of the menu is applied', () => {
  const t = navTree(cats, [prod('h-ts'), prod('f-ts')])
  assert.equal(categoryHref('', 'h-ts'), '/?c=h-ts#catalogue')
  assert.equal(categoryHref('/storefront/azn', 'h'), '/storefront/azn/?c=h#catalogue')
  assert.equal(categoryFromSearch('?c=h-ts', t), 'h-ts')
  assert.equal(categoryFromSearch('?c=vide', t), null)
  assert.equal(categoryFromSearch('', t), null)
  assert.deepEqual([navPath(t, 'h-ts')?.top.name, navPath(t, 'h-ts')?.sub?.name, navPath(t, 'f')?.sub], ['Homme', 'T-shirts', null])
})

test('menu: every buyer text is translated, the header holds the menu, a landing page has none', () => {
  for (const k of ['Menu', 'Tous les produits', 'Tout voir', 'Tout {0}', 'Fermer', 'Catégories']) assert.ok(STORE_DICT[k]?.en && STORE_DICT[k]?.ar, k)
  assert.ok(STORE_PLURALS['{0} produits'])
  assert.match(read('../src/components/storefront/kit.tsx'), /<DesktopNav l=\{l\} tree=\{nav\}/)
  assert.match(read('../src/app/storefront/[slug]/layout.tsx'), /siteTypeOf\(data\.store\) === 'landing' \? \[\] : navTree\(/)
  // No hover zoom on category photos (photos move only when the buyer zooms them).
  assert.doesNotMatch(read('../src/components/storefront/kit.tsx'), /sf-cat-tile:hover img/)
})

test('a main category opened: its products grouped by sub-category, in the merchant order, own products last', async () => {
  const { navTree, categorySections } = await import('../src/lib/store-nav.ts')
  const cats = [
    { id: 'h', parent_id: null, name: 'Homme', image_url: null, position: 0 },
    { id: 'p', parent_id: 'h', name: 'Pantalons', image_url: null, position: 1 },
    { id: 't', parent_id: 'h', name: 'T-shirts', image_url: null, position: 0 },
  ]
  const P = (id, category_id, position) => ({ id, category_id, position, images: [] })
  const products = [P('jean', 'p', 1), P('tee2', 't', 5), P('own', 'h', 0), P('cargo', 'p', 0), P('tee1', 't', 2)]
  const [top] = navTree(cats, products)
  const { sections, own } = categorySections(top, cats, products)
  assert.deepEqual(sections.map((s) => [s.name, s.products.map((p) => p.id)]), [['T-shirts', ['tee1', 'tee2']], ['Pantalons', ['cargo', 'jean']]])
  assert.deepEqual(own.map((p) => p.id), ['own'])
  // Only what the page shows (a search, a filter) is grouped; an empty sub-category is left out.
  const some = categorySections(top, cats, products.filter((p) => p.id !== 'tee1' && p.id !== 'tee2'))
  assert.deepEqual(some.sections.map((s) => s.name), ['Pantalons'])
})
