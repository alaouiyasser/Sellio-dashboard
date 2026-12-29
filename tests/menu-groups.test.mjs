// Menu: Tableau de bord, Ventes, Clients, Agent IA, Boutique (« Mon site » for Essentiel), Argent, Analyse, Connexions,
// Paramètres (founder's order, 19 and 27 Dec 2026: Messages with the agent, Offres and Codes promo with the sales, Retours
// with the store); every page still listed once.
// Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { isHiddenPage } from '../src/lib/hidden-pages.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const shell = read('../src/components/layout/AppShell.tsx')
const menu = shell.slice(shell.indexOf('const groups'), shell.indexOf('\n  ] as {', shell.indexOf('const groups')))
const at = (s) => { const i = menu.indexOf(s); assert.ok(i >= 0, s); return i }

test('groups and pages in the founder’s order', () => {
  const order = [
    "href: '/dashboard'",
    "title: tx('Ventes')", "href: '/orders'", "href: '/offers'", "href: '/coupons'", "href: '/equipe'",
    "title: tx('Clients')", "href: '/clients'", "href: '/avis'", "href: '/blacklist'",
    "title: tx('Agent IA')", "href: '/agent-ia'", "href: '/logs'",
    "title: essentiel ? tx('Mon site') : tx('Boutique')", "href: '/ma-boutique'", "href: '/store'", "href: '/stock'", "href: '/returns'",
    "title: tx('Argent')", "href: '/cash'", "href: '/profit'", "href: '/billing'",
    "title: tx('Analyse')", "href: '/analytics'", "href: '/forecast'", "href: '/ai-coach'",
    "title: tx('Connexions')", "href: '/integrations'", "href: '/pixels'", "href: '/livraison'",
    "href: '/settings'",
  ]
  for (let i = 1; i < order.length; i++) assert.ok(at(order[i - 1]) < at(order[i]), `${order[i - 1]} before ${order[i]}`)
  // One mode at a time: lib/store-mode.ts visibleInNav filters every group; empty groups are not drawn.
  assert.match(shell, /items: g\.items\.filter\(\(i\) => visibleInNav\(i\.href, storeMode\) && !isHiddenPage\(i\.href\)\)/)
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

test('the guided tour lists each page under the group the menu puts it in, in every language', () => {
  const tour = read('../src/components/guide/GuideTour.tsx')
  const texts = read('../src/lib/guide-texts.ts')
  // A page hidden from every merchant (lib/hidden-pages.ts) is in no menu, so in no step of the tour.
  const group = (guide) => { const from = at(`guide: '${guide}'`); const end = menu.indexOf('    ] },', from); return [...menu.slice(from, end).matchAll(/href: '([^']+)'/g)].map((m) => m[1]).filter((h) => !isHiddenPage(h)) }
  const steps = { 'menu-sales': ['nav-sales'], 'menu-clients': ['nav-clients', 'nav-agent'], 'menu-store': ['nav-store'] }
  for (const [step, guides] of Object.entries(steps)) {
    const listed = [...tour.match(new RegExp(`'${step}': \\[([^\\]]+)\\]`))[1].matchAll(/'([^']+)'/g)].map((m) => m[1])
    assert.deepEqual([...listed].sort(), guides.flatMap(group).sort(), step)
    for (const h of listed) assert.equal(texts.split(`'${step}.${h}':`).length - 1, 4, `${step}.${h}`)
  }
})
