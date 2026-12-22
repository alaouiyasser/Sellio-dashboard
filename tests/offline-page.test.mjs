// The page the service workers show when a page of the app cannot be loaded (public/offline.html).
// Run: npm test. The page's script runs in a small fake browser (vm), so every case is checked without a network.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const html = read('../public/offline.html')
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1]

/** Runs the page's script. `net` answers the two checks: { app: 'ok' | 404 | 'fail', api: 'ok' | 'fail' }. */
function page({ lang = null, theme = null, online = true, net = { app: 'fail', api: 'fail' }, path = '/orders' } = {}) {
  const els = {}
  const node = (id) => (els[id] ??= {
    id, textContent: '', disabled: false, style: {}, attrs: {}, listeners: {},
    setAttribute(k, v) { this.attrs[k] = String(v) }, getAttribute(k) { return this.attrs[k] },
    addEventListener(t, fn) { this.listeners[t] = fn },
  })
  const rootAttrs = {}
  const docListeners = {}
  const winListeners = {}
  const timers = []
  const calls = { fetch: [], reload: 0, replace: [] }
  const store = { 'sellio-lang': lang, 'sellio-theme-choice': theme }
  const navigator = { onLine: online }
  const document = {
    documentElement: { lang: '', dir: '', setAttribute: (k, v) => { rootAttrs[k] = v } },
    title: '',
    visibilityState: 'visible',
    getElementById: node,
    querySelector: (s) => (s === 'main' ? node('main') : s.startsWith('meta') ? node('meta') : null),
    addEventListener: (t, fn) => { docListeners[t] = fn },
  }
  const fetch = (url, init) => {
    calls.fetch.push({ url, init })
    const r = url.startsWith('/manifest.webmanifest') ? net.app : net.api
    if (r === 'fail') return Promise.reject(new TypeError('Failed to fetch'))
    return Promise.resolve({ ok: r === 'ok', status: r === 'ok' ? 200 : r })
  }
  const ctx = {
    document, navigator, fetch, console, Date, String, Math,
    AbortController: class { constructor() { this.signal = {} } abort() {} },
    localStorage: { getItem: (k) => store[k] ?? null },
    location: { pathname: path, reload: () => { calls.reload++ }, replace: (u) => { calls.replace.push(u) } },
    window: { addEventListener: (t, fn) => { winListeners[t] = fn } },
    setTimeout: (fn, ms) => { const t = { fn, ms, done: false }; timers.push(t); return t },
    clearTimeout: (t) => { if (t) t.done = true },
    setInterval: () => ({}), clearInterval: () => {},
  }
  vm.runInNewContext(script, ctx)
  const flush = () => new Promise((r) => setImmediate(r))
  /** Lets the checks answer, then runs the short timers (spinner, « back » pause), never the long retry ones. */
  const settle = async () => {
    for (let i = 0; i < 10; i++) {
      await flush()
      const t = timers.find((x) => !x.done && x.ms <= 600)
      if (t) { t.done = true; t.fn() }
    }
  }
  const nextRetry = () => timers.filter((x) => !x.done && x.ms >= 5000).map((x) => x.ms)
  const runRetry = async () => { const t = timers.find((x) => !x.done && x.ms >= 5000); t.done = true; t.fn(); await settle() }
  return {
    els, rootAttrs, calls, navigator, docListeners, winListeners, settle, nextRetry, runRetry,
    get state() { return els.main.attrs['data-state'] },
    get title() { return els.title.textContent },
    get text() { return els.text.textContent },
    get status() { return els['status-text'].textContent },
    get button() { return els['retry-label'].textContent },
    click: () => els.retry.listeners.click(),
  }
}

test('no Darija, no external resource besides the one check: the page works with no network', () => {
  assert.doesNotMatch(html, /ما كاينش|الكونيكسيون|وعاود/)
  assert.doesNotMatch(html, /<(img|link|script)[^>]+(src|href)=/i)
  const urls = [...html.matchAll(/https?:\/\/[^\s'"<>)]+/g)].map((m) => m[0])
  assert.deepEqual([...new Set(urls)], ['https://sellio-production-ccf6.up.railway.app/health'])
  // That host is the API the dashboard already uses (next.config.ts rewrites).
  assert.match(read('../next.config.ts'), /https:\/\/sellio-production-ccf6\.up\.railway\.app/)
})

test('same logo as the dashboard (Wordmark paths)', () => {
  const src = read('../src/components/layout/wordmark-paths.ts')
  const str = (n) => src.match(new RegExp(`export const ${n} = '([^']+)'`))[1]
  assert.ok(html.includes(`d="${str('WORDMARK_LETTERS')}"`))
  assert.ok(html.includes(`d="${str('WORDMARK_GEAR')}"`))
  assert.ok(html.includes(`stroke="${str('WORDMARK_GOLD')}"`))
})

test('the four languages have the same texts', () => {
  const keys = (code) => Object.keys(vm.runInNewContext(`(${script.match(/var T = (\{[\s\S]*?\n {2}\})\n/)[1]})`)[code]).sort()
  for (const l of ['en', 'ar', 'es']) assert.deepEqual(keys(l), keys('fr'), l)
})

test('no internet: says so, waits for the network, reloads by itself when it comes back', async () => {
  const p = page({ online: false })
  assert.equal(p.state, 'offline')
  await p.settle()
  assert.equal(p.state, 'offline')
  assert.equal(p.title, 'Pas de connexion internet')
  assert.match(p.text, /Wi-Fi ou vos données mobiles/)
  assert.equal(p.status, 'Reconnexion automatique dès le retour du réseau')
  assert.equal(p.calls.fetch.length, 0)            // offline device: no useless request
  assert.deepEqual(p.nextRetry(), [])              // and no polling: the « online » event retries
  assert.equal(p.els.note.textContent, 'Rien n’est perdu : vos commandes continuent d’arriver sur Sellio pendant la coupure.')
})

test('device says online but nothing answers (Wi-Fi without internet): no internet, retries on a timer', async () => {
  const p = page({ online: true, net: { app: 'fail', api: 'fail' } })
  assert.equal(p.state, 'checking')
  await p.settle()
  assert.equal(p.state, 'offline')
  assert.deepEqual(p.calls.fetch.map((c) => c.url.split('?')[0]), ['/manifest.webmanifest', 'https://sellio-production-ccf6.up.railway.app/health'])
  assert.equal(p.calls.fetch[0].init.cache, 'no-store')
  assert.equal(p.calls.fetch[1].init.mode, 'no-cors')
  assert.equal(p.calls.fetch[1].init.credentials, 'omit')
  assert.match(p.status, /^Nouvelle tentative dans 5 s$/)
  assert.deepEqual(p.nextRetry(), [5000])
  await p.runRetry()
  assert.deepEqual(p.nextRetry(), [10000])          // backs off: 5, 10, 20, 30, 30…
  await p.runRetry(); await p.runRetry(); await p.runRetry()
  assert.deepEqual(p.nextRetry(), [30000])
})

test('internet works but Sellio does not answer: honest message, never blames the merchant’s connection', async () => {
  const p = page({ net: { app: 'fail', api: 'ok' } })
  await p.settle()
  assert.equal(p.state, 'server')
  assert.equal(p.title, 'Sellio est momentanément indisponible')
  assert.match(p.text, /Votre connexion fonctionne/)
  assert.equal(p.els.note.textContent, 'Aucune action n’est nécessaire de votre côté.')
  const q = page({ net: { app: 503, api: 'fail' } })   // the app answers with an error: Sellio, not the internet
  await q.settle()
  assert.equal(q.state, 'server')
})

test('Réessayer: spinner while checking, « still » message when nothing changed, reload when it works', async () => {
  const net = { app: 'fail', api: 'fail' }
  const p = page({ net })
  await p.settle()
  p.click()
  assert.equal(p.els.retry.disabled, true)
  assert.equal(p.els.retry.attrs['aria-busy'], 'true')
  assert.equal(p.button, 'Vérification…')
  await p.settle()
  assert.equal(p.button, 'Réessayer')
  assert.equal(p.els.retry.disabled, false)
  assert.equal(p.status, 'Toujours pas de connexion. Nous continuons d’essayer.')
  net.app = 'ok'
  p.click()
  await p.settle()
  assert.equal(p.state, 'back')
  assert.equal(p.title, 'Connexion rétablie')
  assert.equal(p.calls.reload, 1)
  assert.match(html, /\[data-state="back"\] \.btn\{display:none\}/)   // no « Réessayer » once it is back
})

test('coming back from the tab or the network retries at once', async () => {
  const net = { app: 'fail', api: 'fail' }
  const p = page({ net })
  await p.settle()
  net.app = 'ok'
  p.docListeners.visibilitychange()
  await p.settle()
  assert.equal(p.calls.reload, 1)
  const q = page({ online: false, net: { app: 'ok', api: 'ok' } })
  await q.settle()
  q.navigator.onLine = true
  q.winListeners.online()
  await q.settle()
  assert.equal(q.calls.reload, 1)
})

test('opened directly at /offline.html: goes to the dashboard instead of reloading itself', async () => {
  const p = page({ path: '/offline.html', net: { app: 'ok', api: 'ok' } })
  await p.settle()
  assert.deepEqual(p.calls.replace, ['/dashboard'])
  assert.equal(p.calls.reload, 0)
})

test('follows the dashboard language (Arabic right to left) and the dark theme', async () => {
  const p = page({ lang: 'ar', theme: 'dark', online: false })
  await p.settle()
  assert.equal(p.rootAttrs['data-theme'], 'dark')
  assert.equal(p.title, 'لا يوجد اتصال بالإنترنت')
  assert.equal(p.button, 'أعد المحاولة')
  const q = page({ lang: 'en', online: false })
  assert.equal(q.title, 'No internet connection')
  assert.equal(q.rootAttrs['data-theme'], 'light')
  const r = page({ lang: 'xx', online: false })     // unknown value: French
  assert.equal(r.title, 'Pas de connexion internet')
})

test('both workers cache the new page under a new name, fetched past the HTTP cache', () => {
  const sw = read('../public/sw.js')
  const csw = read('../public/confirm-sw.js')
  assert.match(sw, /const CACHE = 'sellio-shell-v4'/)
  assert.match(csw, /const CACHE = 'sellio-confirm-v4'/)
  for (const s of [sw, csw]) assert.match(s, /new Request\(u, \{ cache: 'reload' \}\)/)
  assert.match(sw, /k\.startsWith\('sellio-shell-'\) && k !== CACHE/)
})

test('a tab left open picks up a new worker: update on return to the tab, on the network, every hour', async () => {
  const U = await import('../src/lib/sw-update.ts')
  assert.equal(U.shouldCheck(0, 1000), true)
  assert.equal(U.shouldCheck(1000, 1000 + U.MIN_GAP_MS - 1), false)
  assert.equal(U.shouldCheck(1000, 1000 + U.MIN_GAP_MS), true)
  const on = { win: {}, doc: {} }
  const win = { addEventListener: (t, f) => { on.win[t] = f }, removeEventListener: (t) => { delete on.win[t] }, setInterval: (f, ms) => { on.every = ms; on.tick = f; return 7 }, clearInterval: (id) => { on.cleared = id } }
  const doc = { visibilityState: 'visible', addEventListener: (t, f) => { on.doc[t] = f }, removeEventListener: (t) => { delete on.doc[t] } }
  let updates = 0
  const realNow = Date.now
  let now = 1_000_000
  Date.now = () => now
  try {
    const stop = U.keepWorkerFresh({ update: async () => { updates++ } }, win, doc)
    assert.equal(on.every, U.EVERY_MS)
    on.doc.visibilitychange(); assert.equal(updates, 0)           // register() just checked
    now += U.MIN_GAP_MS; on.win.online(); assert.equal(updates, 1)
    on.doc.visibilitychange(); assert.equal(updates, 1)           // throttled
    now += U.MIN_GAP_MS; doc.visibilityState = 'hidden'; on.doc.visibilitychange(); assert.equal(updates, 1)
    on.tick(); assert.equal(updates, 2)
    stop()
    assert.equal(on.cleared, 7)
    assert.deepEqual(Object.keys(on.win), [])
    assert.deepEqual(Object.keys(on.doc), [])
  } finally { Date.now = realNow }
  // Both apps use it, and never read their worker script from the HTTP cache.
  const reg = read('../src/components/pwa/PwaRegister.tsx')
  assert.match(reg, /register\('\/sw\.js', \{ updateViaCache: 'none' \}\)/)
  assert.match(reg, /keepWorkerFresh\(reg\)/)
  assert.match(read('../src/components/confirm/ConfirmApp.tsx'), /keepWorkerFresh\(reg\)/)
})
