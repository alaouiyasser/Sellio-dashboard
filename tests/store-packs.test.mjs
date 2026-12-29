// Packs of a Sellio store (src/lib/store-packs.ts): what the buyer chooses, what the order sends, the merchant's price
// and warnings, the order screens. Same rules as the API (sellio test/packs.test.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  PACK_LIMITS,
  articleChoice, articleNames, firstPicks, groupByPack, guideForSizes, itemPack, packContents, sizeMeasures, packChoice, packLineKey, packProblem, packSaving, packsWith,
  separatePrice, variantKept, withPackView,
} from '../src/lib/store-packs.ts'
import { STORE_DICT, STORE_PLURALS, stApi } from '../src/lib/store-i18n.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const isSize = (n) => /^(taille|pointure)$/i.test(n)
const v = (id, options, inStock = true, price = 100) => ({ id, options, price, imageUrl: null, inStock, position: 0 })
const tee = {
  key: 'a1', id: 'tee', label: 'Haut', name: 'T-shirt', slug: 't', images: ['t.webp'], price: 99, size_guide: null,
  option_defs: [{ name: 'Taille', values: ['M', 'L'] }, { name: 'Couleur', values: ['Noir', 'Bleu'] }],
  variants: [v('m-noir', { Taille: 'M', Couleur: 'Noir' }, false), v('l-bleu', { Taille: 'L', Couleur: 'Bleu' }), v('m-bleu', { Taille: 'M', Couleur: 'Bleu' })],
}
const cap = { key: 'a2', id: 'cap', label: null, name: 'Casquette', slug: 'c', images: [], price: 50, size_guide: null, option_defs: [], variants: [v('cap', {})] }
const jean = { key: 'a3', id: 'jean', label: null, name: 'Jean', slug: 'j', images: [], price: 249, size_guide: null, option_defs: [{ name: 'Taille', values: ['42'] }], variants: [v('j42', { Taille: '42' })] }
const items = [tee, cap, jean]

test('on arrival: colours in stock are pre-selected, a size never is (except the only one)', () => {
  assert.deepEqual(firstPicks(items, isSize), { a1: { Couleur: 'Bleu' }, a2: {}, a3: { Taille: '42' } })
})

test('the pack can be ordered only when every article is chosen and in stock', () => {
  const picks = firstPicks(items, isSize)
  let c = packChoice(items, picks)
  assert.equal(c.ready, false)
  assert.deepEqual(c.articles.map((x) => x.state), ['missing', 'ready', 'ready'])
  assert.deepEqual(c.articles[0].missing, ['Taille'])
  picks.a1.Taille = 'M'
  c = packChoice(items, picks)
  assert.equal(c.ready, true)
  assert.deepEqual(c.choices, { a1: 'm-bleu', a2: 'cap', a3: 'j42' })
  assert.equal(c.contents, 'Haut M / Bleu + Casquette + Jean 42')
  assert.equal(articleChoice(tee, { Taille: 'M', Couleur: 'Noir' }).state, 'soldOut')
  assert.equal(articleChoice(tee, { Taille: 'L', Couleur: 'Noir' }).state, 'unavailable')
  assert.equal(packChoice([], {}).ready, false)
})

test('the same product twice: two names, two choices', () => {
  assert.deepEqual(articleNames([{ label: null, name: 'T-shirt' }, { label: ' ', name: 'T-shirt' }, { label: 'Bas', name: 'Jean' }]), ['T-shirt 1', 'T-shirt 2', 'Bas'])
})

test('cart: the same pack with the same sizes is one line, with other sizes another one', () => {
  assert.equal(packLineKey('p', { a1: 'x', a2: 'y' }), packLineKey('p', { a2: 'y', a1: 'x' }))
  assert.notEqual(packLineKey('p', { a1: 'x', a2: 'y' }), packLineKey('p', { a1: 'z', a2: 'y' }))
  const cart = read('../src/components/storefront/cart.tsx')
  assert.ok(cart.includes('lines={cart.lines.map(toOrderLine)}'))
  assert.ok(cart.includes('{ packId: x.pack.id, choices: x.pack.choices, quantity: x.quantity }'))
})

const P = (id, o = {}) => ({ id, name: id, images: [`${id}.webp`], price: 100, status: 'active', compare_at_price: null, option_defs: [], store_variants: [{ options: {}, price: 100, stock: 3 }], ...o })
const stored = (...list) => ({ v: 1, items: list.map((x, i) => ({ key: `a${i + 1}`, label: null, allow: null, ...x })) })

test('merchant: the real price of the articles, only with the values kept', () => {
  const shirt = P('shirt', { store_variants: [{ options: { Couleur: 'Noir' }, price: 120, stock: 1 }, { options: { Couleur: 'Bleu' }, price: 80, stock: 0 }] })
  assert.equal(separatePrice([{ product_id: 'shirt', allow: null }, { product_id: 'x', allow: null }], [shirt, P('x')]), 180)
  assert.equal(separatePrice([{ product_id: 'shirt', allow: { Couleur: ['Noir'] } }, { product_id: 'x', allow: null }], [shirt, P('x')]), 220)
  assert.equal(separatePrice([{ product_id: 'gone', allow: null }], [shirt]), null)
  assert.equal(variantKept({ Taille: ['M'] }, { Couleur: 'Noir' }), true)
  assert.deepEqual(packSaving(180, 220), { amount: 40, percent: 18 })
  for (const [a, b] of [[220, 220], [300, 220], [0, 220], [NaN, 220], [100, null]]) assert.equal(packSaving(a, b), null)
})

test('merchant: why an article blocks the pack', () => {
  assert.equal(packProblem(P('x')), null)
  assert.equal(packProblem(undefined), 'missing')
  assert.equal(packProblem(P('x', { status: 'draft' })), 'hidden')
  assert.equal(packProblem(P('x', { store_variants: [] })), 'empty')
  assert.equal(packProblem(P('x', { store_variants: [{ options: {}, price: 1, stock: 0 }] })), 'soldOut')
})

test('merchant: a pack without photos shows those of its articles, with the real « au lieu de »', () => {
  const pack = P('pack', { price: 150, images: [], store_variants: [], pack: stored({ product_id: 'x' }, { product_id: 'y' }) })
  const list = [P('x'), P('y'), pack]
  const seen = withPackView(list).find((p) => p.id === 'pack')
  assert.deepEqual(seen.images, ['x.webp', 'y.webp'])
  assert.equal(seen.compare_at_price, 200)
  assert.equal(withPackView([P('x'), P('y'), { ...pack, price: 250, images: ['own.webp'] }])[2].compare_at_price, null)
  assert.deepEqual(withPackView([{ ...pack, images: ['own.webp'] }, P('x'), P('y')])[0].images, ['own.webp'])
  const plain = [P('x')]
  assert.equal(withPackView(plain), plain)
  assert.deepEqual(packsWith('x', list).map((p) => p.id), ['pack'])
  assert.deepEqual(packsWith('pack', list), [])
})

test('order screens: the articles of a pack stay together, the place of each item is kept', () => {
  const i = (n, ref) => ({ productName: n, ...(ref && { pack: { id: 'p', name: 'Look', ref, quantity: 2, price: 299 } }) })
  const g = groupByPack([i('A', 'p1'), i('B', 'p1'), i('C'), i('D'), i('A', 'p2')], (x) => itemPack(x)?.ref)
  assert.deepEqual(g.map((x) => [x.pack, x.items.map((y) => y.index)]), [['p1', [0, 1]], [null, [2]], [null, [3]], ['p2', [4]]])
  assert.deepEqual(itemPack(i('A', 'p1')), { name: 'Look', ref: 'p1', quantity: 2, price: 299 })
  for (const x of [null, {}, { pack: 'x' }, { pack: {} }]) assert.equal(itemPack(x), null)
})

test('texts: every new text in the three store languages and the three dashboard dictionaries', () => {
  for (const k of ['Packs', 'Contenu du pack', 'Vous économisez {0} avec ce pack', 'Ce pack n’est pas disponible pour le moment.']) assert.ok(STORE_DICT[k], k)
  assert.ok(STORE_PLURALS['Ce pack contient {0} articles'])
  assert.notEqual(stApi('ar', 'Ce pack vient de changer : rechargez la page et choisissez à nouveau'), 'Ce pack vient de changer : rechargez la page et choisissez à nouveau')
  assert.equal(stApi('en', '40 articles au maximum par commande'), '40 items maximum per order')
  const src = read('../src/components/store/PackEditor.tsx')
  const keys = new Set([...src.matchAll(/tx\('([^']+)'/g)].map((m) => m[1]))
  for (const m of src.matchAll(/tx\([^()]*\? '([^']+)' : '([^']+)'/g)) { keys.add(m[1]); keys.add(m[2]) }
  assert.ok(keys.size > 60, String(keys.size))
  for (const lang of ['en', 'ar', 'es']) {
    const d = JSON.parse(read(`../messages/ui/${lang}.json`))
    for (const k of keys) assert.ok(d[k], `${lang}: ${k}`)
  }
})

test('a pack page sends the pack, never a variant of its own; the size guide of each article is one tap away', () => {
  const view = read('../src/components/storefront/ProductView.tsx')
  assert.ok(view.includes('{ packId: p.id, choices: choice.choices, quantity: qty }'))
  const chooser = read('../src/components/storefront/PackChooser.tsx')
  assert.ok(chooser.includes('<SizeGuideLink l={l} data={guide} article={{ name, image: photos[0] ?? null }}'))
  assert.ok(chooser.includes('<Measures measures={sizeMeasures(guide.guide, chosen)} />'))
  // One place only: no second « Guide des tailles » section further down the page of a pack.
  assert.ok(view.slice(view.indexOf("case 'size_guide'")).split("case '")[1].includes('if (pack) return null'))
})

test('cart and thank-you page: the articles of a pack, one per line', () => {
  assert.equal(packContents('T-shirt M / Noir + Jean 40'), 'T-shirt M / Noir\nJean 40')
  assert.equal(packContents(''), '')
  assert.ok(read('../src/components/storefront/cart.tsx').includes('packContents(line.variantLabel)'))
  assert.ok(read('../src/components/storefront/ThankYou.tsx').includes('packContents(x.variant)'))
})

test('size guide of an article: only the sizes of this pack, and the measurements of the size chosen', () => {
  const g = { name: 'Jeans', columns: [{ key: 'c1', label: 'Tour de taille' }, { key: 'c2', label: 'Coupe' }, { key: 'c3', label: 'Hanches' }], rows: [
    { size: '38', values: { c1: '76', c2: 'Droite', c3: '92-94' } }, { size: '40 ', values: { c1: '80,5', c2: '', c3: '–' } }, { size: '42', values: {} },
  ] }
  assert.deepEqual(guideForSizes(g, ['38', '40']).rows.map((r) => r.size), ['38', '40 '])
  assert.equal(guideForSizes(g, ['S', 'M']), g)   // written another way: the whole guide rather than an empty one
  assert.deepEqual(sizeMeasures(g, '38'), [{ label: 'Tour de taille', value: '76 cm' }, { label: 'Coupe', value: 'Droite' }, { label: 'Hanches', value: '92-94 cm' }])
  assert.deepEqual(sizeMeasures(g, '40'), [{ label: 'Tour de taille', value: '80,5 cm' }])
  for (const x of ['42', '44', '', undefined]) assert.deepEqual(sizeMeasures(g, x), [])
})

test('a pack takes as many articles as the merchant wants', () => {
  const items = Array.from({ length: 30 }, (_, i) => ({ key: `a${i + 1}`, id: `p${i}`, label: null, name: `Article ${i}`, slug: 'x', images: [], price: 10, option_defs: [], size_guide: null, variants: [v(`v${i}`, {})] }))
  const c = packChoice(items, {})
  assert.equal(c.ready, true)
  assert.equal(Object.keys(c.choices).length, 30)
  assert.equal(PACK_LIMITS.min, undefined)
  assert.ok(PACK_LIMITS.max >= 200)
})
