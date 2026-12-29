// « Offres » is hidden from every merchant (founder, 29 Dec 2026): out of the menu and the guide, its address leads to
// the orders, no « Upsell » tab in Sellio Team, no « Offres » card in Analytiques. Nothing is deleted. Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as H from '../src/lib/hidden-pages.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('the hidden pages: /offers and its sub-addresses, nothing else', () => {
  assert.deepEqual([...H.HIDDEN_PAGES], ['/offers'])
  for (const p of ['/offers', '/offers/', '/offers?x=1', '/offers#a', '/offers/123']) assert.equal(H.isHiddenPage(p), true, p)
  for (const p of ['/orders', '/coupons', '/offersx', '/admin/billing/welcome-offers', '/']) assert.equal(H.isHiddenPage(p), false, p)
  assert.equal(H.OFFERS_HIDDEN, true)
  assert.equal(H.HIDDEN_PAGE_HOME, '/orders')
})

test('menu: the item stays listed (to come back in one line) but the filter drops it', () => {
  const shell = read('../src/components/layout/AppShell.tsx')
  assert.match(shell, /\{ href: '\/offers', icon: Tag, label: t\('nav\.offers'\) \}/)
  assert.match(shell, /visibleInNav\(i\.href, storeMode\) && !isHiddenPage\(i\.href\)/)
  const guide = read('../src/components/guide/GuideTour.tsx')
  assert.match(guide, /'menu-sales': \['\/orders', '\/coupons', '\/equipe'\]/)
})

test('the /offers address redirects; the page code is kept', () => {
  const page = read('../src/app/(dashboard)/offers/page.tsx')
  assert.match(page, /if \(isHiddenPage\('\/offers'\)\) redirect\(HIDDEN_PAGE_HOME\)/)
  assert.doesNotMatch(page, /'use client'/)
  const kept = read('../src/components/offers/OffersPage.tsx')
  assert.match(kept, /export default function OffersPage\(\)/)
})

test('Sellio Team: no « Upsell » tab; Analytiques: no « Offres » card', () => {
  const app = read('../src/components/confirm/ConfirmApp.tsx')
  assert.match(app, /const SEGMENTS = OFFERS_HIDDEN \? \(\['todo', 'recall'\] as const\)/)
  assert.match(app, /seg === 'upsell' && !OFFERS_HIDDEN && <UpsellTab/)
  const analytics = read('../src/app/(dashboard)/analytics/page.tsx')
  assert.match(analytics, /\{!OFFERS_HIDDEN && <div style=\{card\}>\s*<div style=\{head\}><Tag[^>]*\/> \{tx\("Offres"\)\}/)
})
