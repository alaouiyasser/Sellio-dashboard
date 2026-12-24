// The Purchase sent by the merchant's browser: once, only when the pixel is really there, never from a page with an id.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { cleanPage, dueCheck, isPurchaseRequest, sendWaitingPurchase, CHECK_EVERY_MS } from '../src/lib/paying-event.ts'
import { installFbq } from '../src/lib/meta-pixel.ts'

// src/lib files import each other without an extension (bundler): resolved to .ts here.
registerHooks({ resolve: (s, c, next) => next(/^\.\/[a-z-]+$/.test(s) && c.parentURL?.includes('/src/lib/') ? `${s}.ts` : s, c) })

const CLAIM = { eventId: 'sellio_purchase_T1', value: 189, currency: 'MAD', claimToken: 'tok' }
const TR = 'https://www.facebook.com/tr/?id=1&ev=Purchase&dl=x'
/** A page whose API, pixel and network behave as told; everything it does is logged. */
function page(o = {}) {
  const log = [], urls = ['https://app.sellioagency.com/x.js']
  let ready = false, waits = 0
  return { log, waits: () => waits, deps: {
    pending: async () => { log.push('pending'); if (o.apiDown) throw new Error('500'); return o.nothing ? { pending: false } : { pending: true, matching: { external_id: 'h' } } },
    install: (m, onError) => { log.push(['install', m]); if (o.alreadyLoaded) return false; if (o.scriptBlocked) onError(); else if (!o.neverReady) ready = true; return true },
    clean: () => (o.clean ? o.clean.shift() ?? true : true),
    scriptReady: () => ready,
    claim: async () => { log.push('claim'); return o.lost ? null : CLAIM },
    fire: (p, i) => { log.push(['fire', p, i]); if (o.fireThrows) throw new Error('x'); if (!o.requestBlocked) urls.push(o.url ?? TR) },
    requests: () => urls,
    report: async (r) => { log.push(['report', r]) },
    wait: async () => { waits++ },
  } }
}
const names = (log) => log.map((x) => (Array.isArray(x) ? x[0] : x))

test('normal case: ask, load, claim, fire with the real amount and the API\'s id, seen leaving → sent', async () => {
  const p = page()
  assert.equal(await sendWaitingPurchase(p.deps), 'sent')
  assert.deepEqual(p.log, ['pending', ['install', { external_id: 'h' }], 'claim', ['fire', { value: 189, currency: 'MAD' }, { eventID: 'sellio_purchase_T1' }], ['report', { outcome: 'sent', claimToken: 'tok' }]])
})

test('nothing waiting (almost every merchant), or the API down: no pixel at all, no event', async () => {
  for (const o of [{ nothing: true }, { apiDown: true }]) {
    const p = page(o)
    assert.equal(await sendWaitingPurchase(p.deps), null); assert.deepEqual(names(p.log), ['pending'])
  }
})

test('ad blocker or script never ready: blocked, and nothing claimed (the next visit tries again)', async () => {
  for (const o of [{ scriptBlocked: true }, { neverReady: true }]) {
    const p = page(o)
    assert.equal(await sendWaitingPurchase(p.deps), 'blocked')
    assert.deepEqual(p.log.at(-1), ['report', { outcome: 'blocked' }]); assert.ok(!names(p.log).includes('claim')); assert.ok(!names(p.log).includes('fire'))
  }
})

test('another tab won, or a pixel already on the page: this one fires nothing', async () => {
  for (const o of [{ lost: true }, { alreadyLoaded: true }]) {
    const p = page(o)
    assert.equal(await sendWaitingPurchase(p.deps), null); assert.ok(!names(p.log).includes('fire')); assert.ok(!names(p.log).includes('report'))
  }
})

test('the merchant opened an order in between: not fired; claimed already → released', async () => {
  const before = page({ clean: [false] })
  assert.equal(await sendWaitingPurchase(before.deps), null); assert.ok(!names(before.log).includes('claim'))
  const after = page({ clean: [true, false] })
  assert.equal(await sendWaitingPurchase(after.deps), 'released')
  assert.ok(!names(after.log).includes('fire')); assert.deepEqual(after.log.at(-1), ['report', { outcome: 'released', claimToken: 'tok' }])
})

test('fired but the request was not seen → unsure (the founder checks), fired once', async () => {
  for (const o of [{ requestBlocked: true }, { fireThrows: true }, { url: 'https://www.facebook.com/tr/?id=1&ev=PageView' }]) {
    const p = page(o)
    assert.equal(await sendWaitingPurchase(p.deps), 'unsure')
    assert.equal(names(p.log).filter((x) => x === 'fire').length, 1); assert.deepEqual(p.log.at(-1), ['report', { outcome: 'unsure', claimToken: 'tok' }])
  }
})

test('Meta\'s request is recognised by its address', () => {
  assert.ok(isPurchaseRequest(TR)); assert.ok(isPurchaseRequest('https://www.facebook.com/tr/')); assert.ok(isPurchaseRequest('https://www.facebook.com/tr?ev=Purchase'))
  for (const u of ['https://www.facebook.com/tr/?ev=Lead', 'https://connect.facebook.net/en_US/fbevents.js', 'https://evilfacebook.com/tr/?ev=Purchase', 'https://www.facebook.com/privacy_sandbox/x', 'nope']) assert.equal(isPurchaseRequest(u), false, u)
})

test('only plain pages of the production dashboard: no order id, no search, no preview address, also for the page it came from', () => {
  const at = (u, ref = '') => { const x = new URL(u); return cleanPage({ hostname: x.hostname, pathname: x.pathname, search: x.search, hash: x.hash }, ref) }
  const H = 'https://app.sellioagency.com'
  for (const u of ['/dashboard', '/orders', '/ma-boutique', '/ai-coach/']) assert.ok(at(H + u), u)
  for (const u of ['/orders/6b1f0c3e-1111-4111-8111-111111111111', '/orders?q=0612345678', '/dashboard#access_token=x', '/clients/212612345678']) assert.equal(at(H + u), false, u)
  assert.equal(at('https://dashboard-git-x.vercel.app/dashboard'), false); assert.equal(at('http://localhost:3000/dashboard'), false)
  assert.ok(at(`${H}/dashboard`, `${H}/login`)); assert.ok(at(`${H}/dashboard`, `${H}/`)); assert.ok(at(`${H}/dashboard`, 'https://accounts.google.com/'))
  assert.equal(at(`${H}/dashboard`, `${H}/orders?q=0612345678`), false); assert.equal(at(`${H}/dashboard`, `${H}/auth/callback?code=x`), false)
})

test('one question per half hour and tab', () => {
  const now = 1_800_000_000_000
  assert.ok(dueCheck(null, now)); assert.ok(dueCheck('garbage', now)); assert.ok(dueCheck(String(now + 5), now))
  assert.equal(dueCheck(String(now - 60_000), now), false); assert.ok(dueCheck(String(now - CHECK_EVERY_MS), now))
})

// ─── the pixel itself ───
let scripts
function fakeBrowser() {
  scripts = []
  globalThis.window = globalThis
  globalThis.document = { cookie: '', referrer: '', createElement: () => ({}), head: { appendChild: (s) => scripts.push(s) } }
  globalThis.location = { search: '', href: 'https://app.sellioagency.com/dashboard' }
  for (const k of ['fbq', '_fbq', '__sellioPixelId', '__sellioPixelIds']) delete globalThis[k]
}
beforeEach(fakeBrowser)

test('quiet pixel in the dashboard: automatic events and page views off before init, hashed matching, script error reported', () => {
  let failed = 0
  assert.ok(installFbq('1234567890', { quiet: true, matching: { em: 'h1' }, onScriptError: () => { failed++ } }))
  assert.equal(globalThis.fbq.disablePushState, true)
  assert.deepEqual(globalThis.fbq.queue, [['set', 'autoConfig', false, '1234567890'], ['init', '1234567890', { em: 'h1' }]])
  scripts[0].onerror(); assert.equal(failed, 1)
  fakeBrowser()
  installFbq('1234567890')                                                             // storefronts and /demarrer: unchanged
  assert.equal(globalThis.fbq.disablePushState, undefined); assert.deepEqual(globalThis.fbq.queue, [['init', '1234567890']])
})

test('« marchand sérieux »: SubmitApplication with the API\'s id; no id or a wrong one → nothing', async () => {
  process.env.NEXT_PUBLIC_SELLIO_META_PIXEL_ID = '1234567890'
  const { sellioTrackSerious } = await import('../src/lib/sellio-pixel.ts')
  const id = 'sellio_serious_6b1f0c3e-1111-4111-8111-111111111111'
  for (const bad of [null, undefined, '', 'sellio_qualified_6b1f0c3e-1111-4111-8111-111111111111', 'x']) sellioTrackSerious(bad, '6-15')
  assert.equal(globalThis.fbq, undefined)
  sellioTrackSerious(id, '16-30')
  assert.deepEqual(globalThis.fbq.queue.at(-1), ['track', 'SubmitApplication', { orders_per_day: '16-30' }, { eventID: id }])
  const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8')
  assert.match(src('app/demarrer/page.tsx'), /if \(s\.kind === 'quiz' && s\.seriousEventId\) sellioTrackSerious\(s\.seriousEventId, s\.answers\.orders_bucket\)/)
  assert.match(src('lib/quiz-api.ts'), /seriousEventId: d\.seriousEventId \?\? null/)
})

test('mounted once, in the merchant dashboard only', () => {
  const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8')
  assert.equal((src('components/layout/AppShell.tsx').match(/<PayingEvent \/>/g) ?? []).length, 1)
  for (const p of ['app/admin/layout.tsx', 'app/demarrer/page.tsx', 'components/storefront/StoreShell.tsx']) assert.doesNotMatch(src(p), /PayingEvent/)
})
