// Store builder first pass: 3 steps with the product first (niche → first product → name and infos), the rest
// (theme, colours, sections, messages, categories) keeps the niche's defaults and lives in the tabs.
// Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const w = read('../src/components/store/StoreWizard.tsx')

test('the first pass is 3 steps: niche, first product, brand and infos', () => {
  assert.match(w, /const FLOW = \[0, PRODUCTS, 4\] as const/)
  assert.doesNotMatch(w, /const STEPS = \[/)
  assert.match(w, /\{FLOW\.map\(\(at, i\) =>/)
  assert.match(w, /tx\('Étape \{0\} sur \{1\}', \[pos \+ 1, FLOW\.length\]\)/)
  assert.match(w, /pos === FLOW\.length - 1 \? \(\s*<button type="button" onClick=\{finish\}/)
})

test('a merchant coming back lands on the product step until a product is online', () => {
  assert.match(w, /setStep\(p\.some\(\(x\) => x\.status === 'active'\) \? 4 : PRODUCTS\)/)
})

test('the product step opens the product form; a catalogue with no category picks one in one tap', () => {
  assert.match(w, /if \(!needsCategories\) setEditing\(\{ id: null, categoryId: '' \}\)/)
  assert.match(w, /<QuickCategory profile=\{d\.profile\}/)
  assert.match(w, /onCreated=\{\(c\) => \{ setCategories\(\[c\]\); setEditing\(\{ id: null, categoryId: c\.id \}\) \}\}/)
  assert.match(w, /storeApi\.createCategory\(v\)/)
  // No more forced detour through a categories step.
  assert.doesNotMatch(w, /Créez d’abord au moins une catégorie'\)\)/)
})

test('new strings exist in en, ar and es', () => {
  const keys = ['Votre premier produit', 'Marque et infos', 'Autre catégorie…', 'Nom de la catégorie', 'Créer et ajouter un produit',
    'Organiser toutes mes catégories', 'Dans quelle catégorie rangez-vous ce produit ? Vos clients la verront dans le menu de la boutique.',
    'Thème, couleurs et sections sont déjà choisis pour votre niche : vous pourrez tout changer ensuite dans Apparence.']
  for (const lang of ['en', 'ar', 'es']) {
    const d = JSON.parse(read(`../messages/ui/${lang}.json`))
    for (const k of keys) assert.ok(d[k], `${lang}: ${k}`)
  }
})
