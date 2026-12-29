'use client'
// First-visit guide: the welcome, then the visit (a frame around one thing at a time, a message and an arrow to it),
// the choice of the plan and the last card. Loaded only for a merchant who has a visit to see (GuideHost).
//
// Never a trap:
// - what is framed stays usable: using it hands the page to the merchant and leaves a small « Reprendre » behind;
// - the frame, the message and the arrow follow the real element at every frame (scroll, menu, rotation, late data);
//   one light and one message glide from step to step (stage.ts), and « Suivant » answers at once, even mid-move;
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
import { RUN } from '@/lib/guide-motion'
import { guideText, type GuideKey } from '@/lib/guide-texts'
import {
  advisedPlan, breakEvenOrder, breakEvenSales, dh, guideSteps, resumeIndex, type GuideStep, type GuideStepId,
} from '@/lib/guide'
import type { GuideRun } from './GuideHost'
import GuideWelcome from './GuideWelcome'
import { CSS } from './guide-css'
import { runLight, sheet } from './light'
import { Gear3D } from './Logo3D'
import { PHONE, bow, leanBack, reduced, runStage, targetsOf, type Live } from './stage'

interface Facts { checklist: Checklist | null; billing: BillingState | null; prices: Prices | null }
type T = (k: GuideKey, v?: Record<string, string | number>) => string

const modularOf = (b: BillingState | null) => (b?.model === 'modular' ? b : null)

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

  // The welcome opens onto the dashboard: it stays a moment over the first step while the camera goes through it.
  const [opening, setOpening] = useState(false)
  const leaveWelcome = (then: () => void) => { if (!reduced()) setOpening(true); then() }
  const welcome = mode === 'welcome' || opening
    ? <GuideWelcome key="welcome" name={info.name} shop={info.shop} steps={steps?.length ?? null} leaving={mode !== 'welcome'} onGone={() => setOpening(false)} onSkip={skip}
        onStart={() => leaveWelcome(() => { if (steps) go(steps[0]!.id); else setRun({ info, mode: 'visit', step: null }) })} />
    : null

  let body: React.ReactNode = null
  if (mode === 'welcome') body = null
  else if (mode === 'paused') {
    body = <Resume t={t} high={pathname.startsWith('/store')} onResume={() => { setFacts(null); setRun({ info, mode: 'visit', step }) }} onClose={skip} />
  } else if (mode === 'visit') {
    body = now && steps
      ? <Visit key="visit" t={t} step={now} index={index} total={steps.length} facts={facts!} advised={advised} bucket={info.ordersBucket} opening={opening} ahead={steps[index + 1]?.path ?? null} onMenu={onMenu}
          onNext={index < steps.length - 1 ? () => go(steps[index + 1]!.id) : () => finish(now.id === 'plan' && modular?.state === 'none' ? 'choosing' : 'end')}
          onBack={index > 0 ? () => go(steps[index - 1]!.id) : null}
          onUse={() => (now.id === 'plan' ? finish('choosing') : pause())} onPause={pause} onSkip={skip} />
      : <><div className="gt-dim" /><Loading t={t} onSkip={skip} /></>
  } else if (mode === 'choosing') {
    body = <Choosing t={t} advised={advised} onChosen={() => setRun({ info, mode: 'end', step })} onLeave={() => setRun(null)} />
  } else {
    body = <End t={t} name={info.name} onClose={() => setRun(null)} />
  }
  return createPortal(<div className="gt">{body}{welcome}<style data-guide-css="">{CSS}</style></div>, document.body)
}

// ─── One step ────────────────────────────────────────────────────────────────────────────────────

const USABLE = 'a,button,input,select,textarea,label,[role="button"]'

function Visit({ t, step, index, total, facts, advised, bucket, opening, ahead, onMenu, onNext, onBack, onUse, onPause, onSkip }: {
  t: T; step: GuideStep; index: number; total: number; facts: Facts; advised: ReturnType<typeof advisedPlan>; bucket: string | null
  /** The welcome is still opening onto the page. */
  opening: boolean
  /** The page of the next step, loaded in advance. */
  ahead: string | null
  onMenu: (open: boolean) => void; onNext: () => void; onBack: (() => void) | null; onUse: () => void; onPause: () => void; onSkip: () => void
}) {
  const { locale } = useLang()
  const router = useRouter()
  const pathname = usePathname()
  const here = pathname === step.path
  const [shown, setShown] = useState(false)
  const [slow, setSlow] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const bubble = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const arrived = useRef<GuideStepId | null>(null)
  const asked = useRef({ path: '', at: 0 })

  // The page of the step; a page the merchant opens himself afterwards pauses the visit instead of pulling him back.
  useEffect(() => {
    if (here) { arrived.current = step.id; return }
    // A page asked for by an earlier step that only comes now (« Suivant » pressed quickly) is not his.
    const late = asked.current.path === pathname && Date.now() - asked.current.at < 5000
    if (arrived.current === step.id && !late) { onPause(); return }
    if (!late) asked.current = { path: step.path, at: Date.now() }
    router.push(step.path)
  }, [here, step.id]) // eslint-disable-line react-hooks/exhaustive-deps -- one move per step
  useEffect(() => { if (ahead) router.prefetch(ahead) }, [ahead, router])
  useEffect(() => { const id = setTimeout(() => setSlow(true), 900); return () => clearTimeout(id) }, [])

  // On a phone the menu opens for its steps and closes for the others (the shell closes it on each page change).
  useEffect(() => { if (here) onMenu(!!step.menu && window.innerWidth <= PHONE) }, [here, step.menu, onMenu])

  // The light, the message, the arrow and the camera (stage.ts): one loop for the whole visit, told of each new step.
  const live = useRef<Live>({ step, here, rtl: locale === 'ar', onMenu, onShown: () => setShown(true) })
  useLayoutEffect(() => { live.current = { step, here, rtl: locale === 'ar', onMenu, onShown: () => setShown(true) } })
  useLayoutEffect(() => {
    const at = <E extends Element>(q: string) => root.current!.querySelector<E>(q)!
    return runStage({
      root: root.current!, ring: at('.gt-ring'), veil: at('.gt-veil'), shield: at('.gt-shield'), shade: at('.gt-shade'), walls: [...root.current!.querySelectorAll<HTMLElement>('.gt-wall')], lines: at('.gt-lines'),
      bubble: bubble.current!, top: at('.gt-top'), content: at('.gt-text'), foot: at('.gt-actions'),
    }, live, opening && !reduced() ? 420 : 0)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- one loop

  // The text of the step before fades out over the new one.
  const said = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const old = said.current, now = content.current!.querySelector<HTMLElement>('.gt-say')
    said.current = now
    if (!old || old === now || reduced()) return
    const ghost = old.cloneNode(true) as HTMLElement
    ghost.classList.replace('gt-say', 'gt-said'); ghost.setAttribute('aria-hidden', 'true')
    for (const e of [ghost, ...ghost.querySelectorAll('[id]')]) e.removeAttribute('id')
    content.current!.append(ghost)
    const gone = setTimeout(() => ghost.remove(), 200)
    return () => { clearTimeout(gone); ghost.remove() }
  }, [step.id])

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
  const ready = shown
  useEffect(() => { if (ready) bubble.current?.focus({ preventScroll: true }) }, [ready, step.id])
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
    <div ref={root} className="gt-stage">
      <div className="gt-veil" aria-hidden />
      <div className="gt-ring" data-on={false} aria-hidden />
      {[0, 1, 2, 3].map((i) => <div key={i} className="gt-wall" />)}
      <div className="gt-shield" />
      <div className="gt-shade" aria-hidden />
      <canvas className="gt-lines" aria-hidden />
      {!shown && slow && <Loading t={t} onSkip={onSkip} />}
      <div ref={bubble} role="dialog" tabIndex={-1} aria-labelledby="gt-title" aria-describedby="gt-body" className="gt-card gt-bubble" data-step={step.id}>
        <div className="gt-top">
          <span className="gt-count">{t('ui.step', { i: index + 1, n: total })}</span>
          <button type="button" className="gt-x" onClick={onSkip}>{t('ui.skip')}</button>
          <div className="gt-bar" aria-hidden><span style={{ transform: `scaleX(${(index + 1) / total})` }} /></div>
        </div>
        <div className="gt-mid"><div ref={content} className="gt-text">
          <div key={step.id} className="gt-say">
            <h2 id="gt-title">{m.title}</h2>
            <div id="gt-body">
              {m.body && <p>{m.body}</p>}
              {m.items && <ul>{m.items.map((i) => <li key={i.label}><b>{i.label}</b> : {i.text}</li>)}</ul>}
              {m.note && <p className="gt-note">{m.note}</p>}
            </div>
          </div>
        </div></div>
        <div className="gt-actions">
          {onBack && <button type="button" className="gt-back" onClick={onBack} aria-label={t('ui.back')}>{locale === 'ar' ? <ArrowRight size={18} /> : <ArrowLeft size={18} />}</button>}
          {step.doable && (m.help
            ? <button type="button" className="gt-ghost" onClick={() => { onPause(); router.push(m.help!) }}>{t('ui.help')}</button>
            : <button type="button" className="gt-ghost" onClick={() => { const box = targetsOf(step)[0], el = box?.matches(USABLE) ? box : box?.querySelector<HTMLElement>(USABLE); onPause(); setTimeout(() => el?.focus(), 60) }}>{t('ui.now')}</button>)}
          <button type="button" className="gt-next" onClick={onNext}>{m.next ?? t('ui.next')}{!m.next && <Fwd size={17} aria-hidden />}</button>
        </div>
      </div>
    </div>
  )
}

interface Message { title: string; body?: string; items?: { label: string; text: string }[]; note?: string; next?: string; help?: string }

/** The label written in the menu for a page, or null when the menu does not show it (Essentiel hides the Sellio store pages). */
function navLabel(href: string): string | null {
  return document.querySelector(`.shell-nav nav a[href="${href}"] span`)?.textContent?.trim() || null
}
const MENU: Partial<Record<GuideStepId, string[]>> = {
  // « Offres » left the menu on 29 Dec 2026 (lib/hidden-pages.ts); navLabel() would skip it anyway.
  'menu-sales': ['/orders', '/coupons', '/equipe'],
  'menu-clients': ['/clients', '/avis', '/blacklist', '/agent-ia', '/logs'],
  'menu-store': ['/store', '/ma-boutique', '/stock', '/returns'],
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

/** Room around the mark for the glow of its light. */
const MARGIN = 12
/** He chooses on the page itself; the advised plan keeps its mark. Once a plan is chosen, the last card. */
function Choosing({ t, advised, onChosen, onLeave }: { t: T; advised: ReturnType<typeof advisedPlan>; onChosen: () => void; onLeave: () => void }) {
  const pathname = usePathname()
  const mark = useRef<HTMLDivElement>(null)
  const light = useRef<HTMLCanvasElement>(null)
  useEffect(() => { if (pathname !== '/billing') onLeave() }, [pathname]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let raf = 0
    const calm = reduced()
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const el = advised ? document.querySelector<HTMLElement>(`[data-guide="plan-${advised}"]`) : null
      const m = mark.current
      if (!m) return
      // Under a window of the page (confirmation, payment): the mark leaves the place to it.
      // Nor once the plan is chosen: its card then says « Votre formule » and has no button left.
      if (!el || !el.querySelector('button') || document.querySelector('[role="dialog"][aria-modal="true"]')) { m.style.display = 'none'; return }
      const r = el.getBoundingClientRect()
      m.style.display = 'block'
      m.style.left = `${r.left - 3}px`; m.style.top = `${r.top - 3}px`; m.style.width = `${r.width + 6}px`; m.style.height = `${r.height + 6}px`
      const ctx = calm ? null : light.current && sheet(light.current, r.width + 6 + 2 * MARGIN, r.height + 6 + 2 * MARGIN)
      if (ctx) runLight(ctx, MARGIN, MARGIN, r.width + 6, r.height + 6, 16, (now / 1000) * RUN, 1, true)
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
  return (
    <div ref={mark} className="gt-mark" style={{ display: 'none' }}>
      <canvas ref={light} aria-hidden />
      <span>{t('plan.badge')}</span>
    </div>
  )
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
  const ready = !!f
  useEffect(() => (ready ? leanBack() : undefined), [ready])
  useLayoutEffect(() => { const el = box.current; return ready && el ? () => bow(el) : undefined }, [ready])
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
        <div className="gt-trophy" aria-hidden>
          <i className="gt-halo" />{[...'12345678'].map((n) => <i key={n} className="gt-mote" />)}
          <Gear3D solid><path d="M521 45.5 533.5 58 557 32" fill="none" stroke="#1800AD" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" pathLength={1} className="gt-check" /></Gear3D>
        </div>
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
