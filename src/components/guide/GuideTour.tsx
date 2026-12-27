'use client'
// First-visit guide: the welcome, then the visit (a frame around one thing at a time, a message and an arrow to it),
// the choice of the plan and the last card. Loaded only for a merchant who has a visit to see (GuideHost).
//
// Never a trap:
// - what is framed stays usable: using it hands the page to the merchant and leaves a small « Reprendre » behind;
// - the frame, the message and the arrow follow the real element at every frame (scroll, menu, rotation, late data);
// - an element that is not there shows the message alone; a page he opens himself pauses the visit;
// - « Passer la visite » is on every step, Escape pauses, and « Aide » starts it again.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { usePathname, useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { ArrowLeft, ArrowRight, Compass, Loader2, X } from 'lucide-react'
import { useLang } from '@/components/layout/LanguageProvider'
import { tx, intlLocale } from '@/lib/i18n'
import { billingApi } from '@/lib/billing-api'
import { pctText, PLAN_NAME, type BillingState, type Prices } from '@/lib/billing'
import { fetchChecklist } from '@/lib/checklist-api'
import { LINKED_CARRIERS, STEP_COPY, carrierStepCopy, type Checklist } from '@/lib/checklist'
import { saveGuide } from '@/lib/guide-api'
import { guideText, type GuideKey } from '@/lib/guide-texts'
import {
  advisedPlan, breakEvenOrder, breakEvenSales, dh, guideSteps, onScreen, place, resumeIndex, union,
  clipTo, type Box, type GuideStep, type GuideStepId,
} from '@/lib/guide'
import type { GuideRun } from './GuideHost'
import GuideWelcome from './GuideWelcome'

interface Facts { checklist: Checklist | null; billing: BillingState | null; prices: Prices | null }
type T = (k: GuideKey, v?: Record<string, string | number>) => string

const modularOf = (b: BillingState | null) => (b?.model === 'modular' ? b : null)
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const PHONE = 768
const TOPBAR = 56

/** What he has done and what he pays: read when the visit starts or resumes, so a finished step is not shown again. */
async function loadFacts(): Promise<Facts> {
  const [checklist, billing, prices] = await Promise.all([
    fetchChecklist().catch(() => null), billingApi.state(true).catch(() => null), billingApi.prices().catch(() => null),
  ])
  return { checklist, billing, prices }
}

export default function GuideTour({ run, setRun, onMenu, onOver }: {
  run: GuideRun; setRun: (r: GuideRun | null) => void; onMenu: (open: boolean) => void; onOver: () => void
}) {
  const { locale } = useLang()
  const t: T = useCallback((k, v) => guideText(locale, k, v), [locale])
  const pathname = usePathname()
  const [facts, setFacts] = useState<Facts | null>(null)
  const { info, mode, step } = run

  const needFacts = mode === 'welcome' || mode === 'visit' || mode === 'choosing'
  useEffect(() => {
    if (!needFacts || facts) return
    let alive = true
    void loadFacts().then((f) => { if (alive) setFacts(f) })
    return () => { alive = false }
  }, [needFacts, facts])

  const modular = modularOf(facts?.billing ?? null)
  const advised = facts && modular ? advisedPlan({ signupHasSite: modular.signupHasSite, checklistPath: facts.checklist?.path ?? null, ordersBucket: info.ordersBucket }, facts.prices) : null
  const steps = useMemo(() => (facts ? guideSteps({
    checklist: facts.checklist, billing: modular && facts.prices ? { state: modular.state, plan: modular.subscription?.plan ?? null } : null, advised,
  }) : null), [facts, modular, advised])
  const index = steps ? resumeIndex(steps, step) : 0
  const now = steps?.[index] ?? null

  const go = useCallback((id: GuideStepId) => { saveGuide('started', id); setRun({ info, mode: 'visit', step: id }) }, [info, setRun])
  const pause = useCallback(() => { onMenu(false); setFacts(null); setRun({ info, mode: 'paused', step: now?.id ?? step }) }, [info, now, onMenu, setRun, step])
  const skip = useCallback(() => {
    onMenu(false); saveGuide('skipped', now?.id ?? step); onOver(); setRun(null)
    toast(t('ui.skipped', { help: tx('Aide'), again: tx('Revoir la visite guidée') }), { duration: 7000 })
  }, [now, onMenu, onOver, setRun, step, t])
  // « Commencer » pressed before his steps were known: the first one is saved as soon as they are.
  useEffect(() => { if (mode === 'visit' && !step && now) go(now.id) }, [mode, step, now, go])
  const finish = useCallback((next: 'choosing' | 'end') => { onMenu(false); saveGuide('done', now?.id ?? step); onOver(); setRun({ info, mode: next, step: now?.id ?? step }) }, [info, now, onMenu, onOver, setRun, step])

  let body: React.ReactNode = null
  if (mode === 'welcome') {
    body = <GuideWelcome name={info.name} shop={info.shop} steps={steps?.length ?? null} onSkip={skip}
      onStart={() => { if (steps) go(steps[0]!.id); else setRun({ info, mode: 'visit', step: null }) }} />
  } else if (mode === 'paused') {
    body = <Resume t={t} high={pathname.startsWith('/store')} onResume={() => { setFacts(null); setRun({ info, mode: 'visit', step }) }} onClose={skip} />
  } else if (mode === 'visit') {
    body = now && steps
      ? <Visit key={now.id} t={t} step={now} index={index} total={steps.length} facts={facts!} advised={advised} bucket={info.ordersBucket} onMenu={onMenu}
          onNext={index < steps.length - 1 ? () => go(steps[index + 1]!.id) : () => finish(now.id === 'plan' && modular?.state === 'none' ? 'choosing' : 'end')}
          onBack={index > 0 ? () => go(steps[index - 1]!.id) : null}
          onUse={() => (now.id === 'plan' ? finish('choosing') : pause())} onPause={pause} onSkip={skip} />
      : <><div className="gt-dim" /><Loading t={t} onSkip={skip} /></>
  } else if (mode === 'choosing') {
    body = <Choosing t={t} advised={advised} onChosen={() => setRun({ info, mode: 'end', step })} onLeave={() => setRun(null)} />
  } else {
    body = <End t={t} name={info.name} onClose={() => setRun(null)} />
  }
  return createPortal(<div className="gt">{body}<style>{CSS}</style></div>, document.body)
}

// ─── One step ────────────────────────────────────────────────────────────────────────────────────

const boxOf = (el: Element): Box => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom } }
/** The elements of the first target list that has something drawn on the page. */
function targetsOf(step: GuideStep): HTMLElement[] {
  for (const list of step.targets) {
    const els = list.flatMap((id) => [...document.querySelectorAll<HTMLElement>(`[data-guide="${id}"]`)]).filter((e) => e.offsetWidth > 0 && e.offsetHeight > 0)
    if (els.length) return els
  }
  return []
}
const USABLE = 'a,button,input,select,textarea,label,[role="button"]'

function Visit({ t, step, index, total, facts, advised, bucket, onMenu, onNext, onBack, onUse, onPause, onSkip }: {
  t: T; step: GuideStep; index: number; total: number; facts: Facts; advised: ReturnType<typeof advisedPlan>; bucket: string | null
  onMenu: (open: boolean) => void; onNext: () => void; onBack: (() => void) | null; onUse: () => void; onPause: () => void; onSkip: () => void
}) {
  const { locale } = useLang()
  const router = useRouter()
  const pathname = usePathname()
  const here = pathname === step.path
  /** wait: page or element not there yet; on: framed; alone: the element never came, the message stands alone. */
  const [phase, setPhase] = useState<'wait' | 'on' | 'alone'>('wait')
  const [slow, setSlow] = useState(false)
  const bubble = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const line = useRef<SVGPathElement>(null)
  const head = useRef<SVGPathElement>(null)
  const walls = useRef<(HTMLDivElement | null)[]>([])
  const arrived = useRef(false)

  // The page of the step; a page the merchant opens himself afterwards pauses the visit instead of pulling him back.
  useEffect(() => {
    if (here) { arrived.current = true; return }
    if (arrived.current) onPause()
    else router.push(step.path)
  }, [here]) // eslint-disable-line react-hooks/exhaustive-deps -- one move per step
  useEffect(() => { const id = setTimeout(() => setSlow(true), 450); return () => clearTimeout(id) }, [])

  // On a phone the menu opens for its steps and closes for the others (the shell closes it on each page change).
  useEffect(() => { if (here) onMenu(!!step.menu && window.innerWidth <= PHONE) }, [here, step.menu, onMenu])

  // The frame, the message and the arrow follow the element. Nothing is written while nothing moves.
  useLayoutEffect(() => {
    if (!here) return
    let raf = 0, last = '', shown = false, scrolled = false, lostAt = 0, goneAt = 0, still = 0, lastStay = ''
    const began = performance.now()
    const bring = (els: HTMLElement[]) => {
      const first = els[0]!
      first.style.scrollMarginTop = `${step.menu ? 10 : TOPBAR + 18}px`
      first.scrollIntoView({ block: 'start', inline: 'nearest', behavior: reduced() ? 'auto' : 'smooth' })
    }
    const frame = () => {
      raf = requestAnimationFrame(frame)
      const b = bubble.current
      if (!b) return
      const vw = document.documentElement.clientWidth, vh = window.innerHeight
      const phone = window.innerWidth <= PHONE
      const top = step.menu && phone ? 4 : TOPBAR + 2
      const els = targetsOf(step)
      // The menu scrolls inside itself: only its visible part is framed, never the bar under it.
      const nav = step.menu ? els[0]?.closest('nav') : null
      const raw = union(els.map(boxOf)), box = clipTo(raw, nav ? boxOf(nav) : null)
      const size = { w: b.offsetWidth, h: b.offsetHeight }
      if (!box) {
        // Not there yet, or gone for a moment while the page draws its data.
        if (!goneAt) goneAt = performance.now()
        if (performance.now() - (shown ? goneAt : began) < (shown ? 1500 : 6000)) return
        if (last !== 'alone') { last = 'alone'; setPhase('alone'); b.style.left = `${(vw - size.w) / 2}px`; b.style.top = `${Math.max(12, (vh - size.h) / 2)}px` }
        return
      }
      goneAt = 0
      if (last === 'alone') { shown = false; scrolled = false }
      if (!scrolled) {
        scrolled = true
        const p = place(box, size, vw, vh, top)
        const whole = p.hole.top <= box.top && p.hole.bottom >= box.bottom
        if (!whole || !onScreen(box, vw, vh, top)) bring(els)
      }
      const seen = onScreen(box, vw, vh, top)
      // Scrolled away (or the menu closed): bring it back once it has been out of sight for a moment.
      if (seen) lostAt = 0
      else if (!lostAt) lostAt = performance.now()
      else if (performance.now() - lostAt > 900) { lostAt = 0; if (step.menu && phone) onMenu(true); bring(els) }
      if (!shown) {
        // Shown once it has stopped moving (page scrolled to it, menu sliding in), so the message never jumps sides.
        const stay = `${Math.round(box.left)}|${Math.round(raw!.top)}`
        still = seen && stay === lastStay ? still + 1 : 0
        lastStay = stay
        if (still < 5) return
        shown = true; setPhase('on')
      }
      const key = `${box.left}|${box.top}|${box.right}|${box.bottom}|${size.w}|${size.h}|${vw}|${vh}`
      if (key === last) return
      last = key
      const { hole, bubble: at, arrow } = place(box, size, vw, vh, top)
      b.style.left = `${at.left}px`; b.style.top = `${at.top}px`
      const set = (e: HTMLElement | null, x: number, y: number, w: number, h: number) => {
        if (e) { e.style.left = `${x}px`; e.style.top = `${y}px`; e.style.width = `${Math.max(0, w)}px`; e.style.height = `${Math.max(0, h)}px` }
      }
      set(ring.current, hole.left, hole.top, hole.right - hole.left, hole.bottom - hole.top)
      set(walls.current[0]!, 0, 0, vw + 20, hole.top)
      set(walls.current[1]!, 0, hole.bottom, vw + 20, vh - hole.bottom)
      set(walls.current[2]!, 0, hole.top, hole.left, hole.bottom - hole.top)
      set(walls.current[3]!, hole.right, hole.top, vw + 20 - hole.right, hole.bottom - hole.top)
      const { x1, y1, cx, cy, x2, y2 } = arrow
      line.current?.setAttribute('d', `M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}`)
      const a = Math.atan2(y2 - cy, x2 - cx), wing = (d: number) => `${x2 - 13 * Math.cos(a + d)} ${y2 - 13 * Math.sin(a + d)}`
      head.current?.setAttribute('d', `M${wing(0.55)} L${x2} ${y2} L${wing(-0.55)}`)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [here, step, onMenu])

  // Using what is framed = the merchant takes over.
  useEffect(() => {
    let pressed = false
    const inside = (e: Event) => e.target instanceof Element && !!e.target.closest(USABLE) && targetsOf(step).some((x) => x.contains(e.target as Node))
    const down = (e: Event) => { pressed = inside(e) }
    const used = (e: Event) => { if (inside(e) && (e.type === 'click' || pressed)) setTimeout(onUse, 0) }
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('focusin', used)
    document.addEventListener('click', used)
    return () => { document.removeEventListener('pointerdown', down, true); document.removeEventListener('focusin', used); document.removeEventListener('click', used) }
  }, [step, onUse])

  // Keyboard: the focus goes to the message (read out by screen readers) and stays in it; Enter and arrows move, Escape pauses.
  const ready = phase !== 'wait'
  useEffect(() => { if (ready) bubble.current?.focus({ preventScroll: true }) }, [ready])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const ahead = locale === 'ar' ? 'ArrowLeft' : 'ArrowRight', behind = locale === 'ar' ? 'ArrowRight' : 'ArrowLeft'
      if (e.key === 'Escape') { e.preventDefault(); onPause() }
      else if (ready && (e.key === ahead || (e.key === 'Enter' && document.activeElement === bubble.current))) { e.preventDefault(); onNext() }
      else if (e.key === behind && ready && onBack) { e.preventDefault(); onBack() }
      else if (e.key === 'Tab' && bubble.current) {
        const items = [...bubble.current.querySelectorAll<HTMLElement>('button')]
        if (!items.length) return
        const at = items.indexOf(document.activeElement as HTMLElement)
        e.preventDefault()
        // From the message itself, Tab goes to the main button first.
        items[at < 0 ? items.length - 1 : (at + (e.shiftKey ? -1 : 1) + items.length) % items.length]!.focus()
      }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [locale, ready, onNext, onBack, onPause])

  const m = message(step, { t, facts, advised, bucket })
  const Fwd = locale === 'ar' ? ArrowLeft : ArrowRight
  return (
    <>
      <div className="gt-dim" data-off={phase === 'on'} />
      {[0, 1, 2, 3].map((i) => <div key={i} ref={(e) => { walls.current[i] = e }} className="gt-wall" />)}
      <div ref={ring} className="gt-ring" data-on={phase === 'on'} aria-hidden />
      <svg className="gt-arrow" data-on={phase === 'on'} aria-hidden><path ref={line} className="gt-line" /><path ref={head} className="gt-head" /></svg>
      {phase === 'wait' && slow && <Loading t={t} onSkip={onSkip} />}
      <div ref={bubble} role="dialog" tabIndex={-1} aria-labelledby="gt-title" aria-describedby="gt-body" className="gt-bubble" data-on={ready} data-step={step.id}>
        <div className="gt-top">
          <span className="gt-count">{t('ui.step', { i: index + 1, n: total })}</span>
          <button type="button" className="gt-x" onClick={onSkip}>{t('ui.skip')}</button>
        </div>
        <div className="gt-bar" aria-hidden><span style={{ width: `${((index + 1) / total) * 100}%` }} /></div>
        <h2 id="gt-title">{m.title}</h2>
        <div id="gt-body">
          {m.body && <p>{m.body}</p>}
          {m.items && <ul>{m.items.map((i) => <li key={i.label}><b>{i.label}</b> : {i.text}</li>)}</ul>}
          {m.note && <p className="gt-note">{m.note}</p>}
        </div>
        <div className="gt-actions">
          {onBack && <button type="button" className="gt-back" onClick={onBack} aria-label={t('ui.back')}>{locale === 'ar' ? <ArrowRight size={18} /> : <ArrowLeft size={18} />}</button>}
          {step.doable && (m.help
            ? <button type="button" className="gt-ghost" onClick={() => { onPause(); router.push(m.help!) }}>{t('ui.help')}</button>
            : <button type="button" className="gt-ghost" onClick={() => { const box = targetsOf(step)[0], el = box?.matches(USABLE) ? box : box?.querySelector<HTMLElement>(USABLE); onPause(); setTimeout(() => el?.focus(), 60) }}>{t('ui.now')}</button>)}
          <button type="button" className="gt-next" onClick={onNext}>{m.next ?? t('ui.next')}{!m.next && <Fwd size={17} aria-hidden />}</button>
        </div>
      </div>
    </>
  )
}

interface Message { title: string; body?: string; items?: { label: string; text: string }[]; note?: string; next?: string; help?: string }

/** The label written in the menu for a page, or null when the menu does not show it (Essentiel hides the Sellio store pages). */
function navLabel(href: string): string | null {
  return document.querySelector(`.shell-nav nav a[href="${href}"] span`)?.textContent?.trim() || null
}
const MENU: Partial<Record<GuideStepId, string[]>> = {
  'menu-sales': ['/orders', '/logs', '/returns', '/equipe'],
  'menu-clients': ['/clients', '/avis', '/blacklist', '/agent-ia'],
  'menu-store': ['/store', '/ma-boutique', '/stock', '/offers', '/coupons'],
  'menu-money': ['/cash', '/profit', '/billing', '/credits', '/analytics'],
}

function message(step: GuideStep, { t, facts, advised, bucket }: { t: T; facts: Facts; advised: ReturnType<typeof advisedPlan>; bucket: string | null }): Message {
  const id = step.id
  if (MENU[id]) {
    return { title: t(`${id}.title` as GuideKey), items: MENU[id]!.flatMap((href) => { const label = navLabel(href); return label ? [{ label, text: t(`${id}.${href}` as GuideKey) }] : [] }) }
  }
  if (id === 'carrier') {
    const c = facts.checklist?.carrierChoice ?? null
    if (c?.supported && c.name) return { title: t('carrier.title.named', { carrier: c.name }), body: t('carrier.body.named', { carrier: c.name }) }
    if (c && !c.supported) {
      return { title: t('carrier.title'), body: c.name ? t('carrier.body.other', { carrier: c.name, linked: LINKED_CARRIERS }) : t('carrier.body.unknown', { linked: LINKED_CARRIERS }), help: '/configuration/livraison' }
    }
    return { title: t('carrier.title'), body: t('carrier.body') }
  }
  if (id === 'help') return { title: t('help.title', { help: tx('Aide') }), body: t('help.body') }
  if (id !== 'plan') return { title: t(`${id}.title` as GuideKey), body: t(`${id}.body` as GuideKey) }

  // Facturation: the advice while no plan is chosen, else what the page says about his plan.
  const b = modularOf(facts.billing), prices = facts.prices
  const plan = b?.subscription?.plan ?? null
  if (!b || !prices || (b.state !== 'none' && !plan)) return { title: tx('Facturation'), body: t('plan.other'), next: t('ui.end') }
  if (b.state !== 'none') {
    const pay = b.state === 'setup' && plan !== 'site_pct'
    return {
      title: t('plan.title.mine', { plan: tx(PLAN_NAME[plan!]) }), next: t('ui.end'),
      body: b.state === 'active' ? t('plan.active') : pay && b.banner.subscription.paymentDeclared ? t('plan.checking') : pay ? t('plan.pay', { pay: tx('Payer maintenant') }) : t('plan.other'),
    }
  }
  const loc = intlLocale()
  const essentiel = dh(prices.plans.essentiel, loc), flat = dh(prices.plans.site_flat, loc), pct = pctText(prices.siteCommissionRate, loc).replace(' ', '\u00a0')
  const note = t('plan.yours'), next = t('plan.choose')
  if (!advised) {
    return { title: t('plan.title.unknown'), note, next, items: [
      { label: tx(PLAN_NAME.essentiel), text: t('plan.unknown.site', { essentiel }) }, { label: tx(PLAN_NAME.site_pct), text: t('plan.unknown.store', { pct }) },
    ] }
  }
  const sales = breakEvenSales(prices), basket = breakEvenOrder(prices, bucket)
  return {
    title: t('plan.title', { plan: tx(PLAN_NAME[advised]) }), note, next,
    body: advised === 'essentiel' ? t('plan.essentiel', { essentiel })
      : advised === 'site_flat' ? t('plan.site_flat', { bucket: bucket ?? '', flat, pct, basket: dh(basket ?? 0, loc) })
        : t('plan.site_pct', { pct, example: dh(EXAMPLE_ORDER * prices.siteCommissionRate, loc), order: dh(EXAMPLE_ORDER, loc), flat, sales: dh(sales ?? 0, loc) }),
  }
}
/** The order used as an example of the commission (DH). */
const EXAMPLE_ORDER = 300

// ─── Around the visit ────────────────────────────────────────────────────────────────────────────

function Loading({ t, onSkip }: { t: T; onSkip: () => void }) {
  return (
    <div className="gt-wait" role="status">
      <Loader2 size={18} className="animate-spin" aria-hidden /> {t('ui.loading')}
      <button type="button" className="gt-x" onClick={onSkip}>{t('ui.skip')}</button>
    </div>
  )
}

function Resume({ t, high, onResume, onClose }: { t: T; high: boolean; onResume: () => void; onClose: () => void }) {
  return (
    <section aria-label={t('ui.resumeTitle')} className="gt-pill" data-high={high}>
      <Compass size={20} aria-hidden />
      <span>{t('ui.resumeTitle')}</span>
      <button type="button" className="gt-resume" onClick={onResume}>{t('ui.resume')}</button>
      <button type="button" className="gt-close" onClick={onClose} aria-label={t('ui.close')}><X size={17} /></button>
    </section>
  )
}

/** He chooses on the page itself; the advised plan keeps its mark. Once a plan is chosen, the last card. */
function Choosing({ t, advised, onChosen, onLeave }: { t: T; advised: ReturnType<typeof advisedPlan>; onChosen: () => void; onLeave: () => void }) {
  const pathname = usePathname()
  const mark = useRef<HTMLDivElement>(null)
  useEffect(() => { if (pathname !== '/billing') onLeave() }, [pathname]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let raf = 0
    const frame = () => {
      raf = requestAnimationFrame(frame)
      const el = advised ? document.querySelector<HTMLElement>(`[data-guide="plan-${advised}"]`) : null
      const m = mark.current
      if (!m) return
      // Under a window of the page (confirmation, payment): the mark leaves the place to it.
      if (!el || document.querySelector('[role="dialog"][aria-modal="true"]')) { m.style.display = 'none'; return }
      const r = el.getBoundingClientRect()
      m.style.display = 'block'
      m.style.left = `${r.left - 3}px`; m.style.top = `${r.top - 3}px`; m.style.width = `${r.width + 6}px`; m.style.height = `${r.height + 6}px`
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [advised])
  useEffect(() => {
    let calm = 0, alive = true
    const id = setInterval(() => {
      void billingApi.state().then((s) => {
        const m = modularOf(s)
        // Chosen, and neither its confirmation nor its payment is open any more (two looks in a row).
        calm = m && m.state !== 'none' && !document.querySelector('[role="dialog"][aria-modal="true"]') ? calm + 1 : 0
        if (alive && calm >= 2) { alive = false; onChosen() }
      }).catch(() => {})
    }, 1200)
    return () => { alive = false; clearInterval(id) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (!advised) return null
  return <div ref={mark} className="gt-mark" style={{ display: 'none' }}><span>{t('plan.badge')}</span></div>
}

function End({ t, name, onClose }: { t: T; name: string | null; onClose: () => void }) {
  const router = useRouter()
  const [f, setF] = useState<Facts | null>(null)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { let alive = true; void loadFacts().then((x) => { if (alive) setF(x) }); return () => { alive = false } }, [])
  useEffect(() => { if (f) box.current?.focus({ preventScroll: true }) }, [f])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose() }
      if (e.key !== 'Tab' || !box.current) return
      const items = [...box.current.querySelectorAll<HTMLElement>('button')]
      if (!items.length) return
      e.preventDefault()
      const at = items.indexOf(document.activeElement as HTMLElement)
      items[at < 0 ? 0 : (at + (e.shiftKey ? -1 : 1) + items.length) % items.length]!.focus()
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onClose])
  if (!f) return <div className="gt-dim" />
  const b = modularOf(f.billing)
  const plan = b?.subscription?.plan ?? null
  const next = f.checklist && !f.checklist.complete ? f.checklist.next : null
  const copy = next === 'carrier' ? carrierStepCopy(f.checklist?.carrierChoice ?? null) : next ? { ...STEP_COPY[next], titleVars: undefined } : null
  const action = copy?.action ?? null
  return (
    <>
      <div className="gt-dim" />
      <div ref={box} role="dialog" tabIndex={-1} aria-modal="true" aria-labelledby="gt-title" className="gt-end">
        <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden><circle cx="32" cy="32" r="30" fill="#FFDE59" /><path d="M19 33.5 28.5 43 46 23.5" fill="none" stroke="#1800AD" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" pathLength={1} /></svg>
        <h2 id="gt-title">{name ? t('end.title', { name }) : t('end.title.none')}</h2>
        <p>{plan && b?.state === 'active' ? `${t('end.active', { plan: tx(PLAN_NAME[plan]) })} ` : plan && b?.state === 'setup' && plan !== 'site_pct' ? `${t('end.pay', { plan: tx(PLAN_NAME[plan]) })} ` : ''}{t('end.body')}</p>
        {copy && action && <p className="gt-nextstep">{t('end.next', { step: tx(copy.title, copy.titleVars) })}</p>}
        <div className="gt-endactions">
          {action && <button type="button" className="gt-next" onClick={() => { onClose(); router.push(action.href) }}>{tx(action.label)}</button>}
          <button type="button" className={action ? 'gt-ghost' : 'gt-next'} onClick={onClose}>{t('end.free')}</button>
        </div>
      </div>
    </>
  )
}

const CSS = `
.gt{font-size:15px;color:var(--text)}
.gt button{font-family:inherit;cursor:pointer}
.gt [role=dialog]{outline:none}
.gt button:focus-visible{outline:3px solid #FFDE59;outline-offset:2px}
.gt-dim{position:fixed;inset:0;z-index:990;background:rgba(13,4,66,.66);transition:opacity .2s}
.gt-dim[data-off=true]{opacity:0;pointer-events:none}
.gt-wall{position:fixed;z-index:991}
.gt-ring{position:fixed;z-index:992;border-radius:16px;pointer-events:none;opacity:0;box-shadow:0 0 0 3px #FFDE59,0 0 0 200vmax rgba(13,4,66,.66)}
.gt-ring[data-on=true]{opacity:1}
.gt-ring::after{content:"";position:absolute;inset:-3px;border-radius:18px;box-shadow:0 0 0 3px rgba(255,222,89,.55);animation:gt-pulse 1.7s ease-out infinite}
.gt-arrow{position:fixed;inset:0;width:100%;height:100%;z-index:993;pointer-events:none}
.gt-arrow path{fill:none;stroke:#FFDE59;stroke-width:5;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))}
.gt-arrow[data-on=false]{visibility:hidden}
.gt-line{stroke-dasharray:9 9;animation:gt-flow .7s linear infinite}
.gt-bubble{max-height:calc(100dvh - 24px);overflow-y:auto;position:fixed;left:12px;top:12px;z-index:994;width:min(372px,calc(100vw - 24px));box-sizing:border-box;padding:14px 16px 16px;border-radius:18px;background:var(--card);box-shadow:0 18px 50px rgba(0,0,0,.34);text-align:start;visibility:hidden}
.gt-bubble[data-on=true]{visibility:visible;animation:gt-in .28s cubic-bezier(.2,.8,.2,1) both}
.gt-top{display:flex;align-items:center;justify-content:space-between;gap:10px}
.gt-count{font-size:12.5px;font-weight:700;color:var(--brand)}
.gt-x{border:0;background:none;padding:8px;margin:-8px;font-size:12.5px;font-weight:600;color:var(--text-muted);text-decoration:underline;text-underline-offset:3px}
.gt-bar{height:4px;border-radius:9px;background:var(--border);overflow:hidden;margin:9px 0 12px}
.gt-bar span{display:block;height:100%;border-radius:9px;background:var(--brand)}
.gt-bubble h2,.gt-end h2{margin:0;font-size:17px;line-height:1.35;font-weight:800;overflow-wrap:anywhere}
.gt-bubble p{margin:6px 0 0;font-size:14.5px;line-height:1.5;color:var(--text)}
.gt-bubble ul{margin:7px 0 0;padding:0;list-style:none;display:flex;flex-direction:column;gap:4px;font-size:14px;line-height:1.4}
.gt-bubble li b{color:var(--brand);font-weight:700}
.gt-bubble .gt-note{font-size:13px;color:var(--text-muted)}
.gt-actions{display:flex;align-items:center;gap:8px;margin-top:14px}
.gt-next{flex:1;min-height:46px;padding:8px 14px;border:0;border-radius:12px;background:#1800AD;color:#fff;font-weight:750;font-size:15px;line-height:1.25;display:inline-flex;align-items:center;justify-content:center;gap:7px}
.gt-ghost{flex:1;min-height:46px;padding:8px 10px;border:1px solid var(--border);border-radius:12px;background:transparent;color:var(--text);font-weight:650;font-size:14px;line-height:1.25}
.gt-back{width:46px;height:46px;flex-shrink:0;border:1px solid var(--border);border-radius:12px;background:transparent;color:var(--text);display:grid;place-items:center}
.gt-wait{position:fixed;z-index:994;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;align-items:center;gap:10px;padding:14px 18px;border-radius:14px;background:var(--card);font-weight:600;white-space:nowrap;max-width:calc(100vw - 24px)}
.gt-pill{position:fixed;z-index:96;bottom:calc(16px + env(safe-area-inset-bottom));inset-inline-start:calc(var(--sidenav-w) + 20px);display:flex;align-items:center;gap:10px;padding:8px 8px 8px 14px;border-radius:999px;background:#1800AD;color:#fff;box-shadow:0 10px 28px rgba(24,0,173,.34);font-size:14px;font-weight:650;animation:gt-in .3s ease-out both}
[dir="rtl"] .gt-pill{padding:8px 14px 8px 8px}
.gt-pill svg{flex-shrink:0;color:#FFDE59}
.gt-pill span{white-space:nowrap}
.gt-resume{height:36px;padding:0 15px;border:0;border-radius:999px;background:#FFDE59;color:#14141A;font-weight:750}
.gt-close{width:34px;height:36px;border:0;background:none;color:#fff;display:grid;place-items:center}
.gt-close svg{color:#fff}
@media (max-width:768px){.gt-pill{inset-inline-start:12px;max-width:calc(100vw - 84px);box-sizing:border-box;gap:8px;font-size:13px;padding-block:6px}.gt-pill>svg{display:none}.gt-pill span{overflow:hidden;text-overflow:ellipsis}.gt-pill[data-high=true]{bottom:calc(74px + env(safe-area-inset-bottom))}}
.gt-mark{position:fixed;z-index:50;border-radius:18px;pointer-events:none;box-shadow:0 0 0 3px #FFDE59}
.gt-mark span{position:absolute;inset-inline-start:14px;top:-15px;padding:4px 11px;border-radius:999px;background:#FFDE59;color:#14141A;font-size:12.5px;font-weight:750;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,.14)}
.gt-end{position:fixed;z-index:994;left:50%;top:50%;transform:translate(-50%,-50%);width:min(400px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow:auto;box-sizing:border-box;padding:26px 20px 20px;border-radius:22px;background:var(--card);text-align:center;box-shadow:0 24px 60px rgba(0,0,0,.36);animation:gt-pop .35s cubic-bezier(.2,1.2,.4,1) both}
.gt-end svg{display:block;margin:0 auto}
.gt-end svg path{stroke-dasharray:1;animation:gt-draw .5s ease-out .25s both}
.gt-end h2{margin-top:14px;font-size:21px}
.gt-end p{margin:8px 0 0;font-size:15px;line-height:1.5;color:var(--text-muted)}
.gt-end .gt-nextstep{color:var(--text);font-weight:700}
.gt-endactions{display:flex;flex-direction:column;gap:8px;margin-top:18px}
.gt-endactions button{flex:none}
@media (max-height:430px){.gt-bubble{width:min(330px,calc(100vw - 24px));padding:10px 14px 12px}.gt-bar{margin:6px 0 8px}.gt-bubble p{font-size:13.5px;line-height:1.4}.gt-actions{margin-top:8px}}
@media print{.gt{display:none}}
@keyframes gt-in{from{opacity:0}to{opacity:1}}
@keyframes gt-pop{from{opacity:0;transform:translate(-50%,-44%) scale(.94)}to{opacity:1;transform:translate(-50%,-50%)}}
@keyframes gt-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes gt-flow{to{stroke-dashoffset:-18}}
@keyframes gt-pulse{0%{opacity:1;transform:none}100%{opacity:0;transform:scale(1.025)}}
@media (prefers-reduced-motion:reduce){.gt *,.gt *::after{animation:none;transition:none}}
`
