// Menu: 4 groups instead of 19 flat items; every page still listed once.
// Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const shell = read('../src/components/layout/AppShell.tsx')

test('groups in order: daily work, Boutique (« Mon site » for Essentiel), Chiffres, Réglages', () => {
  const at = (s) => shell.indexOf(s)
  const store = "title: essentiel ? tx('Mon site') : tx('Boutique')"
  assert.ok(at("title: null") < at(store))
  assert.ok(at(store) < at("title: tx('Chiffres')"))
  assert.ok(at("title: tx('Chiffres')") < at("title: tx('Réglages')"))
  // Ma boutique (connected store for Essentiel, the builder otherwise) opens its group, right after the daily pages.
  assert.ok(at(store) < at("href: '/ma-boutique'") && at("href: '/ma-boutique'") < at("href: '/store'") && at("href: '/store'") < at("href: '/offers'"))
  // One mode at a time: lib/store-mode.ts visibleInNav filters every group.
  assert.match(shell, /items: g\.items\.filter\(\(i\) => visibleInNav\(i\.href, storeMode\)\)/)
})

test('every page appears once and exists', () => {
  const hrefs = [...shell.slice(shell.indexOf('const groups'), shell.indexOf('\n  ] as {', shell.indexOf('const groups'))).matchAll(/href: '([^']+)'/g)].map((m) => m[1])
  assert.equal(hrefs.length, 21) // « Crédits » (legacy billing) or « Facturation » (modular), one shown; /ma-boutique (Essentiel) or /store
  assert.equal(new Set(hrefs).size, 21)
  assert.match(shell, /modular \|\| frozenWallets \? \{ href: '\/billing', icon: Wallet, label: tx\('Facturation'\) \} : \{ href: '\/credits'/)
  for (const h of hrefs) assert.ok(existsSync(new URL(`../src/app/(dashboard)${h}/page.tsx`, import.meta.url)), h)
})

test('group names exist in en, ar and es', () => {
  for (const lang of ['en', 'ar', 'es']) {
    const d = JSON.parse(read(`../messages/ui/${lang}.json`))
    for (const k of ['Boutique', 'Mon site', 'Chiffres', 'Réglages']) assert.ok(d[k], `${lang}: ${k}`)
  }
})
