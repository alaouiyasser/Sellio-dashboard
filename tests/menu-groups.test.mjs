// Menu: 4 groups instead of 19 flat items; every page still listed once.
// Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const shell = read('../src/components/layout/AppShell.tsx')

test('groups in order: daily work, Boutique, Chiffres, Réglages', () => {
  const at = (s) => shell.indexOf(s)
  assert.ok(at("title: null") < at("title: tx('Boutique')"))
  assert.ok(at("title: tx('Boutique')") < at("title: tx('Chiffres')"))
  assert.ok(at("title: tx('Chiffres')") < at("title: tx('Réglages')"))
  // Ma boutique opens its group, right after the daily pages.
  assert.ok(at("title: tx('Boutique')") < at("href: '/store'") && at("href: '/store'") < at("href: '/offers'"))
})

test('every page appears once and exists', () => {
  const hrefs = [...shell.slice(shell.indexOf('const groups'), shell.indexOf('\n  ]\n', shell.indexOf('const groups'))).matchAll(/href: '([^']+)'/g)].map((m) => m[1])
  assert.equal(hrefs.length, 20) // « Crédits » (legacy billing) or « Facturation » (modular), one shown
  assert.equal(new Set(hrefs).size, 20)
  assert.match(shell, /modular \|\| frozenWallets \? \{ href: '\/billing', icon: Wallet, label: tx\('Facturation'\) \} : \{ href: '\/credits'/)
  for (const h of hrefs) assert.ok(existsSync(new URL(`../src/app/(dashboard)${h}/page.tsx`, import.meta.url)), h)
})

test('group names exist in en, ar and es', () => {
  for (const lang of ['en', 'ar', 'es']) {
    const d = JSON.parse(read(`../messages/ui/${lang}.json`))
    for (const k of ['Boutique', 'Chiffres', 'Réglages']) assert.ok(d[k], `${lang}: ${k}`)
  }
})
