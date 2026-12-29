// « Conversion » store theme (Dec 2026): the Essentiel look, bigger order buttons, the COD form open on the
// product page and « Commander » on product cards. Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { familyOf } from '../src/lib/store-styles.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
// store-api.ts / storefront.ts use TypeScript syntax node cannot strip: their lines are read as text.
const api = read('../src/lib/store-api.ts')
const THEMES = [...api.slice(api.indexOf('export const THEMES'), api.indexOf('export const PALETTES')).matchAll(/\{ id: '([a-z]+)', label: '([^']+)', hint: '([^']+)' \}/g)]
  .map(([, id, label, hint]) => ({ id, label, hint }))
// Theme tokens: { theme: { radius: 12, btnWeight: 800, … } } read from lib/store-theme.ts.
const tokens = (name) => {
  const src = read('../src/lib/store-theme.ts'), from = src.indexOf(`export const ${name}:`)
  const block = src.slice(from, src.indexOf('\n}', from))
  return Object.fromEntries([...block.matchAll(/^  ([a-z]+): \{ (.+) \},$/gm)].map(([, id, body]) =>
    [id, Object.fromEntries([...body.matchAll(/([a-zA-Z0-9]+): ('[^']*'|[^,]+)/g)].map(([, k, v]) => [k, v.startsWith("'") ? v.slice(1, -1) : Number(v) || v]))]))
}
const THEME = tokens('THEME'), WEB_THEME = tokens('WEB_THEME')
const sf = read('../src/lib/storefront.ts')
// Dec 2026: themeOf is the family of lib/store-styles.ts (familyOf).
assert.match(sf, /export const themeOf = \(s: PublicStore\): ThemeId => familyOf\(s\.theme\)/)
const themeOf = (s) => familyOf(s.theme)
const isConversion = new Function(`return ${sf.match(/export const isConversion = \(s: \{ theme: ThemeId \| null \}\): boolean => (.+)/)[1].replace(/^/, '(s) => ')}`)()

test('the themes are offered (the 4 first, then the 4 styles of Dec 2026), with tokens for the preview and the web page', () => {
  assert.deepEqual(THEMES.map((t) => t.id), ['impact', 'essentiel', 'elegance', 'conversion', 'editorial', 'vitrine', 'naturel', 'tech'])
  for (const t of THEMES) { assert.ok(THEME[t.id], t.id); assert.ok(WEB_THEME[t.id], t.id) }
  assert.ok(WEB_THEME.conversion.btnSize >= WEB_THEME.essentiel.btnSize)
  assert.ok(WEB_THEME.conversion.btnWeight > WEB_THEME.essentiel.btnWeight)
})

test('conversion is drawn with the Essentiel look; unknown themes stay Impact', () => {
  assert.equal(themeOf({ theme: 'conversion' }), 'essentiel')
  assert.equal(themeOf({ theme: 'elegance' }), 'elegance')
  assert.equal(themeOf({ theme: null }), 'impact')
  assert.equal(isConversion({ theme: 'conversion' }), true)
  assert.equal(isConversion({ theme: 'essentiel' }), false)
})

test('product page: the COD form is open from the start, with no close button, and the bar scrolls to it', () => {
  const src = read('../src/components/storefront/ProductView.tsx')
  assert.match(src, /const formOpen = l\.conversion && !landing/)
  assert.match(src, /\{formOpen && <div style=\{\{ display: 'grid', gap: 10 \}\}>\{openForm\}/)
  assert.match(src, /if \(formOpen\) return scrollTo\(canBuy \? 'acheter' : 'produit'\)/)
  const form = src.slice(src.indexOf('const openForm'), src.indexOf('// Rich description'))
  assert.doesNotMatch(form, /Fermer le formulaire/)
  assert.match(form, /\[CTA_ATTR\]/)   // the sticky bar steps aside while the form is on screen
})

test('product cards: « Commander » only in the Conversion theme, never on a sold-out product', () => {
  const kit = read('../src/components/storefront/kit.tsx')
  assert.match(kit, /\{l\.conversion && !soldOut && \(/)
  // Each theme has its own tokens (« Conversion »: bigger order buttons).
  assert.match(kit, /t: WEB_THEME\[style\]/)
})

test('the dashboard texts of the new theme are translated', () => {
  for (const lang of ['ar', 'en', 'es']) {
    const ui = JSON.parse(read(`../messages/ui/${lang}.json`))
    for (const t of THEMES) { assert.ok(ui[t.label] || t.label === 'Impact' || t.label === 'Essentiel', `${lang}: ${t.label}`); assert.ok(ui[t.hint], `${lang}: ${t.hint}`) }
    assert.ok(ui['Commander'], `${lang}: Commander`)
  }
})
