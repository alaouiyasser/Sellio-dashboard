// Colour dictionary and photos per colour of the public store (src/lib/store-colors.ts).
// Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  COLOR_NAME_COUNT, colorOptionOf, pruneOptionExtras, colorsOf, galleryFor, isColorOption, linkedImages, merchantSwatch, normalizeColor, shade,
  swatchBackground, swatchColors, swatchOf,
} from '../src/lib/store-colors.ts'
import { luminance } from '../src/lib/store-contrast.ts'

test('normalization: lowercase, accents stripped, trimmed, spaces collapsed', () => {
  assert.equal(normalizeColor('  BEIGE   FONCé '), 'beige fonce')
  assert.equal(normalizeColor('Écru'), 'ecru')
  assert.equal(normalizeColor('Rose  Poudré'), 'rose poudre')
  assert.equal(normalizeColor('أحمر'), 'احمر')
})

test('dictionary: FR, EN, Darija and Arabic names; large catalogue', () => {
  assert.ok(COLOR_NAME_COUNT >= 300, `only ${COLOR_NAME_COUNT} names`)
  assert.equal(swatchOf('Noir'), '#111111')
  assert.equal(swatchOf('black'), '#111111')
  assert.equal(swatchOf('kahla'), '#111111')
  assert.equal(swatchOf('أسود'), '#111111')
  assert.equal(swatchOf('Rouge'), swatchOf('أحمر'))
  assert.equal(swatchOf('Bleu'), swatchOf('أزرق'))
  assert.equal(swatchOf('zar9a'), swatchOf('blue'))
  for (const n of ['bleu ciel', 'bleu marine', 'bordeaux', 'kaki', 'taba', 'camel', 'moutarde', 'écru', 'nude', 'rose poudré', 'vert bouteille', 'vert sauge', 'mauve']) {
    assert.match(swatchOf(n) ?? '', /^#[0-9a-f]{6}$/, n)
  }
  assert.notEqual(swatchOf('bleu marine'), swatchOf('bleu'))
})

test('modifiers: clair / foncé / light / dark lighten or darken the base colour', () => {
  const gris = swatchOf('Gris')
  assert.equal(swatchOf('Gris foncé'), shade(gris, -0.4))
  assert.ok(luminance(swatchOf('Gris foncé')) < luminance(gris))
  assert.ok(luminance(swatchOf('Marron clair')) > luminance(swatchOf('Marron')))
  assert.ok(luminance(swatchOf('BEIGE FONCé')) < luminance(swatchOf('Beige')))
  assert.ok(luminance(swatchOf('light blue')) > luminance(swatchOf('blue')))
  assert.ok(luminance(swatchOf('dark green')) < luminance(swatchOf('green')))
  assert.ok(luminance(swatchOf('أخضر غامق')) < luminance(swatchOf('أخضر')))
  assert.equal(shade('#000000', 1), '#ffffff')
})

test('multi-colour values: 2 or 3 segments; one unknown part → null', () => {
  assert.deepEqual(colorsOf('Bordeaux / Bleu'), [swatchOf('bordeaux'), swatchOf('bleu')])
  assert.deepEqual(colorsOf('Bordeaux - Gris - Blanc'), [swatchOf('bordeaux'), swatchOf('gris'), swatchOf('blanc')])
  assert.equal(colorsOf('noir et blanc')?.length, 2)
  assert.equal(colorsOf('Rouge & Noir')?.length, 2)
  assert.equal(colorsOf('rouge+noir')?.length, 2)
  assert.equal(colorsOf('bleu-blanc')?.length, 2)
  assert.equal(colorsOf('أحمر و أسود')?.length, 2)
  assert.equal(colorsOf('noir / blanc / rouge / vert')?.length, 3)
  assert.equal(colorsOf('Bordeaux / Grouna'), null)
  assert.match(swatchBackground(colorsOf('Bordeaux / Bleu')), /^linear-gradient/)
  assert.equal(swatchBackground(['#111111']), '#111111')
})

test('unknown names are not guessed', () => {
  for (const n of ['Grouna', 'GROUNA', 'Modèle 2', '', '   ', 'XL']) assert.equal(colorsOf(n), null, n)
})

test('real AZN values (production): every known one has a colour, Grouna stays neutral', () => {
  const AZN = ['Marron', 'Gris', 'Beige', 'Gris foncé', 'Marron clair', 'BEIGE FONCé', 'KAKI', 'TABA', 'bordeaux', 'Bordeaux',
    'Bordeaux - Gris - Blanc', 'Bordeaux / Bleu', 'Beige clair', 'Blanc', 'Bleu', 'Bleu clair', 'Bleu marine', 'Mauve', 'Moutarde',
    'Noir', 'Rose', 'Rouge', 'Vert', 'Vert clair', 'Vert foncé', 'Vert sauge']
  for (const v of AZN) assert.ok(colorsOf(v), v)
  assert.equal(colorsOf('Grouna'), null)
  assert.equal(colorsOf('GROUNA'), null)
})

test('the merchant’s colour always wins; invalid hex ignored', () => {
  const def = { name: 'Couleur', values: ['Gris', 'Grouna'], swatches: { Gris: '#8A8A8A', Grouna: '#3b2f2f', Bad: 'red' } }
  assert.deepEqual(swatchColors(def, 'Gris'), ['#8a8a8a'])
  assert.deepEqual(swatchColors(def, 'Grouna'), ['#3b2f2f'])
  assert.equal(merchantSwatch({ swatches: { X: 'red' } }, 'X'), null)
  assert.deepEqual(swatchColors({ name: 'Couleur', values: ['Noir'] }, 'Noir'), ['#111111'])
  assert.equal(swatchColors(null, 'Grouna'), null)
})

test('colour option detection (FR / EN / AR)', () => {
  for (const n of ['Couleur', 'couleurs', 'Coloris', 'Color', 'Colour', 'اللون', 'لون']) assert.ok(isColorOption(n), n)
  for (const n of ['Taille', 'Pointure', 'Modèle']) assert.ok(!isColorOption(n), n)
  assert.equal(colorOptionOf([{ name: 'Taille', values: ['M'] }, { name: 'Couleur', values: ['Gris'] }])?.name, 'Couleur')
  assert.equal(colorOptionOf([{ name: 'Couleur', values: [] }]), null)
})

test('gallery: chosen colour photos first, then unlinked photos; other colours hidden', () => {
  const imgs = ['g1', 'g2', 'm1', 'chart', 'pack']
  const def = { name: 'Couleur', values: ['Gris', 'Marron', 'Beige'], images: { Gris: ['g2', 'g1'], Marron: ['m1', 'gone'] } }
  assert.deepEqual(galleryFor(imgs, def, 'Gris'), ['g2', 'g1', 'chart', 'pack'])
  assert.deepEqual(galleryFor(imgs, def, 'Marron'), ['m1', 'chart', 'pack'])
  // No linked photo for Beige: variant photo first, then the whole gallery (as before).
  assert.deepEqual(galleryFor(imgs, def, 'Beige', 'pack'), ['pack', 'g1', 'g2', 'm1', 'chart'])
  assert.deepEqual(galleryFor(imgs, def, 'Beige'), imgs)
  // Nothing chosen: whole gallery as today.
  assert.deepEqual(galleryFor(imgs, def, null), imgs)
  assert.deepEqual(galleryFor(imgs, null, 'Gris', 'v.webp'), ['v.webp', ...imgs])
  // A link to a photo no longer on the product is ignored.
  assert.deepEqual(linkedImages(def, 'Marron', imgs), ['m1'])
  assert.deepEqual(galleryFor(['g1'], { name: 'Couleur', values: ['Gris'], images: { Gris: ['gone'] } }, 'Gris'), ['g1'])
})

test('existing products without extras behave exactly as before', () => {
  const imgs = ['a', 'b', 'c']
  const def = { name: 'Couleur', values: ['Marron', 'Gris'] }
  assert.deepEqual(galleryFor(imgs, def, 'Gris'), imgs)
  assert.deepEqual(galleryFor(imgs, def, 'Gris', null), imgs)
})

test('builder save: a removed photo, renamed or removed colour leaves no dangling swatch or photo link', () => {
  const def = { name: 'Couleur', values: ['Gris', 'Marron', 'Beige'], swatches: { Gris: '#8a8a8a', Marron: '#7c4a2d', Beige: 'nope' }, images: { Gris: ['g1', 'g2'], Marron: ['m1'] } }
  const size = { name: 'Taille', values: ['M', 'L'] }
  // Saved once: kept as is (invalid hex dropped).
  assert.deepEqual(pruneOptionExtras([size, def], ['g1', 'g2', 'm1', 'chart']), [size,
    { name: 'Couleur', values: ['Gris', 'Marron', 'Beige'], swatches: { Gris: '#8a8a8a', Marron: '#7c4a2d' }, images: { Gris: ['g1', 'g2'], Marron: ['m1'] } }])
  // Re-saved: photo g2 removed, « Marron » renamed « Marron clair », « Beige » removed (state still holds the old keys).
  const after = pruneOptionExtras([size, { ...def, values: ['Gris', 'Marron clair'] }], ['g1', 'm1', 'chart'])
  assert.deepEqual(after, [size, { name: 'Couleur', values: ['Gris', 'Marron clair'], swatches: { Gris: '#8a8a8a' }, images: { Gris: ['g1'] } }])
  // Every photo of a colour removed: its key goes away; no extras left → exactly { name, values }.
  assert.deepEqual(pruneOptionExtras([{ name: 'Couleur', values: ['Gris'], images: { Gris: ['g1'] } }], []), [{ name: 'Couleur', values: ['Gris'] }])
})

test('builder colour texts exist in EN / AR / ES', () => {
  const src = readFileSync(new URL('../src/components/store/ProductEditor.tsx', import.meta.url), 'utf8')
  const parts = [src.slice(src.indexOf('const colors = swatchColors(sel, v)'), src.indexOf('{/* Size guide')), src.slice(src.indexOf('function ColorExtras'))]
  const used = new Set(parts.flatMap((p) => [...p.matchAll(/tx\('([^']+)'/g)].map((m) => m[1])))
  assert.ok(used.size >= 9, [...used].join(' | '))
  for (const lang of ['en', 'ar', 'es']) {
    const dict = JSON.parse(readFileSync(new URL(`../messages/ui/${lang}.json`, import.meta.url), 'utf8'))
    for (const k of used) assert.ok(dict[k]?.trim(), `${lang}: « ${k} »`)
  }
})
