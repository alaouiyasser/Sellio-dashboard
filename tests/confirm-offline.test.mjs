// Sellio Team without network (week 2): the last list and the sheets stay on the phone, decisions wait and go out.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import * as O from '../src/lib/confirm-offline.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('isOffline: a failed fetch or no network; an API answer is not offline', () => {
  assert.equal(O.isOffline(new TypeError('Failed to fetch'), true), true)
  assert.equal(O.isOffline(new Error('Commande déjà traitée'), true), false)
  assert.equal(O.isOffline(new Error('anything'), false), true)
})

test('outbox keeps one decision per order, the newest', () => {
  const a = { key: 'a', orderId: 'o1', name: 'A', body: { action: 'confirm' }, at: 1, tries: 0 }
  const b = { key: 'b', orderId: 'o2', name: 'B', body: { action: 'cancel' }, at: 2, tries: 0 }
  const a2 = { ...a, key: 'a2', body: { action: 'cancel' }, at: 3 }
  assert.deepEqual(O.addToOutbox(O.addToOutbox([a], b), a2).map((i) => i.key), ['b', 'a2'])
})

test('sheets: the newest 40 within two days', () => {
  const now = 10 * 86_400_000
  const s = {}
  for (let i = 0; i < 50; i++) s[`o${i}`] = { d: { id: `o${i}` }, at: now - i * 1000 }
  s.old = { d: { id: 'old' }, at: now - 3 * 86_400_000 }
  const p = O.pruneSheets(s, now)
  assert.equal(Object.keys(p).length, O.SHEETS_MAX)
  assert.ok(p.o0 && !p.o49 && !p.old)
})

test('the app falls back to the kept list, sends the outbox when the network is back and clears all at logout', () => {
  const app = read('../src/components/confirm/ConfirmApp.tsx')
  assert.match(app, /offlineStore\.saveQueue\(d\)/)
  assert.match(app, /if \(isOffline\(e\)\) \{\s*const snap = offlineStore\.queue\(\)/)
  assert.match(app, /window\.addEventListener\('online', onOnline\)/)
  assert.match(app, /addToOutbox\(offlineStore\.outbox\(\)/)
  assert.match(app, /if \(isOffline\(e\)\) \{\s*left = left\.map/)       // network again: stop, keep the rest
  assert.match(app, /offlineStore\.clear\(\)/)
  assert.match(app, /new Set\(typeof window === 'undefined' \? \[\] : offlineStore\.outbox\(\)\.map\(\(i\) => i\.orderId\)\)/)
  const call = read('../src/components/confirm/CallScreen.tsx')
  assert.match(call, /offlineStore\.saveSheet\(d\)/)
  assert.match(call, /const kept = isOffline\(e\) \? offlineStore\.sheet\(orderId\) : null/)
})

test('the worker opens /confirm without network from the last visit, network first', async () => {
  const src = read('../public/confirm-sw.js')
  const listeners = {}
  const store = { pages: new Map(), assets: new Map(), shell: new Map() }
  const caches = {
    open: async (name) => {
      const m = name.includes('pages') ? store.pages : name.includes('assets') ? store.assets : store.shell
      return { put: async (k, v) => { m.set(typeof k === 'string' ? k : k.url, v) }, addAll: async () => {}, keys: async () => [...m.keys()].map((url) => ({ url })), delete: async (k) => m.delete(k.url) }
    },
    match: async (k, opts) => {
      const key = typeof k === 'string' ? k : k.url
      if (opts?.cacheName) return (opts.cacheName.includes('pages') ? store.pages : store.assets).get(key)
      return store.assets.get(key) ?? store.pages.get(key) ?? store.shell.get(key) ?? (key === '/offline.html' ? 'OFFLINE' : undefined)
    },
    keys: async () => [], delete: async () => true,
  }
  let online = true
  const fetch = async (req) => { if (!online) throw new TypeError('Failed to fetch'); return { ok: true, redirected: false, clone() { return 'PAGE' }, body: 'PAGE' } }
  const self = { addEventListener: (t, fn) => { listeners[t] = fn }, location: { origin: 'https://app.test' }, registration: {}, clients: {}, skipWaiting() {} }
  vm.runInNewContext(src, { self, caches, fetch, URL, console })
  const nav = async (path) => {
    let res; const waits = []
    listeners.fetch({ request: { method: 'GET', url: `https://app.test${path}`, mode: 'navigate' }, respondWith: (p) => { res = p }, waitUntil: (p) => waits.push(p) })
    const r = await res; await Promise.all(waits); return r
  }
  const first = await nav('/confirm')
  assert.equal(first.body, 'PAGE')
  assert.equal(store.pages.get('/confirm'), 'PAGE')
  online = false
  assert.equal(await nav('/confirm'), 'PAGE')
  assert.equal(await nav('/confirm/login'), 'OFFLINE')
})
