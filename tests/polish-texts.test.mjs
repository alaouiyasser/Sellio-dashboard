// Leftover texts: accents, French source strings, and translations (Dec 2026 UX review, fix 7).
// Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('no unaccented French left in the setup assistant, the home subtitle and the error page', () => {
  const w = read('../src/components/onboarding/WizardOnboarding.tsx')
  for (const bad of ['connectee', 'autorisee', 'echouee', 'configuree']) assert.ok(!w.includes(bad), bad)
  assert.ok(!read('../src/app/(dashboard)/dashboard/page.tsx').includes('Business overview'))
  assert.ok(!read('../src/app/global-error.tsx').includes('reessayer'))
})

test('the new strings exist in en, ar and es with the same placeholders', () => {
  const keys = ['Boutique WooCommerce autorisée', 'Boutique {0} connectée', 'Connexion de la boutique échouée', 'Boutique connectée',
    'Livraison configurée', 'Vue d’ensemble de votre activité']
  for (const lang of ['en', 'ar', 'es']) {
    const d = JSON.parse(read(`../messages/ui/${lang}.json`))
    for (const k of keys) {
      assert.ok(d[k], `${lang}: ${k}`)
      assert.equal(d[k].includes('{0}'), k.includes('{0}'), `${lang}: ${k}`)
    }
  }
})
