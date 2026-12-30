// Dashboard assistant « Aide »: every menu page has a guide (same list as the API), questions per page,
// mounted on every dashboard page, founder « Réclamations » page, four languages in sync.
// Run: npm test  (Node ≥ 22.18 strips the types of src/lib/assistant.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import * as A from '../src/lib/assistant.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const shell = read('../src/components/layout/AppShell.tsx')
const panel = read('../src/components/layout/AssistantPanel.tsx')
const locales = ['en', 'ar', 'es'].map((l) => [l, JSON.parse(read(`../messages/ui/${l}.json`))])

test('same page list as the API guide (Sellio apps/api/src/modules/assistant/guide.ts GUIDE_PAGES)', () => {
  assert.deepEqual([...A.ASSISTANT_PAGES], ['dashboard', 'orders', 'order', 'logs', 'stock', 'returns', 'store', 'ma-boutique', 'offers', 'coupons', 'avis',
    'analytics', 'profit', 'cash', 'forecast', 'ai-coach', 'integrations', 'livraison', 'blacklist', 'credits', 'settings', 'billing',
    'clients', 'agent-ia', 'pixels', 'equipe'])
})

test('every menu page has its guide and its questions', () => {
  const hrefs = [...shell.slice(shell.indexOf('const groups'), shell.indexOf('\n  ] as {', shell.indexOf('const groups'))).matchAll(/href: '([^']+)'/g)].map((m) => m[1])
  assert.equal(hrefs.length, 26) // « Crédits » or « Facturation », one shown; « Ma boutique » builder or connected store, one shown
  for (const h of hrefs) {
    if (h === '/confirm') continue   // the team app, its own space outside the dashboard (no Aide panel there)
    const key = A.pageKeyOf(h)
    assert.ok(key, `${h} has no assistant guide: add it to ASSISTANT_PAGES and the API guide`)
    assert.equal(A.SUGGESTIONS[key].length, 3, h)
  }
  for (const k of A.ASSISTANT_PAGES) assert.equal(A.SUGGESTIONS[k].length, 3, k)
})

test('page keys: order detail, query strings, unknown pages fall back to the dashboard questions', () => {
  assert.equal(A.pageKeyOf('/orders/2b0c-1'), 'order')
  assert.equal(A.pageKeyOf('/orders?q=12'), 'orders')
  assert.equal(A.pageKeyOf('/clients/212612345678'), 'clients')
  assert.equal(A.pageKeyOf('/livraison/'), 'livraison')
  assert.equal(A.pageKeyOf('/admin'), null)
  assert.deepEqual(A.suggestionsFor('/somewhere'), A.SUGGESTIONS.dashboard)
  assert.deepEqual(A.suggestionsFor('/credits'), A.SUGGESTIONS.credits)
})

test('browser errors kept for a request: 5 at most, 300 characters each, empty ignored', () => {
  let l = []
  for (let i = 0; i < 8; i++) l = A.pushError(l, `e${i}`)
  assert.deepEqual(l, ['e3', 'e4', 'e5', 'e6', 'e7'])
  assert.equal(A.pushError([], 'x'.repeat(900))[0].length, 300)
  assert.deepEqual(A.pushError(['a'], '  '), ['a'])
  assert.deepEqual(A.pushError([], new Error('boom')), ['boom'])
})

test('order number found in a question pre-fills the request form', () => {
  assert.equal(A.orderRefIn('fin wslat commande 1234 ?'), '1234')
  assert.equal(A.orderRefIn('ma commande #3D3EEB68 est bloquée'), '3D3EEB68')
  assert.equal(A.orderRefIn('salam'), null)
})

test('panel on every dashboard page (AppShell), never on the waiting screen', () => {
  assert.match(shell, /import AssistantPanel from '\.\/AssistantPanel'/)
  assert.match(shell, /<Suspense fallback={null}><AssistantPanel \/><\/Suspense>/)
  assert.ok(!read('../src/app/en-attente/page.tsx').includes('AssistantPanel'))
})

test('panel: team button always visible in the chat, requests list, read-only promise, errors captured', () => {
  assert.match(panel, /setView\('team'\)/)
  assert.match(panel, /Parler à l’équipe Sellio/)
  assert.match(panel, /Mes demandes/)
  assert.match(panel, /L’assistant ne modifie rien dans votre compte\./)
  assert.match(panel, /addEventListener\('error'/)
  assert.match(panel, /addEventListener\('unhandledrejection'/)
  // The assistant's text is never injected as HTML.
  assert.ok(!panel.includes('dangerouslySetInnerHTML'))
  // Opened from the bell (« Votre demande a été traitée » → /dashboard?aide=demandes).
  assert.match(panel, /get\('aide'\) === 'demandes'/)
})

test('founder console: « Réclamations » page and menu entry', () => {
  assert.ok(existsSync(new URL('../src/app/admin/reclamations/page.tsx', import.meta.url)))
  assert.match(read('../src/app/admin/layout.tsx'), /href: '\/admin\/reclamations', label: 'Réclamations'/)
  const api = read('../src/lib/admin-api.ts')
  assert.match(api, /tickets: \(status\?/)
  assert.match(api, /closeTicket: \(id: string, reply: string\)/)
})

test('every text of the panel and the questions exists in English, Arabic and Spanish', () => {
  const keys = new Set([...panel.matchAll(/tx\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]))
  for (const k of A.ASSISTANT_PAGES) for (const s of A.SUGGESTIONS[k]) keys.add(s)
  for (const k of A.TICKET_KINDS) keys.add(k.label)
  for (const s of Object.values(A.TICKET_STATUS)) keys.add(s)
  for (const [l, d] of locales) for (const k of keys) assert.ok(typeof d[k] === 'string' && d[k].trim(), `${l}: ${k}`)
})
