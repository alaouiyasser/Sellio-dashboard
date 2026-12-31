// Real visitors only (lib/visitor.ts, 25 Dec 2026): what /demarrer counts, and what never reaches Meta. Run: npm test
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/23F77 Instagram 410.0'
const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) } }

let listeners
function fakeBrowser({ search = '', ua = PHONE, webdriver = false, session = store(), local = store(), pointer = true } = {}) {
  listeners = {}
  globalThis.window = { location: { search }, addEventListener: (n, f) => { listeners[n] = f }, ...(pointer ? { PointerEvent: class {} } : {}) }
  Object.defineProperty(globalThis, 'navigator', { value: { userAgent: ua, webdriver }, configurable: true })
  globalThis.sessionStorage = session; globalThis.localStorage = local
}
let n = 0
const load = () => import(`../src/lib/visitor.ts?${++n}`)   // a fresh page each time
const button = { closest: () => ({ getBoundingClientRect: () => ({ left: 20, top: 100, width: 300, height: 60 }) }) }
const press = (o = {}) => listeners.pointerdown({ isTrusted: true, target: button, clientX: 90, clientY: 121, ...o })
beforeEach(() => fakeBrowser())

test('a merchant on his phone: presses and keys counted, kept after a reload, nothing else sent', async () => {
  const V = await load()
  V.watchVisitor(); V.watchVisitor()
  for (let i = 0; i < 6; i++) press()
  listeners.keydown({ isTrusted: true, key: 'a' })
  assert.deepEqual(V.visitorProof(), { automated: false, taps: 6, centered: 0, keys: 1, test: false })
  const again = await load(); again.watchVisitor(); press()
  assert.equal(again.visitorProof().taps, 7)
  assert.deepEqual(Object.keys(again.visitorProof()).sort(), ['automated', 'centered', 'keys', 'taps', 'test'])
})

test('a scripted bot, simulated: clicks by code count for nothing, a driver presses exact centres, a driven browser says so', async () => {
  const V = await load(); V.watchVisitor()
  for (let i = 0; i < 7; i++) { press({ isTrusted: false }); listeners.keydown({ isTrusted: false }) }
  assert.deepEqual([V.visitorProof().taps, V.visitorProof().keys], [0, 0])
  for (let i = 0; i < 7; i++) press({ clientX: 170, clientY: 130 })
  assert.deepEqual([V.visitorProof().taps, V.visitorProof().centered], [7, 7])
  fakeBrowser({ webdriver: true }); assert.equal((await load()).visitorProof().automated, true)
  for (const ua of ['Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/158.0', 'Mozilla/5.0 Chrome/145.0 (compatible; meta-externalads/1.1; +https://x)', 'facebookexternalhit/1.1', 'SomeBot/2.0', 'Dalvik/2.1.0 (Linux; U; Android 14; SM-A065F)']) {
    fakeBrowser({ ua }); assert.equal((await load()).automatedBrowser(), true, ua)
  }
  for (const ua of [PHONE, 'Mozilla/5.0 (Linux; Android 9; CUBOT) Chrome/120.0 Mobile', 'Mozilla/5.0 (Linux; Android 16; SM-A546E; wv) Chrome/158.0 Mobile [FB_IAB/FB4A]']) {
    fakeBrowser({ ua }); assert.equal((await load()).automatedBrowser(), false, ua)
  }
})

test('old phones without pointer events, and private mode without storage, still count', async () => {
  fakeBrowser({ pointer: false })
  const V = await load(); V.watchVisitor(); listeners.touchstart({ isTrusted: true, target: button }); listeners.touchstart({ isTrusted: true, target: null })
  assert.deepEqual([V.visitorProof().taps, V.visitorProof().centered], [2, 0])
  const closed = { getItem() { throw new Error('denied') }, setItem() { throw new Error('denied') }, removeItem() { throw new Error('denied') } }
  fakeBrowser({ session: closed, local: closed })
  const P = await load(); P.watchVisitor(); press(); assert.equal(P.visitorProof().taps, 1); assert.equal(P.testVisit(), false)
})

test('test link: ?test=1 stays on this browser until ?test=0', async () => {
  const local = store()
  fakeBrowser({ search: '?test=1', local }); assert.equal((await load()).testVisit(), true)
  fakeBrowser({ local }); assert.equal((await load()).visitorProof().test, true)
  fakeBrowser({ search: '?test=0', local }); assert.equal((await load()).testVisit(), false)
  fakeBrowser({ local }); assert.equal((await load()).testVisit(), false)
})

test('the pixel: never for a program or a test, never Meta\'s own automatic events, ids only from the API', () => {
  const px = read('../src/lib/sellio-pixel.ts')
  assert.match(px, /const enabled = \(\) => PIXEL_ID_RE\.test\(SELLIO_PIXEL_ID\) && !automatedBrowser\(\) && !testVisit\(\)/)
  assert.match(px, /installFbq\(SELLIO_PIXEL_ID, \{ quiet: true \}\)/)
  assert.equal((px.match(/export (async )?function sellioTrack\w+\([^)]*\)[^{]*\{\n  if \(!enabled\(\)/g) ?? []).length, 4)
  const api = read('../src/lib/quiz-api.ts')
  assert.match(api, /visitor: visitorProof\(\)/)
  assert.match(api, /body\.step === 5 \? \{ \.\.\.body, turnstile: await turnstileToken\(\) \}/)
  const page = read('../src/app/demarrer/page.tsx')
  assert.match(page, /watchVisitor\(\)\n    sellioPageView\(\)/)
  // held at the last question, real by the shop details: both answers can carry the id
  assert.match(page, /sellioTrackSerious\(s\.seriousEventId, s\.answers\.orders_bucket\)/)
  assert.match(page, /sellioTrackSerious\(s\.seriousEventId, s\.ordersPerDay\)/)
})

test('Turnstile: off without a key (no script, no wait); a blocked script only means no token', async () => {
  const T = await import(`../src/lib/turnstile.ts?${++n}`)
  assert.equal(T.turnstileOn(), false); assert.equal(await T.turnstileToken(), null)
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = '0x4AAAAAAAtestkey'
  try {
    const scripts = []
    globalThis.document = { createElement: () => ({ remove() {} }), head: { appendChild: (s) => scripts.push(s) }, body: { appendChild() {} } }
    const B = await import(`../src/lib/turnstile.ts?${++n}`)
    const blocked = B.turnstileToken(); await Promise.resolve(); scripts[0].onerror(); assert.equal(await blocked, null)
    let shown
    globalThis.window.turnstile = { render: (_el, o) => { shown = o; setTimeout(() => o.callback('tok-1'), 0); return 'w1' }, remove() {} }
    B.prepareTurnstile(); await Promise.resolve(); scripts[1].onload()
    assert.equal(await B.turnstileToken(), 'tok-1')
    assert.equal(shown.action, 'sellio-quiz'); assert.equal(shown.appearance, 'interaction-only')
    assert.equal(await B.turnstileToken(), 'tok-1')          // a second use solves a new one (a token works once)
    globalThis.window.turnstile.render = () => 'w2'           // never answers: the merchant does not wait for it
    const t = Date.now(); assert.equal(await B.turnstileToken(50), null); assert.ok(Date.now() - t < 500)
  } finally { delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY; delete globalThis.document }
})
