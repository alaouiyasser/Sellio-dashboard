// « Démarrer avec Sellio » card: when it shows, the hide key, step copy and links, the store shortcuts,
// the pages that host it, and the four languages in sync.
// Run: npm test  (node --test; Node ≥ 22.18 strips the types of src/lib/checklist.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import * as C from '../src/lib/checklist.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const steps = (pairs) => pairs.map(([id, state]) => ({ id, state }))
const list = (over = {}) => ({
  path: 'store', done: 2, total: 6, complete: false, next: 'carrier', storeSlug: 'ma-boutique', site: null,
  steps: steps([['store', 'done'], ['product', 'done'], ['carrier', 'todo'], ['online', 'todo'], ['share', 'todo'], ['first_order', 'todo']]),
  ...over,
})

test('shown on Accueil while incomplete; never once complete, hidden or not loaded', () => {
  assert.equal(C.showChecklist(list(), 'dashboard', false), true)
  assert.equal(C.showChecklist(list({ complete: true }), 'dashboard', false), false)
  assert.equal(C.showChecklist(list(), 'dashboard', true), false)
  assert.equal(C.showChecklist(null, 'dashboard', false), false)
})

test('on Commandes only until the first real order (an active merchant keeps his list as it was)', () => {
  assert.equal(C.showChecklist(list(), 'orders', false), true)
  const withOrder = list({ steps: steps([['site', 'done'], ['carrier', 'todo'], ['first_order', 'done']]), path: 'site' })
  assert.equal(C.showChecklist(withOrder, 'orders', false), false)
  assert.equal(C.showChecklist(withOrder, 'dashboard', false), true)
})

test('« Masquer » is per account, keeps other accounts, and stays short', () => {
  assert.equal(C.isHidden(null, 't1'), false)
  const raw = C.withHidden(C.withHidden('', 't1'), 't2')
  assert.equal(C.isHidden(raw, 't1'), true)
  assert.equal(C.isHidden(raw, 't2'), true)
  assert.equal(C.isHidden(raw, 't3'), false)
  assert.equal(C.withHidden(raw, 't1'), raw) // no duplicate
  let big = ''
  for (let i = 0; i < 30; i++) big = C.withHidden(big, `t${i}`)
  assert.equal(big.split(',').length, 20)
  assert.equal(C.isHidden(big, 't29'), true)
})

test('every step the API can send has a title, a hint, and an action that opens a real page', () => {
  for (const id of ['store', 'product', 'carrier', 'online', 'share', 'site', 'first_order']) {
    const s = C.STEP_COPY[id]
    assert.ok(s && s.title && s.hint, id)
    if (s.action) {
      const path = s.action.href.split('?')[0]
      assert.ok(existsSync(new URL(`../src/app/(dashboard)${path}/page.tsx`, import.meta.url)), s.action.href)
    }
  }
  assert.equal(C.STEP_COPY.share.action, null)        // copy + WhatsApp buttons instead
  assert.equal(C.STEP_COPY.first_order.action, null)  // nothing to open: it comes from the clients
  for (const o of C.CHOOSE_OPTIONS) assert.ok(existsSync(new URL(`../src/app/(dashboard)${o.href}/page.tsx`, import.meta.url)), o.href)
})

test('WhatsApp share link carries the store address, encoded', () => {
  const u = C.whatsappShareUrl('Découvrez ma boutique : https://x.sellio.ma/a?b=1&c')
  assert.ok(u.startsWith('https://wa.me/?text='))
  assert.equal(decodeURIComponent(u.slice('https://wa.me/?text='.length)), 'Découvrez ma boutique : https://x.sellio.ma/a?b=1&c')
  assert.ok(C.SHARE_MESSAGE.includes('{0}'))
})

test('store shortcuts: ?ouvrir=produits and ?ouvrir=en-ligne are handled once, in the management space', () => {
  const w = read('../src/components/store/StoreWizard.tsx')
  assert.match(w, /get\('ouvrir'\)/)
  assert.match(w, /open === 'produits'\) setTab\('products'\)/)
  assert.match(w, /open === 'en-ligne'\) goLive\(\)/)
  assert.match(w, /history\.replaceState/)
  assert.ok(C.STEP_COPY.product.action.href.endsWith('?ouvrir=produits'))
  assert.ok(C.STEP_COPY.online.action.href.endsWith('?ouvrir=en-ligne'))
})

test('card sits on Accueil and Commandes, calls the tenant-scoped API, renders nothing on error', () => {
  assert.match(read('../src/app/(dashboard)/dashboard/page.tsx'), /<StartChecklist where="dashboard" \/>/)
  assert.match(read('../src/app/(dashboard)/orders/page.tsx'), /<StartChecklist where="orders" \/>/)
  assert.match(read('../src/lib/checklist-api.ts'), /\/api\/onboarding\/checklist`/)
  const card = read('../src/components/onboarding/StartChecklist.tsx')
  assert.match(card, /\.catch\(\(\) => \{/)
  assert.match(card, /useState\(true\)/) // hidden until localStorage is read
})

test('every French string of the card exists in en, ar and es, with the same placeholders', () => {
  const card = read('../src/components/onboarding/StartChecklist.tsx')
  const keys = new Set([...card.matchAll(/tx\('([^']+)'/g)].map((m) => m[1]))
  for (const s of Object.values(C.STEP_COPY)) { keys.add(s.title); keys.add(s.hint); if (s.action) keys.add(s.action.label) }
  for (const o of C.CHOOSE_OPTIONS) { keys.add(o.title); keys.add(o.hint) }
  keys.add(C.PENDING_HINT); keys.add(C.SHARE_MESSAGE)
  const ph = (s) => [...s.matchAll(/\{\d+\}/g)].map((m) => m[0]).sort().join()
  for (const lang of ['en', 'ar', 'es']) {
    const d = JSON.parse(read(`../messages/ui/${lang}.json`))
    for (const k of keys) {
      assert.ok(typeof d[k] === 'string' && d[k].length > 0, `${lang}: ${k}`)
      assert.equal(ph(d[k]), ph(k), `${lang} placeholders: ${k}`)
    }
  }
})
