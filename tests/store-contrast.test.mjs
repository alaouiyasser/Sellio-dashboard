// Contrast guard of the public store (src/lib/store-contrast.ts), price rules (store-price.ts), hero (store-hero.ts).
// Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  MIN_TEXT, MIN_UI, adjustToContrast, contrastIssues, contrastRatio, fixColors, luminance, onColor, parseHex, resolveColors, safeColor,
} from '../src/lib/store-contrast.ts'
import { priceView } from '../src/lib/store-price.ts'
import { HERO_DEFAULT, heroImageOf, heroOf, heroOverlay } from '../src/lib/store-hero.ts'

// Production store « azn » (theme elegance): white « Principale » on a white « Fond ».
const AZN = { text: '#1a1f36', button: '#000000', primary: '#ffffff', secondary: '#ccdbff', background: '#ffffff' }
const PALETTES = [
  { primary: '#1652f0', secondary: '#e8efff', button: '#1652f0', background: '#ffffff', text: '#1a1f36' },
  { primary: '#b45309', secondary: '#fdf3e7', button: '#d97706', background: '#fffbf5', text: '#3b2a1a' },
  { primary: '#047857', secondary: '#e7f6ef', button: '#059669', background: '#ffffff', text: '#12261e' },
  { primary: '#facc15', secondary: '#1f2937', button: '#facc15', background: '#111827', text: '#f9fafb' },
  { primary: '#be185d', secondary: '#fdf0f6', button: '#db2777', background: '#fffafc', text: '#3a1328' },
  { primary: '#a16207', secondary: '#f5f0e6', button: '#1c1917', background: '#fcfaf6', text: '#1c1917' },
]

test('WCAG maths: luminance and ratio of known pairs', () => {
  assert.equal(luminance('#000000'), 0)
  assert.equal(luminance('#ffffff'), 1)
  assert.equal(Math.round(contrastRatio('#000', '#fff') * 10) / 10, 21)
  assert.equal(contrastRatio('#ffffff', '#ffffff'), 1)
  assert.equal(Math.round(contrastRatio('#777777', '#ffffff') * 100) / 100, 4.48)
  assert.deepEqual(parseHex('#ABC'), [170, 187, 204])
  assert.equal(parseHex('blue'), null)
})

test('azn: the price (white « Principale » on white) falls back to the dark text colour', () => {
  assert.equal(contrastRatio(AZN.primary, AZN.background), 1)
  const s = resolveColors(AZN)
  assert.equal(s.accent, '#1a1f36')
  assert.ok(contrastRatio(s.accent, AZN.background) >= MIN_TEXT)
  assert.equal(s.text, '#1a1f36')
  assert.equal(s.onButton, '#ffffff')                       // black button → white label
  assert.equal(s.onPrimary, '#111111')                      // white chip → dark label
  assert.equal(s.badge, '#1a1f36')                          // white badge would vanish: text colour instead
  assert.equal(s.onBadge, '#ffffff')
  assert.equal(s.buttonEdge, null)
  assert.ok(contrastRatio(s.accentOnSecondary, AZN.secondary) >= MIN_TEXT)
})

test('every value a store writes passes its threshold, for the 6 palettes, azn and hostile picks', () => {
  const hostile = [
    AZN,
    { primary: '#ffff00', secondary: '#ffff66', button: '#ffffff', background: '#ffffff', text: '#ffffff' },
    { primary: '#000000', secondary: '#000000', button: '#111111', background: '#000000', text: '#000000' },
    { primary: '#808080', secondary: '#7f7f7f', button: '#808080', background: '#808080', text: '#808080' },
  ]
  for (const c of [...PALETTES, ...hostile]) {
    const s = resolveColors(c)
    assert.ok(contrastRatio(s.text, c.background) >= MIN_TEXT, `text ${JSON.stringify(c)}`)
    assert.ok(contrastRatio(s.textOnSecondary, c.secondary) >= MIN_TEXT, `textOnSecondary ${JSON.stringify(c)}`)
    assert.ok(contrastRatio(s.accent, c.background) >= MIN_TEXT, `accent ${JSON.stringify(c)}`)
    assert.ok(contrastRatio(s.accentOnSecondary, c.secondary) >= MIN_TEXT, `accentOnSecondary ${JSON.stringify(c)}`)
    assert.ok(contrastRatio(s.accentUi, c.background) >= MIN_UI, `accentUi ${JSON.stringify(c)}`)
    assert.ok(contrastRatio(s.onPrimary, c.primary) >= MIN_UI, `onPrimary ${JSON.stringify(c)}`)
    assert.ok(contrastRatio(s.onButton, c.button) >= MIN_UI, `onButton ${JSON.stringify(c)}`)
    assert.ok(contrastRatio(s.onBadge, s.badge) >= MIN_UI, `onBadge ${JSON.stringify(c)}`)
  }
})

test('a readable « Principale » is kept as is (the merchant’s brand colour is not touched)', () => {
  assert.equal(resolveColors(PALETTES[0]).accent, '#1652f0')
  assert.equal(resolveColors(PALETTES[2]).accent, '#047857')
  assert.equal(safeColor('#1652F0', '#ffffff'), '#1652f0')
})

test('fallback order: colour → text colour → #111111 / #ffffff', () => {
  assert.equal(safeColor('#ffffff', '#ffffff', '#1a1f36'), '#1a1f36')
  assert.equal(safeColor('#ffffff', '#ffffff', '#eeeeee'), '#111111')
  assert.equal(safeColor('#000000', '#000000', '#111111'), '#ffffff')
  assert.equal(onColor('#000000'), '#ffffff')
  assert.equal(onColor('#facc15'), '#111111')
})

test('builder warnings: azn gets « prix invisible », the fix keeps the hue and passes', () => {
  const issues = contrastIssues(AZN)
  assert.deepEqual(issues.map((i) => i.id), ['price'])
  assert.equal(issues[0].message, 'Votre prix sera invisible sur ce fond')
  assert.ok(contrastRatio(issues[0].fix.primary, AZN.background) >= MIN_TEXT)
  const fixed = fixColors(AZN)
  assert.equal(contrastIssues(fixed).length, 0)
  assert.equal(fixed.text, AZN.text)
  // a saturated colour stays in its family: blue-ish light → darker blue
  const blue = adjustToContrast('#9db8ff', '#ffffff')
  const [r, g, b] = parseHex(blue)
  assert.ok(b > r && b > g)
  assert.ok(contrastRatio(blue, '#ffffff') >= MIN_TEXT)
})

test('builder warnings: the 6 Sellio palettes raise none; hostile picks are all fixed', () => {
  for (const c of PALETTES) assert.deepEqual(contrastIssues(c).map((i) => i.id), [], JSON.stringify(c))
  const bad = { primary: '#ffff00', secondary: '#ffffff', button: '#fefefe', background: '#ffffff', text: '#f0f0f0' }
  assert.deepEqual(contrastIssues(bad).map((i) => i.id), ['text', 'price', 'button'])
  assert.equal(contrastIssues(fixColors(bad)).length, 0)
  // dark tinted blocks under dark text: the « Secondaire » colour moves towards the page background
  const tinted = { primary: '#1652f0', secondary: '#2a2a2a', button: '#1652f0', background: '#ffffff', text: '#333333' }
  const issues = contrastIssues(tinted)
  assert.deepEqual(issues.map((i) => i.id), ['secondary'])
  assert.ok(contrastRatio(tinted.text, issues[0].fix.secondary) >= MIN_TEXT)
  assert.equal(contrastIssues(fixColors(tinted)).length, 0)
})

test('price rules: one price, « À partir de », struck price only when higher, automatic -X%', () => {
  assert.deepEqual(priceView({ price: 260, compare_at_price: 350, variants: [{ price: 260 }] }), { price: 260, from: false, compareAt: 350, percentOff: 26 })
  assert.deepEqual(priceView({ price: 220, compare_at_price: null, variants: [{ price: 220 }, { price: 220 }] }), { price: 220, from: false, compareAt: null, percentOff: null })
  assert.deepEqual(priceView({ price: 200, compare_at_price: 180, variants: [] }), { price: 200, from: false, compareAt: null, percentOff: null })
  assert.deepEqual(priceView({ price: 200, compare_at_price: 200, variants: [] }), { price: 200, from: false, compareAt: null, percentOff: null })
  assert.deepEqual(priceView({ price: 100, compare_at_price: 300, variants: [{ price: 120 }, { price: 100 }] }), { price: 100, from: true, compareAt: null, percentOff: null })
  // the chosen variant: one price, struck only when above it
  assert.deepEqual(priceView({ price: 100, compare_at_price: 300, variants: [{ price: 120 }, { price: 100 }] }, 120), { price: 120, from: false, compareAt: 300, percentOff: 60 })
  assert.deepEqual(priceView({ price: 100, compare_at_price: 110, variants: [{ price: 120 }] }, 120), { price: 120, from: false, compareAt: null, percentOff: null })
  // a tiny gap is struck but no « -0% »
  assert.equal(priceView({ price: 999, compare_at_price: 1000 }).percentOff, null)
})

test('hero: defaults for stores without the setting, clamps, image order, overlay colours', () => {
  assert.deepEqual(heroOf(undefined), HERO_DEFAULT)
  assert.deepEqual(heroOf({ mode: 'light', opacity: 95 }), { mode: 'light', opacity: 70, image_url: null })
  assert.deepEqual(heroOf({ mode: 'x', opacity: '10', image_url: 'http://a' }), HERO_DEFAULT)
  const products = [{ images: [] }, { images: ['https://p/1.jpg'] }]
  assert.equal(heroImageOf(HERO_DEFAULT, products, 'https://logo'), 'https://p/1.jpg')
  assert.equal(heroImageOf({ ...HERO_DEFAULT, image_url: 'https://own' }, products, 'https://logo'), 'https://own')
  assert.equal(heroImageOf(HERO_DEFAULT, [], 'https://logo'), 'https://logo')
  assert.equal(heroImageOf(HERO_DEFAULT, [], null), null)
  assert.equal(heroOverlay({ mode: 'dark', opacity: 35, image_url: null }).layer, 'rgba(0, 0, 0, 0.35)')
  assert.equal(heroOverlay({ mode: 'dark', opacity: 0, image_url: null }).text, '#ffffff')
  assert.equal(heroOverlay({ mode: 'light', opacity: 70, image_url: null }).layer, 'rgba(255, 255, 255, 0.7)')
  assert.equal(heroOverlay({ mode: 'light', opacity: 70, image_url: null }).text, '#111111')
  // a patch behind the title when the merchant's layer is weak, none once it is strong enough
  assert.match(heroOverlay({ mode: 'light', opacity: 0, image_url: null }).scrim, /rgba\(255, 255, 255, 0\.5\)/)
  assert.match(heroOverlay({ mode: 'dark', opacity: 35, image_url: null }).scrim, /rgba\(0, 0, 0, 0\.15\)/)
  assert.equal(heroOverlay({ mode: 'dark', opacity: 50, image_url: null }).scrim, null)
  assert.equal(heroOverlay({ mode: 'dark', opacity: 70, image_url: null }).scrim, null)
})

test('builder strings: every warning and hero setting is translated in EN / AR / ES (FR is the key)', async () => {
  const { readFileSync } = await import('node:fs')
  const wizard = readFileSync(new URL('../src/components/store/StoreWizard.tsx', import.meta.url), 'utf8')
  const preview = readFileSync(new URL('../src/components/store/PhonePreview.tsx', import.meta.url), 'utf8')
  const start = wizard.indexOf('function ContrastWarnings')
  const used = new Set([...wizard.slice(start).matchAll(/tx\('([^']+)'/g)].map((m) => m[1]))
  used.add('À partir de')
  assert.ok(preview.includes("tx('À partir de')"))
  const hostile = { primary: '#ffff00', secondary: '#ffffff', button: '#fefefe', background: '#ffffff', text: '#f0f0f0' }
  for (const i of contrastIssues(hostile)) used.add(i.message)
  used.add('Les textes des blocs colorés seront peu lisibles')
  // « Photos des produits » (PhotoSettings + the choices of lib/store-photos.ts, shown through tx()).
  const photos = wizard.slice(wizard.indexOf('function PhotoSettings'))
  for (const m of photos.matchAll(/tx\('([^']+)'/g)) used.add(m[1])
  const { IMAGE_SHAPE_CHOICES } = await import('../src/lib/store-photos.ts')
  for (const c of IMAGE_SHAPE_CHOICES) { used.add(c.label); used.add(c.hint) }
  assert.ok(used.size >= 20)
  for (const lang of ['en', 'ar', 'es']) {
    const dict = JSON.parse(readFileSync(new URL(`../messages/ui/${lang}.json`, import.meta.url), 'utf8'))
    for (const k of used) assert.ok(dict[k]?.trim(), `${lang}: « ${k} »`)
  }
})
