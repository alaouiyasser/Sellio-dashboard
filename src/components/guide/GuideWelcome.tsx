'use client'
// The welcome: the Sellio logo writes itself, its gear drops in turning, then the merchant is greeted by name.
// About a second in all, Enter starts the visit even during the animation, and
// prefers-reduced-motion shows the same screen still.
import { useEffect, useRef } from 'react'
import { WORDMARK_GEAR, WORDMARK_GEAR_HOLE, WORDMARK_LETTERS, WORDMARK_VIEWBOX } from '@/components/layout/wordmark-paths'
import LangSwitcher from '@/components/layout/LangSwitcher'
import { useLang } from '@/components/layout/LanguageProvider'
import { guideText, type GuideKey } from '@/lib/guide-texts'

const { w, h } = WORDMARK_VIEWBOX

function Logo() {
  return (
    <svg role="img" aria-label="Sellio" viewBox={`0 -10 ${w} ${h + 10}`} className="gw-logo">
      <path d={WORDMARK_LETTERS} fill="#fff" className="gw-letters" />
      <g className="gw-drop"><g className="gw-spin" style={{ transformOrigin: `${WORDMARK_GEAR_HOLE.cx}px ${WORDMARK_GEAR_HOLE.cy}px` }}>
        <g fill="none" stroke="#FFDE59" strokeWidth={7} strokeLinejoin="round">
          <path d={WORDMARK_GEAR} /><circle cx={WORDMARK_GEAR_HOLE.cx} cy={WORDMARK_GEAR_HOLE.cy} r={WORDMARK_GEAR_HOLE.r} />
        </g>
      </g></g>
    </svg>
  )
}

export default function GuideWelcome({ name, shop, steps, onStart, onSkip }: {
  name: string | null; shop: string | null; steps: number | null; onStart: () => void; onSkip: () => void
}) {
  const { locale } = useLang()
  const t = (k: GuideKey, v?: Record<string, string | number>) => guideText(locale, k, v)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.focus({ preventScroll: true }) }, [])
  // The page under it does not scroll, and Tab stays here.
  useEffect(() => {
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
  }, [onSkip, onStart])

  const who = name ?? shop
  return (
    <div ref={box} role="dialog" tabIndex={-1} aria-modal="true" aria-labelledby="gw-hello" aria-describedby="gw-body" className="gw">
      <span className="gw-ring gw-ring1" aria-hidden /><span className="gw-ring gw-ring2" aria-hidden />
      <div className="gw-in">
        <Logo />
        <h1 id="gw-hello" className="gw-hello">{who ? t('hello.name', { name: who }) : t('hello.none')}</h1>
        <p className="gw-shop">{name && shop && shop !== name ? t('hello.shop', { shop }) : t('hello.ready')}</p>
        <p id="gw-body" className="gw-body">{steps ? t('hello.body', { n: steps }) : '\u00a0'}</p>
        <div className="gw-actions">
          <button type="button" className="gw-start" onClick={onStart}>{t('hello.start')}</button>
          <button type="button" className="gw-skip" onClick={onSkip}>{t('hello.skip')}</button>
        </div>
        <div className="gw-lang"><LangSwitcher inline /></div>
      </div>
      <style>{CSS}</style>
    </div>
  )
}

const CSS = `
.gw{position:fixed;inset:0;z-index:1000;display:flex;overflow:auto;background:radial-gradient(120% 90% at 50% 18%,#2f13d8 0%,#1800AD 52%,#0f0070 100%);color:#fff;animation:gw-fade .35s ease-out both}
.gw-in{position:relative;margin:auto;width:100%;max-width:440px;box-sizing:border-box;padding:28px 22px calc(24px + env(safe-area-inset-bottom));text-align:center;display:flex;flex-direction:column;align-items:center}
.gw-logo{width:min(62vw,250px);height:auto;overflow:visible;display:block}
.gw-letters{animation:gw-rise .6s cubic-bezier(.2,.8,.2,1) .1s both}
.gw-drop{animation:gw-drop .75s cubic-bezier(.3,1.35,.5,1) .5s both}
.gw-spin{animation:gw-spin 1.5s cubic-bezier(.2,.7,.2,1) .5s both,gw-turn 14s linear 2s infinite}
.gw-hello{margin:30px 0 0;font-size:clamp(25px,7.4vw,34px);line-height:1.22;font-weight:800;letter-spacing:-.01em;overflow-wrap:anywhere;animation:gw-rise .55s cubic-bezier(.2,.8,.2,1) .8s both}
[dir="rtl"] .gw-hello{letter-spacing:0;line-height:1.4}
.gw-hello::after{content:"";display:block;width:64px;height:5px;border-radius:9px;background:#FFDE59;margin:14px auto 0;transform-origin:center;animation:gw-line .5s ease-out 1.15s both}
.gw-shop{margin:16px 0 0;font-size:16.5px;font-weight:650;line-height:1.5;animation:gw-rise .5s ease-out .98s both}
.gw-body{margin:8px 0 0;font-size:15px;line-height:1.6;color:rgba(255,255,255,.84);animation:gw-rise .5s ease-out 1.08s both}
.gw-actions{width:100%;margin-top:26px;display:flex;flex-direction:column;gap:6px;animation:gw-rise .5s ease-out 1.18s both}
.gw-start{height:54px;border:0;border-radius:14px;background:#FFDE59;color:#14141A;font:inherit;font-size:16.5px;font-weight:800;cursor:pointer;box-shadow:0 10px 30px rgba(0,0,0,.28)}
.gw-start:active{transform:scale(.985)}
.gw-skip{height:44px;border:0;background:none;color:rgba(255,255,255,.86);font:inherit;font-size:14.5px;font-weight:600;cursor:pointer;text-decoration:underline;text-underline-offset:4px;text-decoration-color:rgba(255,255,255,.4)}
.gw button:focus-visible{outline:3px solid #fff;outline-offset:3px}
.gw-lang{width:210px;margin-top:14px;animation:gw-fade .5s ease-out 1.3s both}
.gw-lang [role=radiogroup]{background:rgba(255,255,255,.13)!important}
.gw-lang [aria-checked=false]{color:rgba(255,255,255,.86)!important}
.gw-lang [aria-checked=true]{background:#fff!important;color:#1800AD!important}
.gw-ring{position:absolute;left:50%;top:26%;width:300px;height:300px;margin:-150px 0 0 -150px;border-radius:50%;border:2px solid rgba(255,222,89,.55);opacity:0;pointer-events:none;animation:gw-ring 1.5s ease-out .95s both}
.gw-ring2{border-color:rgba(255,255,255,.35);animation-delay:1.15s}
@media (max-height:620px){.gw-in{padding-top:18px}.gw-hello{margin-top:18px}.gw-actions{margin-top:16px}.gw-logo{width:170px}}
@media (max-height:430px){.gw-in{max-width:640px;padding:10px 20px}.gw-logo{width:118px}.gw-hello{margin-top:8px;font-size:23px}.gw-hello::after{margin-top:7px;height:4px}.gw-shop{margin-top:8px;font-size:15px}.gw-body{margin-top:2px;font-size:13.5px}.gw-actions{margin-top:10px;flex-direction:row;justify-content:center;gap:14px}.gw-start{height:46px;padding:0 28px}.gw-lang{margin-top:8px}}
@keyframes gw-fade{from{opacity:0}to{opacity:1}}
@keyframes gw-rise{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
@keyframes gw-drop{from{opacity:0;transform:translateY(-190px)}30%{opacity:1}to{opacity:1;transform:none}}
@keyframes gw-spin{from{transform:rotate(-300deg)}to{transform:rotate(0)}}
@keyframes gw-turn{from{transform:rotate(0)}to{transform:rotate(360deg)}}
@keyframes gw-line{from{transform:scaleX(0)}to{transform:none}}
@keyframes gw-ring{0%{opacity:0;transform:scale(.35)}25%{opacity:1}100%{opacity:0;transform:scale(1.9)}}
@media (prefers-reduced-motion:reduce){.gw,.gw *,.gw *::after{animation:none!important}.gw-ring{display:none}}
`
