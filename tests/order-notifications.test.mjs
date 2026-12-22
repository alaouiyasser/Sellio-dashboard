// Merchant order notifications: service worker push handling, "cash" sound rule, four languages in sync.
// Run: npm test  (node --test; Node ≥ 22.18 strips the types of src/lib/cash-sound.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { shouldRing } from '../src/lib/cash-sound.ts'

// ─── Service worker in a sandbox ────────────────────────────────────────────────────────────
function loadSw({ fetchImpl, showFails = 0 } = {}) {
  const listeners = {}
  const shown = []
  const opened = []
  let fails = showFails
  const self = {
    addEventListener: (type, fn) => { listeners[type] = fn },
    registration: {
      showNotification: async (title, options) => {
        if (fails > 0) { fails--; throw new Error('show failed') }
        shown.push({ title, options })
      },
      pushManager: { getSubscription: async () => ({ endpoint: 'https://push.example/founder' }) },
    },
    clients: { matchAll: async () => [], openWindow: async (u) => { opened.push(u) } },
    skipWaiting: () => {},
  }
  const ctx = { self, caches: { open: async () => ({ addAll: async () => {} }), keys: async () => [], match: async () => null }, fetch: fetchImpl ?? (async () => { throw new Error('offline') }), console }
  vm.runInNewContext(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), ctx)
  async function push(data) {
    let p
    listeners.push({ data, waitUntil: (x) => { p = x } })
    await p
  }
  async function click(link) {
    let p
    listeners.notificationclick({ notification: { close() {}, data: { link } }, waitUntil: (x) => { p = x } })
    await p
  }
  return { push, click, shown, opened }
}
const payload = (obj) => ({ json: () => (typeof obj === 'string' ? JSON.parse(obj) : obj) })

test('sw: merchant payload → notification with its title, body, tag and link', async () => {
  const sw = loadSw()
  await sw.push(payload({ kind: 'merchant', title: 'Commande livrée : 349 DH', body: 'Commande #1042', link: '/orders/abc', tag: 'order-abc-delivered' }))
  assert.equal(sw.shown.length, 1)
  assert.equal(sw.shown[0].title, 'Commande livrée : 349 DH')
  assert.equal(sw.shown[0].options.body, 'Commande #1042')
  assert.equal(sw.shown[0].options.tag, 'order-abc-delivered')
  assert.deepEqual({ ...sw.shown[0].options.data }, { link: '/orders/abc' })
  assert.equal('vibrate' in sw.shown[0].options, false)
})

test('sw: only same-origin relative links are kept from the payload', async () => {
  for (const bad of ['https://evil.com/x', '//evil.com', 'javascript:alert(1)', 42]) {
    const sw = loadSw()
    await sw.push(payload({ title: 'x', link: bad }))
    assert.equal(sw.shown[0].options.data.link, '/orders', String(bad))
  }
})

test('sw: unreadable payload still shows a notification', async () => {
  const sw = loadSw()
  await sw.push(payload('not json{'))
  assert.equal(sw.shown.length, 1)
  assert.equal(sw.shown[0].title, 'Sellio')
})

test('sw: showNotification failing once → a fallback notification is still shown', async () => {
  const sw = loadSw({ showFails: 1 })
  await sw.push(payload({ title: 'x' }))
  assert.equal(sw.shown.length, 1)
  assert.equal(sw.shown[0].title, 'Sellio')
})

test('sw: empty push = founder flow unchanged (asks /api/push/latest)', async () => {
  const calls = []
  const sw = loadSw({ fetchImpl: async (url, init) => { calls.push([url, JSON.parse(init.body)]); return { ok: true, json: async () => ({ title: 'Rapport', body: 'b', link: '/admin/ops' }) } } })
  await sw.push(null)
  assert.deepEqual(calls, [['/api/push/latest', { endpoint: 'https://push.example/founder' }]])
  assert.equal(sw.shown[0].title, 'Rapport')
  assert.equal(sw.shown[0].options.data.link, '/admin/ops')
})

test('sw: empty push with the API down → founder generic notification, never silent', async () => {
  const sw = loadSw()
  await sw.push(null)
  assert.equal(sw.shown.length, 1)
  assert.equal(sw.shown[0].options.data.link, '/admin/ops')
})

test('sw: click opens only relative links', async () => {
  const sw = loadSw()
  await sw.click('/orders/abc')
  await sw.click('https://evil.com')
  assert.deepEqual(sw.opened, ['/orders/abc', '/dashboard'])
})

test('sw: takes over at once (skipWaiting even if caching fails, clients.claim, old caches deleted)', async () => {
  const listeners = {}
  const calls = []
  const deleted = []
  const self = {
    addEventListener: (t, fn) => { listeners[t] = fn },
    skipWaiting: () => { calls.push('skipWaiting') },
    clients: { claim: () => { calls.push('claim') } },
    registration: {},
  }
  const caches = {
    open: async () => ({ addAll: async () => { throw new Error('offline.html 404') } }),
    keys: async () => ['sellio-shell-v1', 'sellio-shell-v2', 'sellio-shell-v3', 'sellio-confirm-v2'],
    delete: async (k) => { deleted.push(k) },
  }
  vm.runInNewContext(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), { self, caches, console })
  let p
  listeners.install({ waitUntil: (x) => { p = x } }); await p
  listeners.activate({ waitUntil: (x) => { p = x } }); await p
  assert.deepEqual(calls, ['skipWaiting', 'claim'])
  assert.deepEqual(deleted, ['sellio-shell-v1', 'sellio-shell-v2'])   // never the Confirm app's cache
})

// ─── Cash sound ─────────────────────────────────────────────────────────────────────────────
test('cash sound: never on first load, only for newer delivered items', () => {
  const list = [{ id: 5, event: 'delivered' }, { id: 4, event: 'confirmed' }]
  assert.equal(shouldRing(null, list), false)                                 // page just opened
  assert.equal(shouldRing(5, list), false)                                    // nothing new
  assert.equal(shouldRing(4, list), true)                                     // id 5 delivered is new
  assert.equal(shouldRing(3, [{ id: 4, event: 'confirmed' }]), false)          // new but not delivered
  assert.equal(shouldRing(3, [{ id: 4 }]), false)                             // old rows (no event)
})

// ─── Four languages ─────────────────────────────────────────────────────────────────────────
test('notifications tab + bell: every French string exists in EN / AR / ES', () => {
  const keys = new Set()
  for (const f of ['../src/components/settings/NotificationsTab.tsx', '../src/components/layout/NotificationBell.tsx']) {
    const src = readFileSync(new URL(f, import.meta.url), 'utf8')
    for (const m of src.matchAll(/tx\((['"])((?:(?!\1).)*)\1/g)) keys.add(m[2])
  }
  assert.ok(keys.size > 25)
  for (const lang of ['en', 'ar', 'es']) {
    const dict = JSON.parse(readFileSync(new URL(`../messages/ui/${lang}.json`, import.meta.url), 'utf8'))
    for (const k of keys) {
      assert.ok(typeof dict[k] === 'string' && dict[k].trim() !== '', `${lang}: ${k}`)
      assert.doesNotMatch(dict[k], /\p{Extended_Pictographic}/u, `${lang}: ${k}`)
      const ph = (s) => [...s.matchAll(/\{\d+\}/g)].map((x) => x[0]).sort().join()
      assert.equal(ph(dict[k]), ph(k), `${lang} placeholders: ${k}`)
    }
  }
})
