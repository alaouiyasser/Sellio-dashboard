// Size guides: the table that fills itself for the merchant, and the buyer's size (src/lib/size-guide.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  GUIDE_KINDS, KIND_LABEL, MEASURES, adviseSize, ageOf, bodyNumber, buildGuide, columnLabel, finderFields, footOf, guessGuide, guideForSizes, guideGroups, kindOf, matchGuide,
  namedLike, optionName, rangeOf, sameSize, savedLabel, sizeKey, sizeMeasures, sizeText, sizedProducts, sizesFit, sortSizes, storeSizes, suitedTo, unitText, withoutGuide, withoutUnit,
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
  const values = (t, x) => sizeMeasures(t, x).map((m) => [withoutUnit(m.column.label), [m.value, m.unit].filter(Boolean).join(' '), m.kind])
  assert.deepEqual(values(jeans, '38'), [['Tour de taille', '76 cm', null], ['Coupe', 'Droite', null], ['Hanches', '92-94 cm', null]])
  assert.deepEqual(values(jeans, '40'), [['Tour de taille', '80,5 cm', null]])
  for (const x of ['42', '44', '', undefined]) assert.deepEqual(sizeMeasures(jeans, x), [])
  assert.deepEqual(values(g('haut', ['S', 'M', 'L']), 'm'), [['Poids', '60-70 kg', 'weight'], ['Hauteur', '165-174 cm', 'height']])
})

test('languages: every usual word of a guide is read in the language of the page, whichever one it was typed in', () => {
  const col = (label, lang) => columnLabel({ label }, lang)
  // The guides made before the kinds of article (founder, 29 Dec 2026: « longueur, largeur » stayed French in Arabic).
  assert.deepEqual(['Longueur', 'Largeur (poitrine)', 'Épaules', 'Manches'].map((x) => col(x, 'ar')), ['الطول', 'العرض (الصدر)', 'الأكتاف', 'الأكمام'])
  assert.deepEqual(GUIDE_KINDS.map((k) => col(KIND_LABEL[k], 'ar')), ['الوزن (كغ)', 'الطول (سم)', 'محيط الخصر (سم)', 'طول القدم (سم)'])
  assert.deepEqual(GUIDE_KINDS.map((k) => col(KIND_LABEL[k], 'en')), ['Weight (kg)', 'Height (cm)', 'Waist (cm)', 'Foot length (cm)'])
  assert.deepEqual([col('largeurs', 'es'), col('LONGUEUR (CM)', 'en'), col('Tour poitrine cm', 'ar'), col('طول القدم', 'fr'), col('العرض (سم)', 'fr')], ['Ancho', 'Length (cm)', 'محيط الصدر (سم)', 'Longueur du pied', 'Largeur (cm)'])
  assert.deepEqual([withoutUnit(col(KIND_LABEL.weight, 'ar')), withoutUnit(col('Largeur (poitrine)', 'ar'))], ['الوزن', 'العرض (الصدر)'])
  // His own words, and his own French spelling, stay as he wrote them.
  assert.deepEqual([col('Coupe', 'ar'), col('largeurs', 'fr'), col('Taille', 'fr'), col('', 'ar')], ['Coupe', 'largeurs', 'Taille', ''])
  // Typed in Arabic, saved in French: the finder still knows a foot length.
  assert.deepEqual([savedLabel('طول القدم'), savedLabel(' Sleeves '), savedLabel(' Ma mesure '), savedLabel('largeurs')], ['Longueur du pied', 'Manches', 'Ma mesure', 'largeurs'])
  assert.equal(kindOf({ key: 'c1', label: savedLabel('طول القدم (سم)') }), 'foot')
  for (const m of MEASURES) for (const [i, lang] of ['fr', 'en', 'ar', 'es'].entries()) {
    assert.ok(m[i]?.trim(), m[0]); assert.equal(col(m[0], lang), m[i])
    assert.equal(/[\u0600-\u06ff]/.test(m[i]), lang === 'ar', m[i])
    assert.equal(col(m[i], 'ar'), m[2], `${m[i]}: one meaning only`)   // no word stands for two measurements
  }
  // Sizes in words.
  assert.deepEqual(['2 ans', '4 ans', '12 ans', '6 mois', '18 mois', '2-3 ans', 'Taille unique', 'XL', '42', 'S/M'].map((x) => sizeText(x, 'ar')), ['سنتان', '4 سنوات', '12 سنة', '6 أشهر', '18 شهرًا', '2-3 سنوات', 'مقاس واحد', 'XL', '42', 'S/M'])
  assert.deepEqual([sizeText('1 an', 'en'), sizeText('6 mois', 'en'), sizeText('2 ans', 'es'), sizeText('سنتان', 'fr')], ['1 year', '6 months', '2 años', '2 ans'])
  for (const x of ['1 an', '2 ans', '4 ans', '14 ans', '3 mois', '18 mois', '6-9 mois', 'Taille unique']) for (const lang of ['fr', 'en', 'ar', 'es']) assert.equal(sizeKey(sizeText(x, lang)), x.toLowerCase(), `${lang} ${x}`)
  assert.ok(sameSize('4 سنوات', '4 ans') && sameSize(' m', 'M') && !sameSize('4 ans', '4 mois') && !sameSize('M', undefined))
  assert.deepEqual([ageOf('سنتان'), ageOf('6 months')], [[24, 24], [6, 6]])
  assert.deepEqual(['Taille', 'Pointure', 'Couleur', 'Matière'].map((x) => optionName(x, 'ar')), ['المقاس', 'مقاس الحذاء', 'اللون', 'Matière'])
  assert.deepEqual([unitText('cm', 'ar'), unitText('kg', 'ar'), unitText('kg', 'en')], ['سم', 'كغ', 'kg'])
})

const isSize = (o) => o === 'Taille' || o === 'Pointure'
const item = (id, name, values, more = {}) => ({ id, name, option_defs: values ? [{ name: 'Taille', values }] : [], size_guide_id: null, ...more })
const sized = (...list) => sizedProducts(list, isSize, [{ id: 'c1', name: 'Chaussures' }, { id: 'c2', name: 'Femme' }, { id: 'c3', name: 'Ceintures' }])

test('store guides: what is missing, one guide per kind of article, the biggest group first', () => {
  const all = sized(
    item('1', 'Jean droit', ['38', '40']), item('2', 'T-shirt noir', ['S', 'M']), item('3', 'Pull homme', ['M', 'L']), item('4', 'Casquette', null),
    item('5', 'Sac', ['Standard']), item('6', 'Polo', ['S', 'M'], { size_guide_id: 'g' }), item('7', 'Pack', ['S', 'M'], { pack: { items: [] } }), item('8', 'Produit 12', ['S', 'M']),
    item('9', 'Jean slim', ['30', '32']), item('10', 'Air one', ['40', '41'], { category_id: 'c1' }),
  )
  assert.deepEqual(withoutGuide(all).map((x) => x.product.id), ['1', '2', '3', '8', '9', '10'])
  assert.deepEqual(guideGroups(all).map((x) => [x.type, x.who, x.items.map((y) => y.product.id).join()]), [
    ['haut', 'mixte', '2,3'], ['bas', 'mixte', '1'], ['bas', 'mixte', '9'], ['chaussures', 'mixte', '10'],   // French sizes and inches: two tables
  ])
  assert.deepEqual(guideGroups([]), [])
  assert.deepEqual(suitedTo(all, { type: 'haut', who: 'homme' }).map((x) => x.product.id), ['2', '3'])
  assert.deepEqual(suitedTo(all, { type: 'autre', who: 'mixte' }), [])
  // Men's and women's tops together: two guides, nothing given to the wrong one.
  const both = sized(item('a', 'Pull homme', ['M']), item('b', 'Pull homme', ['M', 'L']), item('c', 'Pull', ['M', 'L'], { category_id: 'c2' }), item('d', 'Pull femme', ['S', 'M']))
  assert.deepEqual(guideGroups(both).map((x) => [x.who, x.items.map((y) => y.product.id).join()]), [['femme', 'c,d'], ['homme', 'b']])
  assert.deepEqual(suitedTo(both, { type: 'haut', who: 'mixte' }), [])
  assert.equal(sizesFit('haut', 'homme', ['S', 'M'], ['L', 'XXL']), true)
  assert.equal(sizesFit('haut', 'homme', ['S', 'M'], ['Standard']), false)
  assert.equal(sizesFit('bas', 'homme', ['38', '40'], ['30', '32']), false)
})

test('store guides: the usual sizes are in from the start, so the next product finds its own', () => {
  assert.deepEqual(storeSizes({ type: 'chaussures', who: 'mixte' }, ['40', '47']), ['35', '36', '37', '38', '39', '40', '41', '42', '43', '44', '45', '46', '47'])
  assert.deepEqual(storeSizes({ type: 'haut', who: 'homme' }, []), ['S', 'M', 'L', 'XL', 'XXL'])
  assert.ok(['S', '38', '44'].every((x) => storeSizes({ type: 'bas', who: 'homme' }, []).includes(x)))
  const inches = storeSizes({ type: 'bas', who: 'homme' }, ['30', '32'])
  assert.ok(inches.includes('29') && !inches.includes('44'))
  for (const type of ['haut', 'bas', 'robe', 'ensemble', 'chaussures', 'enfant']) for (const who of ['homme', 'femme', 'mixte']) {
    const t = g(type, storeSizes({ type, who }, []), who)
    assert.ok(t.rows.length <= 30 && t.rows.every((r) => Object.values(r.values).length === t.columns.length), `${type} ${who}`)
  }
})

test('store guides: every product takes the one of its kind, like the store’s delivery fee', () => {
  const guide = (id, type, who = 'mixte', used = [], name = id) => ({ id, name, applies_to: { type, who }, rows: g(type, storeSizes({ type, who }, used), who).rows })
  const shoes = guide('shoes', 'chaussures'), pants = guide('pants', 'bas'), inch = guide('inch', 'bas', 'mixte', ['30']), men = guide('men', 'haut', 'homme'), women = guide('women', 'haut', 'femme')
  const belts = { id: 'belts', name: 'Ceintures', applies_to: { type: 'autre', who: 'mixte' }, rows: [{ size: '90', values: {} }, { size: '100', values: {} }] }
  const own = { id: 'own', name: 'Pull', applies_to: null, rows: men.rows }
  const guides = [own, shoes, pants, inch, men, women, belts]
  const of = (name, sizes, more = {}, list = guides) => matchGuide({ name, sizeLabel: 'Taille', sizes, ...more }, list)?.id ?? null
  assert.equal(of('Baskets blanches', ['41', '42']), 'shoes')
  assert.equal(of('Air one', ['41', '42'], { category: 'Chaussures' }), 'shoes')
  assert.deepEqual([of('Jean slim', ['38', '40']), of('Jean slim', ['30', '32']), of('Jogging', ['S', 'M'])], ['pants', 'inch', 'pants'])
  assert.deepEqual([of('Pull homme', ['M']), of('Pull femme', ['M']), of('Pull', ['M'])], ['men', 'women', null])   // two guides, nothing says which
  assert.equal(of('Pull', ['M'], {}, [men]), 'men')
  assert.equal(of('Pull femme', ['M'], {}, [men]), null)
  assert.equal(of('Pull femme', ['M'], {}, [guide('all', 'haut')]), 'all')
  assert.equal(of('Ceinture en cuir', ['90', '100']), 'belts')
  assert.equal(of('Modèle Atlas', ['90'], { category: 'Ceintures' }), 'belts')
  assert.deepEqual([of('Ceinture en cuir', ['S']), of('Produit 12', ['S']), of('Pull', ['M'], {}, [own])], [null, null, null])
  assert.ok(namedLike('Bagues', { name: 'Bague argent' }) && namedLike('Chapeaux', { name: 'Chapeau de paille' }) && !namedLike('', { name: 'x' }) && !namedLike('Sac', { name: 'Ressac' }))
})

test('texts: the finder in the three store languages, the editor in the three dashboard dictionaries; one place on the page', () => {
  const finder = read('../src/components/storefront/SizeFinder.tsx'), modal = read('../src/components/storefront/SizeGuideModal.tsx')
  const shown = [...(finder + modal).matchAll(/l\.tr\('([^']+)'/g)].map((m) => m[1])
  shown.push(...[...finder.matchAll(/'((?:Votre|Longueur|Taille de|Poids de|Ces mesures|si vous|facultatif)[^']*)'/g)].map((m) => m[1]), 'Trouver ma taille', 'Guide des tailles')
  assert.ok(new Set(shown).size > 24, String(new Set(shown).size))
  for (const k of shown) assert.ok(STORE_DICT[k]?.en && STORE_DICT[k]?.ar, k)
  const editor = ['Editor', 'Banner', 'Field', 'sPanel'].map((x) => read(`../src/components/store/SizeGuide${x}.tsx`)).join('\n')
  const keys = new Set([...[...editor.matchAll(/tx\('([^'\n]+)'/g)].map((m) => m[1]), ...[...editor.matchAll(/(?:label|hint|text|name): '([^'\n]+)'/g)].map((m) => m[1]),
    ...[.../const NAMES = \[([^\]]+)\]/.exec(editor)[1].matchAll(/'([^']+)'/g)].map((m) => m[1])])
  assert.ok(keys.size > 60, String(keys.size))
  for (const lang of ['en', 'ar', 'es']) {
    const d = JSON.parse(read(`../messages/ui/${lang}.json`))
    for (const k of keys) assert.ok(d[k], `${lang}: ${k}`)
  }
  // Nothing of a guide is shown as it is saved: names, columns, sizes and option names all go through their language.
  const pages = finder + modal + ['ProductView', 'PackChooser', 'kit'].map((x) => read(`../src/components/storefront/${x}.tsx`)).join('\n')
  for (const raw of [/>\{(?:g|own)\.name\}/, /(?:>|: |>\{)\{?r\.size\}/, /value=\{r\.size\}/, /\{c(?:ol)?\.label\}</, /<span>\{d\.name\}/, /\{advice\.size\}/, /\{sizeLabel\}</]) assert.ok(!raw.test(editor + pages), String(raw))
  // What the buyer types never leaves his browser.
  assert.ok(!/fetch\(|track\(/.test(finder))
})
