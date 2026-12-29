// Store animations (lib/store-motion.ts, components/storefront/StoreMotion.tsx, phase 3 Dec 2026). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MOTIONS, MOTION_DEFAULT, MOTION_PRESETS, fromTransform, motionCss, motionOf, presetOf } from '../src/lib/store-motion.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('five choices, same ids as the API, « douce » by default and for any unknown value', () => {
  assert.deepEqual(MOTIONS.map((m) => m.id), ['aucune', 'douce', 'fluide', 'dynamique', 'elegante'])
  assert.equal(MOTION_DEFAULT, 'douce')
  for (const v of [undefined, null, '', 'wild', 3, {}]) assert.equal(motionOf(v), 'douce')
  for (const m of MOTIONS) assert.equal(motionOf(m.id), m.id)
  assert.equal(presetOf('aucune'), null)
})

test('aucune: no CSS at all; the others only move transform and opacity, inside « no-preference »', () => {
  assert.equal(motionCss('aucune'), '')
  for (const id of Object.keys(MOTION_PRESETS)) {
    const css = motionCss(id)
    assert.match(css, /^@media \(prefers-reduced-motion: no-preference\) \{/)
    assert.ok(css.endsWith('}'))
    for (const [, props] of css.matchAll(/transition: ([^;]+);/g))
      for (const part of props.split(/,(?![^(]*\))/)) assert.match(part.trim(), /^(opacity|transform) /, `${id}: ${part}`)
    assert.ok(css.length < 600, `${id}: ${css.length} bytes`)
  }
})

test('starting points: a small rise, a slight zoom only for Dynamique, a card lift except Élégante', () => {
  assert.equal(fromTransform(MOTION_PRESETS.douce), 'translateY(14px)')
  assert.equal(fromTransform(MOTION_PRESETS.dynamique), 'translateY(22px) scale(0.96)')
  assert.doesNotMatch(motionCss('elegante'), /sf-card/)
  assert.match(motionCss('fluide'), /\.sf-card:hover \{ transform: translateY\(-4px\); \}/)
})

test('the observer: nothing on screen at load is hidden, innermost blocks only, reduce motion and aucune respected', () => {
  const src = read('../src/components/storefront/StoreMotion.tsx')
  assert.match(src, /getBoundingClientRect\(\)\.top > window\.innerHeight/)
  assert.match(src, /!el\.querySelector\(`\[\$\{REVEAL_ATTR\}\]`\)/)
  assert.match(src, /prefers-reduced-motion: reduce/)
  assert.match(src, /motion === 'aucune'/)
  assert.match(src, /typeof IntersectionObserver === 'undefined'/)
  // Small: the whole animation (script + the largest CSS) stays under 3 KB.
  const script = src.replace(/^\s*\/\/.*$/gm, '').replace(/\s+/g, ' ')
  const css = Math.max(...Object.keys(MOTION_PRESETS).map((id) => motionCss(id).length))
  assert.ok(script.length + css < 3072, `${script.length} + ${css}`)
})

test('the store marks its blocks and cards, renders the observer and the CSS of the chosen animation', () => {
  const kit = read('../src/components/storefront/kit.tsx')
  assert.match(kit, /<h2 data-sf-rv="" style=\{h2Style\(l\)\}>/)
  assert.match(kit, /<div data-sf-rv="">\{children\}<\/div>/)
  assert.match(kit, /className="sf-card" data-sf-rv=""/)
  assert.match(kit, /\$\{motionCss\(l\.motion\)\}/)
  assert.match(kit, /motion: motionOf\(store\.motion\)/)
  assert.match(read('../src/components/storefront/StoreShell.tsx'), /<StoreMotion motion=\{l\.motion\} \/>/)
})

test('Apparence: the picker is saved with the theme; its texts are translated', () => {
  const w = read('../src/components/store/StoreWizard.tsx')
  assert.match(w, /storeApi\.update\(\{ theme: d\.theme, motion: d\.motion, sections: d\.sections \}\)/)
  assert.match(w, /<MotionPicker value=\{d\.motion\}/)
  assert.match(w, /\['theme', 'motion',/)
  const picker = read('../src/components/store/MotionPicker.tsx')
  const texts = [...picker.matchAll(/tx\('([^']+)'\)/g)].map((m) => m[1]).concat(MOTIONS.flatMap((m) => [m.label, m.hint]))
  for (const lang of ['ar', 'en', 'es']) {
    const ui = JSON.parse(read(`../messages/ui/${lang}.json`))
    for (const t of texts) assert.ok(ui[t], `${lang}: ${t}`)
  }
})
