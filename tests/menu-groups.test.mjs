// Menu: Tableau de bord, Ventes, Clients, Agent IA, Boutique (« Mon site » for Essentiel), Argent, Analyse, Connexions,
// Paramètres (founder's order, 19 Dec 2026); every page still listed once.
// Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const shell = read('../src/components/layout/AppShell.tsx')
const menu = shell.slice(shell.indexOf('const groups'), shell.indexOf('\n  ] as {', shell.indexOf('const groups')))
const at = (s) => { const i = menu.indexOf(s); assert.ok(i >= 0, s); return i }

test('groups and pages in the founder’s order', () => {
  const order = [
    "href: '/dashboard'",
    "title: tx('Ventes')", "href: '/orders'", "href: '/logs'", "href: '/returns'", "href: '/equipe'",
    "title: tx('Clients')", "href: '/clients'", "href: '/avis'", "href: '/blacklist'",
    "title: tx('Agent IA')", "href: '/agent-ia'",
    "title: essentiel ? tx('Mon site') : tx('Boutique')", "href: '/ma-boutique'", "href: '/store'", "href: '/stock'", "href: '/offers'", "href: '/coupons'",
    "title: tx('Argent')", "href: '/cash'", "href: '/profit'", "href: '/billing'",
    "title: tx('Analyse')", "href: '/analytics'", "href: '/forecast'", "href: '/ai-coach'",
    "title: tx('Connexions')", "href: '/integrations'", "href: '/pixels'", "href: '/livraison'",
    "href: '/settings'",
  ]
  for (let i = 1; i < order.length; i++) assert.ok(at(order[i - 1]) < at(order[i]), `${order[i - 1]} before ${order[i]}`)
  // One mode at a time: lib/store-mode.ts visibleInNav filters every group; empty groups are not drawn.
  assert.match(shell, /items: g\.items\.filter\(\(i\) => visibleInNav\(i\.href, storeMode\)\)/)
  assert.match(shell, /groups\.filter\(\(g\) => g\.items\.length > 0\)/)
})

test('every page appears once and exists', () => {
  const hrefs = [...menu.matchAll(/href: '([^']+)'/g)].map((m) => m[1])
  assert.equal(hrefs.length, 25) // « Crédits » (legacy billing) or « Facturation » (modular), one shown; /ma-boutique (Essentiel) or /store
  assert.equal(new Set(hrefs).size, 25)
  assert.match(shell, /modular \|\| frozenWallets \? \{ href: '\/billing', icon: Wallet, label: tx\('Facturation'\) \} : \{ href: '\/credits'/)
  for (const h of hrefs) assert.ok(existsSync(new URL(`../src/app/(dashboard)${h}/page.tsx`, import.meta.url)), h)
})

test('group and page names exist in en, ar and es', () => {
  for (const lang of ['en', 'ar', 'es']) {
    const d = JSON.parse(read(`../messages/ui/${lang}.json`))
    for (const k of ['Ventes', 'Clients', 'Agent IA', 'Boutique', 'Mon site', 'Argent', 'Analyse', 'Connexions', 'Analyse clients', 'Sites', 'Pixels', 'Équipe']) assert.ok(d[k], `${lang}: ${k}`)
  }
})
