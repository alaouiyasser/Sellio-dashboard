// Size guides: the table that fills itself for the merchant, and the buyer's size (src/lib/size-guide.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  KIND_LABEL, adviseSize, ageOf, bodyNumber, buildGuide, columnLabel, finderFields, firstWithoutGuide, footOf, guessGuide, guideForSizes, kindOf,
  rangeOf, sizeMeasures, sizesFit, sortSizes, withoutGuide, withoutUnit,
} from '../src/lib/size-guide.ts'
import { STORE_DICT } from '../src/lib/store-i18n.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const g = (type, sizes, who = 'homme', fit = 'normal') => buildGuide({ type, who, fit, sizes })
const cells = (t, k) => Object.fromEntries(t.rows.map((r) => [r.size, r.values[k]]))
const size = (t, body) => { const a = adviseSize(t, body); return a.state === 'ok' ? a.size : a.state }

test('sizes: smallest to largest, whatever the merchant typed; ages', () => {
  assert.deepEqual(sortSizes(['XL', 'M', 'L', 'S', 'm ']), ['S', 'M', 'L', 'XL'])
  assert.deepEqual(sortSizes(['44', '39', '40']), ['39', '40', '44'])
  assert.deepEqual(sortSizes(['S', 'XL', 'Standar', '3XL', 'XXL']), ['S', 'XL', 'XXL', '3XL', 'Standar'])
  assert.deepEqual(sortSizes(['10 ans', '2 ans', '6 mois']), ['6 mois', '2 ans', '10 ans'])
  assert.deepEqual([ageOf('6 mois'), ageOf('2-3 ans'), ageOf('8A'), ageOf('4'), ageOf('S'), ageOf('40')], [[6, 6], [24, 36], [96, 96], [48, 48], null, null])
})

test('clothes: weight and height of each size, no hole and no overlap between two sizes', () => {
  assert.deepEqual(cells(g('haut', ['S', 'M', 'L', 'XL', 'XXL']), 'c1'), { S: '50-60', M: '60-70', L: '70-80', XL: '80-90', XXL: '90-100' })
  assert.deepEqual(cells(g('robe', ['S', 'M', 'L'], 'femme'), 'c1'), { S: '46-53', M: '53-60', L: '60-68' })
  assert.deepEqual(g('haut', ['M']).columns.map((c) => c.kind), ['weight', 'height'])
  for (const who of ['homme', 'femme', 'mixte']) for (const fit of ['small', 'normal', 'large']) for (const sizes of [['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', '4XL'], ['36', '38', '40', '42', '44']]) {
    const r = g('haut', sizes, who, fit).rows.map((x) => rangeOf(x.values.c1))
    for (let i = 1; i < r.length; i++) assert.equal(r[i][0], r[i - 1][1], `${who} ${fit} ${sizes[i]}`)
  }
  // Runs small: the same person takes a bigger size. Runs large: a smaller one.
  const runs = (fit, weight) => size(g('haut', ['S', 'M', 'L', 'XL'], 'homme', fit), { weight, height: '165' })
  assert.deepEqual([runs('small', '67'), runs('normal', '67'), runs('normal', '63'), runs('large', '63')], ['L', 'M', 'M', 'S'])
  assert.deepEqual(g('haut', ['Standard', 'M']).rows.map((r) => Object.keys(r.values).length), [2, 0])   // never guessed
})

test('trousers: French sizes and inches give the same waist; the waist decides when the buyer knows it', () => {
  assert.deepEqual(cells(g('bas', ['38', '40', '42', '44']), 'c2'), { 38: '76', 40: '80', 42: '84', 44: '88' })
  assert.deepEqual(cells(g('bas', ['36', '38', '40'], 'femme'), 'c2'), { 36: '66', 38: '70', 40: '74' })
  const w = cells(g('bas', ['28', '30', '31', '32', '34', '36']), 'c2')
  assert.deepEqual([w[28], w[32], w[36]], ['71', '81', '91'])
  const fr = g('bas', ['38', '40', '42', '44']), us = g('bas', ['28', '30', '32', '34', '36'])
  assert.deepEqual(finderFields(fr), ['weight', 'waist'])
  assert.deepEqual([size(fr, { weight: '68' }), size(us, { weight: '68' }), size(g('bas', ['S', 'M', 'L']), { weight: '68' })], ['40', '32', 'M'])
  assert.deepEqual([size(fr, { weight: '68', waist: '84' }), size(fr, { waist: '85' }), size(us, { waist: '82' }), size(fr, { waist: '99' })], ['42', '42', '32', 'big'])
  // Two neighbouring sizes always touch: every buyer in the table gets a size.
  for (const t of [fr, us, g('bas', ['28', '29', '30', '31', '32', '33', '34'])]) {
    const r = t.rows.map((x) => rangeOf(x.values.c1))
    for (let i = 1; i < r.length; i++) assert.ok(r[i][0] - r[i - 1][1] <= 1, JSON.stringify(r))
  }
})

test('shoes: foot length per size, always enough room', () => {
  assert.deepEqual([36, 38, 40, 42, 44, 46].map(footOf), [22.5, 24, 25.5, 26.5, 28, 29.5])
  const t = g('chaussures', ['39', '40', '41', '42', '43'])
  assert.deepEqual(finderFields(t), ['foot'])
  assert.deepEqual(['24.5', '24,6', '25.5', '26.4', '27.5', '27.7', '30', '20'].map((foot) => size(t, { foot })), ['39', '40', '40', '42', '43', '43', 'big', 'small'])
  assert.equal(size(g('chaussures', ['39', '40', '41', '42', '43'], 'homme', 'small'), { foot: '25.5' }), '41')
})

test('children: French age sizes, a size starts where the one before stops', () => {
  assert.deepEqual(cells(g('enfant', ['2 ans', '4 ans', '6 ans', '8 ans']), 'c1'), { '2 ans': '82-86', '4 ans': '87-102', '6 ans': '103-114', '8 ans': '115-126' })
  assert.deepEqual(cells(g('enfant', ['3 mois', '6 mois', '12 mois']), 'c1'), { '3 mois': '55-60', '6 mois': '61-67', '12 mois': '68-74' })
  const t = g('enfant', ['4 ans', '6 ans', '8 ans', '10 ans'])
  assert.equal(size(t, { height: '118', weight: '30' }), '8 ans')   // the height decides, not the weight
  assert.equal(size(t, { height: '1,30' }), '10 ans')
})

test('the buyer: weight decides, a tall one takes one more, close to the next size it is said', () => {
  const t = g('haut', ['S', 'M', 'L', 'XL'])
  assert.deepEqual(finderFields(t), ['height', 'weight'])
  assert.deepEqual(adviseSize(t, { weight: '65', height: '170' }), { state: 'ok', size: 'M', next: null })
  assert.deepEqual(adviseSize(t, { weight: '69', height: '170' }), { state: 'ok', size: 'M', next: 'L' })
  assert.deepEqual(adviseSize(t, { weight: '70', height: '170' }), { state: 'ok', size: 'L', next: null })
  assert.deepEqual(adviseSize(t, { weight: '65', height: '190' }), { state: 'ok', size: 'L', next: null })
  assert.equal(size(t, { weight: '65' }), 'M')
  assert.deepEqual([size(t, { weight: '120' }), size(t, { weight: '35' }), size(t, { height: '170' }), size(t, {})], ['big', 'small', 'empty', 'empty'])
})

test('what the buyer types', () => {
  assert.deepEqual(['175', '1.75', '1,75', '1m75', '175 cm', '', 'abc', '17', '300'].map((v) => bodyNumber('height', v)), [175, 175, 175, 175, 175, null, null, null, null])
  assert.deepEqual(['70', '70 kg', '70,5', '0', '900'].map((v) => bodyNumber('weight', v)), [70, 70, 70.5, null, null])
  assert.deepEqual([rangeOf('60-70'), rangeOf('60 à 70'), rangeOf('25,5'), rangeOf('70–60'), rangeOf(''), rangeOf('Droite')], [[60, 70], [60, 70], [25.5, 25.5], [60, 70], null, null])
})

test('guides made before: a foot length is recognised, any other table stays a table', () => {
  assert.equal(kindOf({ key: 'c1', label: 'Longueur du pied' }), 'foot')
  assert.equal(kindOf({ key: 'c1', label: 'Tour de taille' }), null)
  assert.equal(kindOf({ key: 'c1', label: 'X', kind: 'hack' }), null)
  const old = { columns: [{ key: 'c1', label: 'Longueur' }], rows: [{ size: 'M', values: { c1: '70' } }, { size: 'L', values: { c1: '72' } }] }
  assert.deepEqual(finderFields(old), [])
  assert.deepEqual(adviseSize(old, { weight: '70' }), { state: 'empty' })
})

test('the model is found from the product’s name', () => {
  const t = (n, o = 'Taille', s = ['S', 'M']) => { const x = guessGuide(n, o, s); return x && `${x.type} ${x.who}` }
  assert.equal(t('T-shirt oversize homme'), 'haut homme')
  assert.equal(t('Ensemble Survette Femme 2 Pièces à Bandes Latérales'), 'ensemble femme')
  assert.equal(t('Pantalon Jupe-Culotte Large pour Femme'), 'bas femme')
  assert.equal(t('Manteau robe coupe évasée princesse'), 'robe femme')
  assert.equal(t('Air one', 'Pointure', ['39', '40']), 'chaussures mixte')
  assert.equal(t('Pyjama', 'Âge', ['2 ans', '4 ans']), 'enfant mixte')
  assert.equal(t('عباية سوداء'), 'robe femme')
  assert.equal(t('Produit 12'), null)
})

test('on the store: only the sizes on sale, and the measurements of the size chosen with their unit', () => {
  const jeans = { name: 'Jeans', columns: [{ key: 'c1', label: 'Tour de taille' }, { key: 'c2', label: 'Coupe' }, { key: 'c3', label: 'Hanches' }], rows: [
    { size: '38', values: { c1: '76', c2: 'Droite', c3: '92-94' } }, { size: '40 ', values: { c1: '80,5', c2: '', c3: '–' } }, { size: '42', values: {} },
  ] }
  assert.deepEqual(guideForSizes(jeans, ['38', '40']).rows.map((r) => r.size), ['38', '40 '])
  assert.equal(guideForSizes(jeans, ['S', 'M']), jeans)   // written another way: the whole guide rather than an empty one
  const values = (t, x) => sizeMeasures(t, x).map((m) => [withoutUnit(m.column.label), m.value, m.kind])
  assert.deepEqual(values(jeans, '38'), [['Tour de taille', '76 cm', null], ['Coupe', 'Droite', null], ['Hanches', '92-94 cm', null]])
  assert.deepEqual(values(jeans, '40'), [['Tour de taille', '80,5 cm', null]])
  for (const x of ['42', '44', '', undefined]) assert.deepEqual(sizeMeasures(jeans, x), [])
  assert.deepEqual(values(g('haut', ['S', 'M', 'L']), 'm'), [['Poids', '60-70 kg', 'weight'], ['Hauteur', '165-174 cm', 'height']])
  assert.equal(columnLabel({ key: 'c1', label: 'Poids (kg)', kind: 'weight' }, () => 'Weight (kg)'), 'Weight (kg)')
  assert.equal(columnLabel({ key: 'c1', label: 'Coupe' }, () => 'x'), 'Coupe')   // the merchant's own words
})

test('merchant: products without a guide, starting with the kind most of them share', () => {
  const p = (id, name, values, more = {}) => ({ id, name, option_defs: values ? [{ name: 'Taille', values }] : [], size_guide_id: null, ...more })
  const list = withoutGuide([
    p('1', 'Jean droit homme', ['38', '40']), p('2', 'T-shirt homme noir', ['S', 'M']), p('3', 'Pull homme', ['M', 'L']), p('4', 'Casquette', null),
    p('5', 'Sac', ['Standard']), p('6', 'Polo homme', ['S', 'M'], { size_guide_id: 'g' }), p('7', 'Pack', ['S', 'M'], { pack: { items: [] } }), p('8', 'Produit 12', ['S', 'M']),
  ], (o) => o === 'Taille')
  assert.deepEqual(list.map((x) => x.product.id), ['1', '2', '3', '8'])
  assert.equal(firstWithoutGuide(list).product.id, '2')
  assert.equal(firstWithoutGuide([]), null)
  assert.equal(sizesFit('haut', 'homme', ['S', 'M'], ['L', 'XXL']), true)
  assert.equal(sizesFit('haut', 'homme', ['S', 'M'], ['Standard']), false)
  assert.equal(sizesFit('bas', 'homme', ['38', '40'], ['30', '32']), false)   // French sizes and inches: two tables
  assert.equal(sizesFit('bas', 'homme', ['38', '40'], ['42', '44']), true)
})

test('texts: the finder in the three store languages, the editor in the three dashboard dictionaries; one place on the page', () => {
  const finder = read('../src/components/storefront/SizeFinder.tsx'), modal = read('../src/components/storefront/SizeGuideModal.tsx')
  const shown = [...(finder + modal).matchAll(/l\.tr\('([^']+)'/g)].map((m) => m[1])
  shown.push(...[...finder.matchAll(/'((?:Votre|Longueur|Taille de|Poids de|Ces mesures|si vous|facultatif)[^']*)'/g)].map((m) => m[1]), 'Trouver ma taille', 'Guide des tailles', ...Object.values(KIND_LABEL))
  assert.ok(new Set(shown).size > 24, String(new Set(shown).size))
  for (const k of shown) assert.ok(STORE_DICT[k]?.en && STORE_DICT[k]?.ar, k)
  const editor = read('../src/components/store/SizeGuideEditor.tsx') + read('../src/components/store/SizeGuideBanner.tsx')
  const keys = new Set([...Object.values(KIND_LABEL), ...[...editor.matchAll(/tx\('([^'\n]+)'/g)].map((m) => m[1]), ...[...editor.matchAll(/(?:label|hint|text): '([^'\n]+)'/g)].map((m) => m[1])])
  assert.ok(keys.size > 60, String(keys.size))
  for (const lang of ['en', 'ar', 'es']) {
    const d = JSON.parse(read(`../messages/ui/${lang}.json`))
    for (const k of keys) assert.ok(d[k], `${lang}: ${k}`)
  }
  // What the buyer types never leaves his browser.
  assert.ok(!/fetch\(|track\(/.test(finder))
})
