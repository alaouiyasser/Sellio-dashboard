// First-visit guide of the dashboard (founder, 27 Dec 2026): which steps a merchant sees, the plan he is advised and
// where the message and its arrow go on the screen. Pure (tests/guide.test.mjs); texts in guide-texts.ts, the drawing
// in components/guide/*. The guide shows and explains: it never chooses a plan, never pays, never connects anything.
import type { Plan, PlanState, Prices } from './billing'
import type { Checklist } from './checklist'

// ─── State ───────────────────────────────────────────────────────────────────────────────────────

export type GuideStatus = 'started' | 'skipped' | 'done'
/** GET /api/onboarding/guide (sellio: modules/onboarding/guide.service.ts). */
export interface GuideInfo {
  open: boolean; status: GuideStatus | null; step: string | null
  name: string | null; shop: string | null; ordersBucket: string | null
}
/** Fired by « Revoir la visite guidée » (« Aide », account menu). */
export const GUIDE_EVENT = 'sellio:guide'
/** Accounts with nothing left to show in this browser: the API is not asked again on every page load. */
export const GUIDE_OFF_KEY = 'sellio-guide-off'

/** What a page load does: the welcome, a small « Reprendre », or nothing. */
export function onLoad(g: Pick<GuideInfo, 'open' | 'status'>): 'welcome' | 'resume' | 'nothing' {
  if (g.open) return 'welcome'
  return g.status === 'started' ? 'resume' : 'nothing'
}

// ─── Steps ───────────────────────────────────────────────────────────────────────────────────────

export type GuideStepId = 'start' | 'numbers' | 'menu-sales' | 'menu-clients' | 'menu-store' | 'menu-money' | 'carrier' | 'store' | 'site' | 'help' | 'plan'
export interface GuideStep {
  id: GuideStepId
  path: string
  /** data-guide values; several = one frame around them all. The first list with something on screen wins. */
  targets: string[][]
  /** Inside the left menu: on a phone the menu opens for it. */
  menu?: boolean
  /** The merchant can do it now: « Le faire maintenant » hands him the page. */
  doable?: boolean
}

export interface GuideFacts {
  checklist: Pick<Checklist, 'path' | 'steps' | 'complete'> | null
  /** Modular billing on: the visit ends on « Facturation ». */
  billing: { state: PlanState; plan: Plan | null } | null
  /** advisedPlan(): the card the last step points at while no plan is chosen. */
  advised: Plan | null
}

const left = (c: GuideFacts['checklist'], id: string) => !!c?.steps.some((s) => s.id === id && s.state !== 'done')

/** The visit of THIS merchant: what he has already done is not shown again. */
export function guideSteps(f: GuideFacts): GuideStep[] {
  const c = f.checklist
  const steps: GuideStep[] = []
  if (c && !c.complete) steps.push({ id: 'start', path: '/dashboard', targets: [['checklist']] })
  steps.push(
    { id: 'numbers', path: '/dashboard', targets: [['kpis']] },
    { id: 'menu-sales', path: '/dashboard', targets: [['nav-sales']], menu: true },
    { id: 'menu-clients', path: '/dashboard', targets: [['nav-clients', 'nav-agent']], menu: true },
    { id: 'menu-store', path: '/dashboard', targets: [['nav-store']], menu: true },
    { id: 'menu-money', path: '/dashboard', targets: [['nav-money', 'nav-analysis']], menu: true },
  )
  if (left(c, 'carrier')) steps.push({ id: 'carrier', path: '/livraison', targets: [['connect-carrier'], ['connect']], doable: true })
  if (left(c, 'store')) steps.push({ id: 'store', path: '/store', targets: [['store-builder']], doable: true })
  else if (left(c, 'site')) steps.push({ id: 'site', path: '/integrations', targets: [['connect-site'], ['connect']], doable: true })
  steps.push({ id: 'help', path: f.billing ? '/billing' : '/dashboard', targets: [['help']] })
  if (f.billing) {
    steps.push({ id: 'plan', path: '/billing', targets: f.billing.state === 'none' && f.advised ? [[`plan-${f.advised}`], ['plan']] : [['plan']] })
  }
  return steps
}

/** Where « Reprendre » starts: the saved step, else the next one still in his visit, else the first. */
export function resumeIndex(steps: readonly GuideStep[], saved: string | null): number {
  const i = steps.findIndex((s) => s.id === saved)
  if (i >= 0) return i
  const order: GuideStepId[] = ['start', 'numbers', 'menu-sales', 'menu-clients', 'menu-store', 'menu-money', 'carrier', 'store', 'site', 'help', 'plan']
  const at = order.indexOf(saved as GuideStepId)
  const next = at < 0 ? -1 : steps.findIndex((s) => order.indexOf(s.id) > at)
  return next >= 0 ? next : 0
}

// ─── The advised plan ────────────────────────────────────────────────────────────────────────────

/** Lowest number of orders a day of each sign-up answer. */
const BUCKET_MIN: Record<string, number> = { '0': 0, '1-5': 1, '6-15': 6, '16-30': 16, '30+': 30 }
/**
 * The flat plan is advised only when it wins for nearly any shop at the lowest volume of the answer: at that rhythm an
 * average order of this many DH already costs more in commission than the flat price.
 */
export const FLAT_WINS_BELOW_DH = 150

export interface AdviceFacts { signupHasSite: boolean | null; checklistPath: Checklist['path'] | null; ordersBucket: string | null }
type PlanPrices = Pick<Prices, 'plans' | 'siteCommissionRate'>

/** Store sales per month (delivery not counted) from which the flat price costs less than the commission. */
export function breakEvenSales(p: PlanPrices): number | null {
  return p.siteCommissionRate > 0 ? Math.round(p.plans.site_flat / p.siteCommissionRate) : null
}
/** Average order (DH) from which the flat price wins, at the lowest volume of the sign-up answer; null when unknown or 0. */
export function breakEvenOrder(p: PlanPrices, bucket: string | null): number | null {
  const perDay = BUCKET_MIN[bucket ?? ''] ?? 0
  const sales = breakEvenSales(p)
  return perDay > 0 && sales ? Math.ceil(sales / (perDay * 30)) : null
}

/**
 * The plan advised, or null when his answers do not say how he sells (both cases are explained instead):
 *   own site → Essentiel; no site → Site au pourcentage (no subscription), or Site forfait at a volume where the flat
 *   price costs less. Only a plan he is offered (lib/billing plansOffered: no Essentiel for « pas de site »).
 */
export function advisedPlan(f: AdviceFacts, prices: PlanPrices | null): Plan | null {
  if (f.signupHasSite === true) return 'essentiel'
  if (f.signupHasSite === null && f.checklistPath === 'site') return 'essentiel'
  if (f.signupHasSite === null && f.checklistPath !== 'store') return null
  const order = prices ? breakEvenOrder(prices, f.ordersBucket) : null
  return order !== null && order <= FLAT_WINS_BELOW_DH ? 'site_flat' : 'site_pct'
}

/** Money of the messages: « 189 DH », « 1,50 DH » (no « ,00 »). */
export function dh(n: number, locale: string): string {
  const cents = !Number.isInteger(Math.round(n * 100) / 100)
  return `${new Intl.NumberFormat(locale, { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: 2 }).format(n)}\u00a0DH`
}

// ─── Geometry (physical pixels of the screen: the same in Arabic, the side comes from where the menu is) ─────────

export interface Box { left: number; top: number; right: number; bottom: number }
export type Side = 'below' | 'above' | 'right' | 'left'
export interface Placement { hole: Box; bubble: { left: number; top: number }; side: Side; arrow: Arrow }

const PAD = 6, EDGE = 12
const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), Math.max(a, b))

export const union = (boxes: readonly Box[]): Box | null => boxes.length === 0 ? null : {
  left: Math.min(...boxes.map((b) => b.left)), top: Math.min(...boxes.map((b) => b.top)),
  right: Math.max(...boxes.map((b) => b.right)), bottom: Math.max(...boxes.map((b) => b.bottom)),
}

/** The part of a target inside its scrolling container (as it is when none of it shows there). */
export function clipTo(b: Box | null, area: Box | null): Box | null {
  if (!b || !area) return b
  const c = { left: Math.max(b.left, area.left), top: Math.max(b.top, area.top), right: Math.min(b.right, area.right), bottom: Math.min(b.bottom, area.bottom) }
  return c.right - c.left > 0 && c.bottom - c.top > 0 ? c : b
}

/** Is enough of the target on screen to point at it? (`top`: the bar that covers the page.) */
export function onScreen(t: Box, vw: number, vh: number, top: number): boolean {
  const w = Math.min(t.right, vw) - Math.max(t.left, 0), h = Math.min(t.bottom, vh) - Math.max(t.top, top)
  return w >= Math.min(24, t.right - t.left) && h >= Math.min(24, t.bottom - t.top) && w > 0 && h > 0
}

/**
 * The frame around the target, the message and the arrow from one to the other. The message is always whole on the
 * screen and never over the frame: a target too tall for both is framed on the part that is left (its top).
 */
export function place(t: Box, size: { w: number; h: number }, vw: number, vh: number, top: number): Placement {
  const hole: Box = { left: clamp(t.left - PAD, 4, vw - 28), top: clamp(t.top - PAD, top, vh - 28), right: clamp(t.right + PAD, 28, vw - 4), bottom: clamp(t.bottom + PAD, top + 24, vh - 4) }
  const { w, h } = size
  // A narrow target on a large screen (the menu): the message goes beside it. Otherwise under it, then above it.
  const beside = hole.right - hole.left < vw * 0.4
  const order: readonly Side[] = beside ? ['right', 'left', 'below', 'above'] : ['below', 'above', 'right', 'left']
  const fit = (gap: number) => order.find((s) => gap + EDGE + (s === 'right' || s === 'left' ? w : h) <= (s === 'right' ? vw - hole.right : s === 'left' ? hole.left : s === 'below' ? vh - hole.bottom : hole.top))
  // Room for the arrow between the two; a short one on a small screen rather than a cut frame.
  let gap = vh < 760 ? 46 : 60
  let side = fit(gap)
  if (!side && fit(26)) { gap = 26; side = fit(26) }
  if (!side) {
    // Too tall: the frame keeps its top. Too low on the page: it keeps its bottom. (A small target in the very middle of a
    // tiny screen: the message takes the larger side.)
    side = hole.top + 60 <= vh - h - gap - EDGE || vh - hole.bottom >= hole.top ? 'below' : 'above'
    if (side === 'below') hole.bottom = Math.max(hole.top + 24, Math.min(hole.bottom, vh - h - gap - EDGE))
    else hole.top = Math.min(Math.max(hole.top, h + gap + EDGE), hole.bottom - 24)
  }
  const mx = (hole.left + hole.right) / 2, my = (hole.top + hole.bottom) / 2
  const horizontal = side === 'right' || side === 'left'
  const left = side === 'right' ? hole.right + gap : side === 'left' ? hole.left - gap - w : clamp(mx - w / 2, EDGE, vw - w - EDGE)
  const y = horizontal ? clamp(my - h / 2, EDGE, vh - h - EDGE) : side === 'below' ? Math.min(hole.bottom + gap, vh - h - EDGE) : Math.max(EDGE, hole.top - gap - h)
  const at: Box = { left, top: y, right: left + w, bottom: y + h }
  return { hole, bubble: { left, top: y }, side, arrow: arrowOf(hole, at, side, vw) }
}

export interface Arrow { x1: number; y1: number; cx: number; cy: number; x2: number; y2: number }
/** From the message (`at`) into the middle of the frame: it leaves a little to the side and bends. */
export function arrowOf(hole: Box, at: Box, side: Side, vw: number): Arrow {
  const mx = (hole.left + hole.right) / 2, my = (hole.top + hole.bottom) / 2
  if (side === 'right' || side === 'left') {
    const x1 = side === 'right' ? at.left - 4 : at.right + 4, x2 = side === 'right' ? hole.right + 6 : hole.left - 6
    const y2 = clamp(my, hole.top + 8, hole.bottom - 8), y1 = clamp(y2 + 34, at.top + 20, at.bottom - 20)
    return { x1, y1, cx: (x1 + x2) / 2, cy: y1, x2, y2 }
  }
  const y1 = side === 'below' ? at.top - 4 : at.bottom + 4, y2 = side === 'below' ? hole.bottom + 6 : hole.top - 6
  const x2 = clamp(mx, Math.max(hole.left + 10, 16), Math.min(hole.right - 10, vw - 16))
  // Not at the exact middle, where most things are centred: half a pixel would turn it round.
  const lean = x2 > vw * 0.47 ? -34 : 34
  const x1 = clamp(x2 + lean, at.left + 20, at.right - 20)
  return { x1, y1, cx: x1, cy: (y1 + y2) / 2, x2, y2 }
}
