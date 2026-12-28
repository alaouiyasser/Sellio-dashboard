// First-visit guide (27 Dec 2026): which steps a merchant sees, the plan he is advised, where the message and its arrow
// go, and the texts in the 4 languages. Drawing: components/guide/*.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as G from '../src/lib/guide.ts'
import * as M from '../src/lib/guide-motion.ts'
import { GUIDE_TEXTS, guideText } from '../src/lib/guide-texts.ts'
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

const list = (path, done = []) => ({ path, complete: false, steps: ['carrier', 'plan', ...(path === 'store' ? ['store', 'product'] : path === 'site' ? ['site'] : [])].map((id) => ({ id, state: done.includes(id) ? 'done' : 'todo' })) })
const none = { state: 'none', plan: null }
const ids = (f) => G.guideSteps(f).map((s) => s.id).join(' ')
const prices = { plans: { essentiel: 50, site_flat: 189 }, siteCommissionRate: 0.005 }

test('page load: the welcome once, « Reprendre » when left in the middle, nothing after', () => {
  assert.equal(G.onLoad({ open: true, status: null }), 'welcome')
  assert.equal(G.onLoad({ open: false, status: 'started' }), 'resume')
  for (const status of ['skipped', 'done', null]) assert.equal(G.onLoad({ open: false, status }), 'nothing')
})

test('steps: his steps, the whole menu, delivery, store or site, help, and Facturation last; what is done is not shown', () => {
  const menu = 'numbers menu-sales menu-clients menu-store menu-money'
  assert.equal(ids({ checklist: list('store'), billing: none, advised: 'site_pct' }), `start ${menu} carrier store help plan`)
  assert.equal(ids({ checklist: list('site'), billing: none, advised: 'essentiel' }), `start ${menu} carrier site help plan`)
  assert.equal(ids({ checklist: list('choose'), billing: none, advised: null }), `start ${menu} carrier help plan`)
  assert.equal(ids({ checklist: list('store', ['carrier', 'store']), billing: none, advised: 'site_pct' }), `start ${menu} help plan`)
  assert.equal(ids({ checklist: null, billing: null, advised: null }), `${menu} help`)          // API down: still a visit
  assert.equal(ids({ checklist: { ...list('store'), complete: true, steps: [] }, billing: { state: 'active', plan: 'site_pct' }, advised: 'site_pct' }), `${menu} help plan`)
  // The advised card while no plan is chosen, the plan block once there is one.
  const last = (f) => G.guideSteps(f).at(-1).targets[0][0]
  assert.equal(last({ checklist: null, billing: none, advised: 'essentiel' }), 'plan-essentiel')
  assert.equal(last({ checklist: null, billing: none, advised: null }), 'plan')
  assert.equal(last({ checklist: null, billing: { state: 'setup', plan: 'site_flat' }, advised: 'site_pct' }), 'plan')
})

test('resume: the saved step, else the next one that is left', () => {
  const steps = G.guideSteps({ checklist: list('store', ['carrier']), billing: none, advised: 'site_pct' })
  assert.equal(steps[G.resumeIndex(steps, 'menu-store')].id, 'menu-store')
  assert.equal(steps[G.resumeIndex(steps, 'carrier')].id, 'store')      // connected meanwhile
  assert.equal(G.resumeIndex(steps, null), 0)
  assert.equal(G.resumeIndex(steps, 'gone'), 0)
})

test('advice: own site → Essentiel; Sellio store → 0,5 %, or the flat price only at a volume where it wins; unknown → no advice', () => {
  const a = (signupHasSite, ordersBucket, checklistPath = null, p = prices) => G.advisedPlan({ signupHasSite, ordersBucket, checklistPath }, p)
  assert.equal(a(true, '30+'), 'essentiel')
  for (const b of ['0', '1-5', '6-15', null, 'x']) assert.equal(a(false, b), 'site_pct', String(b))
  for (const b of ['16-30', '30+']) assert.equal(a(false, b), 'site_flat', b)
  assert.equal(a(null, '30+', 'choose'), null)
  assert.equal(a(null, null, 'site'), 'essentiel')
  assert.equal(a(null, '0', 'store'), 'site_pct')
  assert.equal(a(false, '30+', null, null), 'site_pct')
  // The prices of the settings decide, nothing is written in the code.
  assert.equal(a(false, '16-30', null, { ...prices, plans: { ...prices.plans, site_flat: 900 } }), 'site_pct')
  assert.equal(G.breakEvenSales(prices), 37800)
  assert.equal(G.breakEvenOrder(prices, '16-30'), 79)
  assert.equal(G.breakEvenOrder(prices, '0'), null)
  assert.equal(G.breakEvenSales({ ...prices, siteCommissionRate: 0 }), null)
  assert.equal(G.dh(1.5, 'fr-FR'), '1,50\u00a0DH'); assert.equal(G.dh(189, 'fr-FR'), '189\u00a0DH')
  // A plan he is not offered is never advised (plansOffered: no Essentiel when he said he has no site).
  for (const b of ['0', '1-5', '6-15', '16-30', '30+']) assert.notEqual(a(false, b), 'essentiel')
})

test('geometry: message whole on the screen, never over the frame, arrow from one to the other, on every screen', () => {
  for (const [vw, vh] of [[320, 568], [360, 640], [390, 844], [640, 360], [768, 1024], [1280, 720], [1920, 1080]]) {
    const size = { w: Math.min(372, vw - 24), h: vh < 400 ? 200 : 290 }
    for (let l = 0; l < vw - 40; l += 60) for (let t = 58; t < vh - 40; t += 45) for (const w of [44, 230, vw]) for (const h of [44, 200, 900]) {
      const p = G.place({ left: l, top: t, right: Math.min(vw, l + w), bottom: t + h }, size, vw, vh, 58)
      const b = { l: p.bubble.left, t: p.bubble.top, r: p.bubble.left + size.w, b: p.bubble.top + size.h }, o = p.hole, at = `${vw}x${vh} ${l},${t} ${w}x${h} ${p.side}`
      assert.ok(b.l >= 0 && b.t >= 0 && b.r <= vw && b.b <= vh, `message out of the screen: ${at}`)
      // Only a small target in the very middle of a tiny screen leaves no side whole: the page is scrolled first (GuideTour).
      const room = Math.max(t - 6, vh - (t + h) - 6) >= size.h + 38 || (h > 100 && t <= vh - size.h - 130)
      if (room) assert.ok(o.bottom <= b.t || o.top >= b.b || o.right <= b.l || o.left >= b.r, `message over the frame: ${at}`)
      assert.ok(o.right - o.left >= 20 && o.bottom - o.top >= 20, `no frame: ${at}`)
      assert.ok(p.arrow.x2 >= o.left - 8 && p.arrow.x2 <= o.right + 8 && p.arrow.y2 >= o.top - 8 && p.arrow.y2 <= o.bottom + 8, `arrow off the frame: ${at}`)
    }
  }
  // The menu is on the right in Arabic: the message goes to its left, the arrow points right.
  const ar = G.place({ left: 1048, top: 120, right: 1280, bottom: 300 }, { w: 372, h: 260 }, 1280, 800, 58)
  assert.equal(ar.side, 'left'); assert.ok(ar.arrow.x2 > ar.arrow.x1)
  assert.equal(G.place({ left: 0, top: 120, right: 232, bottom: 300 }, { w: 372, h: 260 }, 1280, 800, 58).side, 'right')
})

test('motion: no bounce, same path at any image rate, a new goal in the middle of a move bends it without a jump', () => {
  const run = (fps, ms, goal = 400) => { const s = M.spring(0); for (let i = 0; i < Math.round((ms / 1000) * fps); i++) M.step(s, goal, M.SPEED.light, 1 / fps); return s }
  for (const ms of [100, 300, 500]) assert.ok(Math.abs(run(60, ms).x - run(120, ms).x) < 0.01 && Math.abs(run(60, ms).x - run(20, ms).x) < 0.01, `${ms}`)
  let before = 0; const s = M.spring(0)
  for (let i = 0; i < 90; i++) { M.step(s, 400, M.SPEED.light, 1 / 60); assert.ok(s.x >= before - 1e-9 && s.x <= 400, 'bounce'); before = s.x }
  assert.ok(M.landed(run(60, 1000), 400, 0.4) && run(60, 550).x > 395, 'about half a second')
  // Tapped again half way: place and speed go on from where they are.
  const t = run(60, 150), x = t.x, v = t.v
  M.step(t, -300, M.SPEED.light, 1 / 60)
  assert.ok(Math.abs(t.x - x) <= Math.abs(v) / 60 + 25 && Math.abs(t.x - x) < 40)
  // At rest the page is flat (sharp text); it only leans back while moving or behind the menu.
  assert.equal(M.pose(false, false, 1), M.FLAT)
  assert.ok(M.pose(true, false, 1).s < 1 && M.pose(false, true, 1).s < 1 && M.pose(false, true, -1).ry === -M.pose(false, true, 1).ry)
  // Through the gear: from its hole to the whole screen, always closer.
  let near = 0
  for (let p = 0; p <= 1.001; p += 0.05) { const n = M.dive(p, 200); assert.ok(n > near); near = n }
  assert.ok(Math.abs(M.dive(0, 200) - 1) < 1e-9 && Math.abs(near - 200) < 1e-6)
})

test('on screen: a closed phone menu or something scrolled away is not', () => {
  assert.equal(G.onScreen({ left: -232, top: 60, right: 0, bottom: 200 }, 360, 640, 58), false)
  assert.equal(G.onScreen({ left: 10, top: -400, right: 300, bottom: 50 }, 360, 640, 58), false)
  assert.equal(G.onScreen({ left: 10, top: 100, right: 300, bottom: 1500 }, 360, 640, 58), true)
})

test('menu: only the part visible in its scrolling area is framed', () => {
  const nav = { left: 0, top: 56, right: 232, bottom: 250 }
  assert.deepEqual(G.clipTo({ left: 10, top: 100, right: 222, bottom: 400 }, nav), { left: 10, top: 100, right: 222, bottom: 250 })
  assert.deepEqual(G.clipTo({ left: 10, top: 300, right: 222, bottom: 400 }, nav), { left: 10, top: 300, right: 222, bottom: 400 })
  assert.equal(G.clipTo(null, nav), null)
})

test('texts: the 4 languages say the same things, with the same values; values are isolated for Arabic', () => {
  const vars = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join()
  const keys = Object.keys(GUIDE_TEXTS.fr)
  for (const lang of ['en', 'ar', 'es']) {
    assert.deepEqual(Object.keys(GUIDE_TEXTS[lang]).sort(), [...keys].sort(), lang)
    for (const k of keys) { assert.equal(vars(GUIDE_TEXTS[lang][k]), vars(GUIDE_TEXTS.fr[k]), `${lang} ${k}`); assert.ok(GUIDE_TEXTS[lang][k].trim()) }
  }
  for (const k of keys) assert.match(GUIDE_TEXTS.ar[k], /[\u0600-\u06ff]/, k)
  // No price in a text: they come from the settings.
  for (const lang of Object.keys(GUIDE_TEXTS)) for (const k of keys) assert.doesNotMatch(GUIDE_TEXTS[lang][k], /\d+\s*(DH|%|درهم)/, `${lang} ${k}`)
  assert.equal(guideText('ar', 'hello.name', { name: 'Reda' }), 'مرحبًا \u2068Reda\u2069')
  for (const l of ['en', 'ar', 'es']) assert.ok(JSON.parse(read(`../messages/ui/${l}.json`))['Revoir la visite guidée'], l)
})

test('every step points at something marked in the pages; the visit is loaded only when there is one', () => {
  const src = ['app/(dashboard)/dashboard/page.tsx', 'app/(dashboard)/billing/page.tsx', 'components/onboarding/StartChecklist.tsx', 'components/onboarding/WizardOnboarding.tsx', 'components/layout/AppShell.tsx',
    'components/layout/AssistantPanel.tsx', 'components/integrations/IntegrationsPage.tsx', 'components/integrations/SitePicker.tsx', 'components/store/StoreWizard.tsx', 'components/billing/PlanPicker.tsx'].map((p) => read(`../src/${p}`)).join('\n')
  const targets = new Set(['store', 'site'].flatMap((p) => G.guideSteps({ checklist: list(p), billing: none, advised: 'site_pct' })).flatMap((s) => s.targets.flat()))
  for (const t of targets) {
    if (t.startsWith('plan-')) assert.match(src, /data-guide=\{`plan-\$\{p\}`\}/)
    else assert.ok(src.includes(`data-guide="${t}"`) || src.includes(`guide: '${t}'`), t)
  }
  const host = read('../src/components/guide/GuideHost.tsx')
  assert.match(host, /dynamic\(\(\) => import\('\.\/GuideTour'\)/)
  assert.doesNotMatch(host, /guide-texts|from '\.\/GuideTour'/)
  // It explains, it never decides: no plan, payment or connection call in the guide.
  const tour = read('../src/components/guide/GuideTour.tsx') + host + read('../src/components/guide/GuideWelcome.tsx') + read('../src/components/guide/stage.ts')
  assert.doesNotMatch(tour, /choosePlan|\.transfer\(|declarePayment|\.recharge\(|connectIntegration/)
})
