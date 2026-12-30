// Store builder first pass: 3 steps with the product first (niche → first product → name and infos), the rest
// (theme, colours, sections, messages, categories) keeps the niche's defaults and lives in the tabs.
// Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const w = read('../src/components/store/StoreWizard.tsx')

// Dec 2026: niche → style (6 looks), then the store opens in the editor (/editeur) on its first, empty product page:
// the product still comes first, now filled in on the store itself.
test('the first pass is 2 steps then the editor: niche, style, the store live on its first product page', () => {
  assert.match(w, /const FLOW = \[0, STYLE_STEP\] as const/)
  assert.doesNotMatch(w, /const STEPS = \[/)
  assert.match(w, /\{FLOW\.map\(\(at, i\) =>/)
  assert.match(w, /tx\('Étape \{0\} sur \{1\}', \[pos \+ 1, FLOW\.length \+ 1\]\)/)
  assert.match(w, /pos === FLOW\.length - 1 \? \(\s*<button type="button" onClick=\{openEditor\}/)
  assert.match(w, /router\.push\(products\.some\(\(x\) => x\.status === 'active'\) \? '\/editeur' : '\/editeur\?produit=nouveau'\)/)
  const studio = read('../src/components/store/studio/StoreStudio.tsx')
  assert.match(studio, /if \(q\.get\('produit'\) === 'nouveau' \|\| !p\.some\(\(x\) => x\.status === 'active'\)\) setPage\(\{ kind: 'product', id: null/)
})

test('a merchant coming back lands on the style step, which opens the editor', () => {
  assert.match(w, /setStep\(STYLE_STEP\)/)
})

test('the product step opens the product form; a catalogue with no category picks one in one tap', () => {
  assert.match(w, /if \(!needsCategories\) setEditing\(\{ id: null, categoryId: '' \}\)/)
  assert.match(w, /<QuickCategory profile=\{d\.profile\}/)
  const quick = read('../src/components/store/QuickCategory.tsx')
  assert.match(w, /onCreated=\{\(c\) => \{ setCategories\(\[c\]\); setEditing\(\{ id: null, categoryId: c\.id \}\) \}\}/)
  assert.match(quick, /storeApi\.createCategory\(v\)/)
  // The editor's product page asks for the first category the same way.
  assert.match(read('../src/components/store/studio/StoreStudio.tsx'), /<QuickCategory profile=\{store\.profile \?\? 'autre'\} onCreated=\{onCategory\} \/>/)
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
