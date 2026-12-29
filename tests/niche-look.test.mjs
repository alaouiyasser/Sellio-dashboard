// A ready look for each niche (src/lib/niche-look.ts), only for a store being created. Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { NICHE_LOOK, nicheLook } from '../src/lib/niche-look.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('every niche of the store builder has a look made of existing themes, palettes and fonts', () => {
  const api = read('../src/lib/store-api.ts')
  const niches = [...api.slice(api.indexOf('export const PROFILES')).matchAll(/\n {4}id: '([a-z]+)'/g)].map((m) => m[1])
  assert.ok(niches.length >= 12)
  const palettes = [...api.matchAll(/\{ id: '([a-z]+)', label: '[^']+', colors:/g)].map((m) => m[1])
  for (const n of niches) {
    const look = NICHE_LOOK[n]
    assert.ok(look, n)
    assert.ok(palettes.includes(look.palette), `${n}: ${look.palette}`)
    assert.ok(['elegance', 'editorial', 'vitrine', 'naturel', 'tech', 'conversion'].includes(look.theme), n) // one of the 6 styles (lib/store-styles.ts)
    assert.ok(api.includes(`{ id: '${look.font}', label:`), `${n}: ${look.font}`)
  }
  assert.deepEqual([nicheLook('parfums').theme, nicheLook('parfums').palette], ['elegance', 'or'])
  assert.deepEqual(nicheLook('inconnue'), NICHE_LOOK.autre)
})

test('the look is applied while the store is created only', () => {
  const w = read('../src/components/store/StoreWizard.tsx')
  assert.match(w, /\.\.\.\(!store && \{ theme: look\.theme, colors: \{ \.\.\.palette\.colors \}, font: look\.font \}\)/)
  assert.match(w, /storeApi\.create\(\{ \.\.\.body, theme: d\.theme, colors: d\.colors, font: d\.font,/)
})
