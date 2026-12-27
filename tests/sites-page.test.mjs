// « Sites » opens straight on the platforms (founder, 27 Dec 2026: merchants are asked enough at the sign-up).
// Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const url = (p) => new URL(`../src/${p}`, import.meta.url)
const read = (p) => readFileSync(url(p), 'utf8')

test('no question before connecting a website, whatever the setup flag says', () => {
  const page = read('components/integrations/IntegrationsPage.tsx')
  const sites = page.slice(page.indexOf('function Sites()'), page.indexOf('function Livraison()'))
  assert.match(sites, /<IntegrationsManager scope="stores" \/>/)
  assert.doesNotMatch(sites, /WizardOnboarding|onboarding_completed/)
  const wizard = read('components/onboarding/WizardOnboarding.tsx')
  assert.doesNotMatch(wizard, /acquisition_source|monthly_volume|niche|connu Sellio|storeType/)
  assert.match(wizard, /onboarding_completed: true/) // /livraison still ends its own setup
})

test('nothing connected: one card per platform, framed by the guided tour', () => {
  const m = read('components/integrations/IntegrationsManager.tsx')
  assert.match(m, /!connected\('ecommerce'\)\.length && available\('ecommerce'\)\.length > 0 && \(\s*<SitePicker/)
  assert.match(read('components/integrations/SitePicker.tsx'), /data-guide="connect-site"/)
  assert.match(read('lib/guide.ts'), /id: 'site', path: '\/integrations', targets: \[\['connect-site'\], \['connect'\]\]/)
})

test('a merchant who left from the old questionnaire comes back on « Sites »', () => {
  assert.ok(!existsSync(url('app/(dashboard)/onboarding/page.tsx')))
  assert.match(readFileSync(new URL('../next.config.ts', import.meta.url), 'utf8'), /source: '\/onboarding', destination: '\/integrations', permanent: false/)
  assert.doesNotMatch(read('components/integrations/StoreOneClick.tsx') + read('components/integrations/IntegrationsManager.tsx'), /'onboarding'/)
})

test('the texts of the page and the answers of the platforms exist in en, ar and es', () => {
  const keys = ['Choisissez la plateforme de votre boutique', 'Connecter', 'Connexion annulée', 'Session expirée, recommencez la connexion',
    'Autorisation reçue, Sellio configure votre boutique…', 'Boutique {0} connectée', 'Connexion de la boutique échouée', 'Connexion impossible',
    ...[...read('components/integrations/SitePicker.tsx').matchAll(/-(?:oauth|auth)': '([^']+)'/g)].map((x) => x[1])]
  assert.equal(keys.length, 11)
  for (const lang of ['en', 'ar', 'es']) {
    const d = JSON.parse(readFileSync(new URL(`../messages/ui/${lang}.json`, import.meta.url), 'utf8'))
    for (const k of keys) assert.ok(d[k], `${lang}: ${k}`)
  }
})
