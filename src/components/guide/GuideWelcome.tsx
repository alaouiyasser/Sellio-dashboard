'use client'
// The welcome, one shot: the logo comes from far away in depth, its gear lands on it with a glint, the merchant is
// greeted by name; then « Commencer » takes the camera through the gear and out onto his dashboard (stage.ts goes on
// from there). Every button answers from the first image; Enter starts the visit even during the animation.
// prefers-reduced-motion: the same screen, still.
import { useEffect, useLayoutEffect, useRef } from 'react'
import LangSwitcher from '@/components/layout/LangSwitcher'
import { useLang } from '@/components/layout/LanguageProvider'
import { clamp01, dive } from '@/lib/guide-motion'
import { guideText, type GuideKey } from '@/lib/guide-texts'
import { GEAR_HOLE, Logo3D } from './Logo3D'

const OPENS_MS = 900
/** Specks of light at several depths (x %, y %, z px, size px): they give the space its depth when the camera moves. */
const DUST = [[8, 18, -300, 3], [22, 62, 120, 4], [34, 9, -120, 2], [47, 78, -260, 3], [61, 14, 180, 3], [72, 55, -80, 2], [86, 26, -220, 4], [93, 70, 90, 3], [15, 88, -160, 3], [55, 40, -420, 3], [79, 90, 200, 2], [4, 45, 60, 2], [40, 30, -500, 4], [66, 74, -340, 3]] as const

export default function GuideWelcome({ name, shop, steps, leaving, onStart, onSkip, onGone }: {
  name: string | null; shop: string | null; steps: number | null; leaving: boolean; onStart: () => void; onSkip: () => void; onGone: () => void
}) {
  const { locale } = useLang()
  const t = (k: GuideKey, v?: Record<string, string | number>) => guideText(locale, k, v)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { if (!leaving) box.current?.focus({ preventScroll: true }) }, [leaving])
  // The page under it does not scroll, and Tab stays here.
  useEffect(() => {
    if (leaving) return
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onSkip(); return }
      if (e.key === 'Enter' && document.activeElement === box.current) { e.preventDefault(); onStart(); return }
      if (e.key !== 'Tab' || !box.current) return
      const items = [...box.current.querySelectorAll<HTMLElement>('button')]
      const first = items[0]!, last = items[items.length - 1]!
      if (document.activeElement === box.current || !box.current.contains(document.activeElement)) { e.preventDefault(); first.focus() }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', key)
    return () => { document.body.style.overflow = before; document.removeEventListener('keydown', key) }
  }, [leaving, onSkip, onStart])

  // Through the gear: its hole grows until it is the whole screen, and the dashboard is behind it.
  useLayoutEffect(() => {
    const el = box.current
    if (!leaving || !el) return
    const gear = el.querySelector<HTMLElement>('.l3-gear')!.getBoundingClientRect()
    const x = gear.left + gear.width / 2, y = gear.top + gear.height / 2, hole = Math.max(3, gear.width * GEAR_HOLE)
    const far = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)) / hole
    const moved = [...el.querySelectorAll<HTMLElement>('.gw-world')].map((e) => { const r = e.getBoundingClientRect(); e.style.transformOrigin = `${x - r.left}px ${y - r.top}px`; return e })
    const letters = el.querySelectorAll<HTMLElement>('.l3-letters svg'), rest = el.querySelectorAll<HTMLElement>('.g3 svg,.gw-space i')
    let raf = 0, first = 0
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      if (!first) first = now
      const p = clamp01((now - first) / OPENS_MS), near = dive(p, far * 1.06)
      const mask = `radial-gradient(circle at ${x}px ${y}px, transparent ${(hole * near - 1).toFixed(1)}px, #000 ${(hole * near + 1 + near * 0.12).toFixed(1)}px)`
      el.style.setProperty('mask-image', mask); el.style.setProperty('-webkit-mask-image', mask)
      for (const e of moved) { e.style.transform = `scale(${Math.min(near, 40).toFixed(4)})` }
      // The letters pass beside the camera and are gone before they get coarse; the gear goes last.
      for (const l of letters) { l.style.animation = 'none'; l.style.opacity = clamp01((7 - near) / 4).toFixed(3) }
      for (const g of rest) { g.style.animation = 'none'; g.style.opacity = clamp01((28 - near) / 14).toFixed(3) }
      if (p >= 1) { cancelAnimationFrame(raf); onGone() }
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [leaving]) // eslint-disable-line react-hooks/exhaustive-deps -- one way out

  const who = name ?? shop
  const hello = who ? t('hello.name', { name: who }) : t('hello.none')
  // The greeting, then the name: one block each, so an Arabic sentence with a Latin name keeps its order.
  const parts = hello.split(/[\u2068\u2069]/).map((s) => s.trim()).filter(Boolean)
  return (
    <div ref={box} role="dialog" tabIndex={-1} aria-modal={!leaving} aria-hidden={leaving} inert={leaving} aria-labelledby="gw-hello" aria-describedby="gw-body" className="gw" data-leaving={leaving}>
      <i className="gw-beam" aria-hidden />
      <div className="gw-space" aria-hidden><div className="gw-world">
        {DUST.map(([x, y, z, s], i) => <i key={i} style={{ left: `${x}%`, top: `${y}%`, width: s, height: s, transform: `translateZ(${z}px)` }}><b style={{ animationDelay: `${-i * 0.9}s`, background: i % 3 ? '#fff' : '#FFDE59' }} /></i>)}
      </div></div>
      <div className="gw-in">
        <div className="gw-scene"><div className="gw-world"><div className="gw-sway"><Logo3D /></div></div></div>
        <div className="gw-words">
          <h1 id="gw-hello" className="gw-hello">{parts.map((s, i) => <span key={i} className={`gw-r${parts.length > 1 && s === who ? ' gw-name' : ''}`} style={{ animationDelay: `${0.72 + i * 0.13}s` }}>{i > 0 && ' '}{s}</span>)}</h1>
          <p className="gw-shop gw-r" style={{ animationDelay: '1.02s' }}>{name && shop && shop !== name ? t('hello.shop', { shop }) : t('hello.ready')}</p>
          <p id="gw-body" className="gw-body gw-r" style={{ animationDelay: '1.1s' }}>{steps ? t('hello.body', { n: steps }) : '\u00a0'}</p>
          <div className="gw-actions gw-r" style={{ animationDelay: '1.2s' }}>
            <button type="button" className="gw-start" onClick={onStart}>{t('hello.start')}</button>
            <button type="button" className="gw-skip" onClick={onSkip}>{t('hello.skip')}</button>
          </div>
          <div className="gw-lang gw-r" style={{ animationDelay: '1.32s' }}><LangSwitcher inline /></div>
        </div>
      </div>
    </div>
  )
}
