'use client'
// Mobile order bar of a product page (product of a boutique, landing / « both »): the current price and
// « Commander », fixed at the bottom of the screen (phones only: .sf-sticky in StoreStyles).
// - Hidden while what it stands for is on screen: the COD form (#commander) and the page's own order buttons
//   ([data-sf-cta]), and while the cart drawer is open.
// - While it shows, the floating WhatsApp button moves up (.sf-root[data-sf-bar="shown"] .sf-wa), and the page keeps
//   room under its content (.sf-root[data-sf-bar-page]) so the bar never covers the footer.
import { useEffect, useState } from 'react'
import type { PriceView } from '@/lib/store-price'
import { Price, btnStyle, type Look } from './kit'

export const CTA_ATTR = 'data-sf-cta'

export default function StickyOrderBar({ l, price, onOrder, disabled, suspended }: {
  l: Look; price: PriceView
  onOrder: () => void
  /** sold out / nothing to order: the button is shown but cannot be used */
  disabled?: boolean
  /** something else covers the page (cart drawer) */
  suspended?: boolean
}) {
  const [targetsOnScreen, setTargetsOnScreen] = useState(true)   // hidden until the observer has looked once

  // Mark the page: room under the content (mobile CSS only).
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('.sf-root')
    if (!root) return
    root.setAttribute('data-sf-bar-page', '1')
    return () => { root.removeAttribute('data-sf-bar-page'); root.removeAttribute('data-sf-bar') }
  }, [])

  // The form and the page's own order buttons: any of them on screen → the bar steps aside.
  useEffect(() => {
    const targets = [...document.querySelectorAll<HTMLElement>(`#commander form, [${CTA_ATTR}]`)]
    // Nothing to watch (every product page has one) or a browser without IntersectionObserver: the bar stays out.
    if (!targets.length || typeof IntersectionObserver === 'undefined') return
    const seen = new Map<Element, boolean>()
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) seen.set(e.target, e.isIntersecting)
      setTargetsOnScreen([...seen.values()].some(Boolean))
    }, { threshold: 0 })
    targets.forEach((t) => io.observe(t))
    return () => io.disconnect()
  }, [])

  const shown = !targetsOnScreen && !suspended
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('.sf-root')
    if (!root) return
    if (shown) root.setAttribute('data-sf-bar', 'shown'); else root.removeAttribute('data-sf-bar')
  }, [shown])

  const { c, s } = l
  return (
    <div className="sf-sticky" aria-hidden={!shown} inert={!shown} style={{
      position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 35, alignItems: 'center', gap: 12,
      padding: '10px 16px calc(10px + env(safe-area-inset-bottom))', background: c.background, color: s.text,
      borderTop: `1px solid ${s.text}1f`, boxShadow: '0 -6px 20px rgba(0,0,0,.12)',
      transform: shown ? 'translateY(0)' : 'translateY(110%)', transition: 'transform .2s ease',
    }}>
      <div style={{ flex: 1, minWidth: 0 }}><Price l={l} v={price} size={17} /></div>
      <button type="button" onClick={onOrder} disabled={disabled} style={btnStyle(l, { flexShrink: 0, padding: '12px 22px', boxShadow: 'none' })}>{l.tr('Commander')}</button>
    </div>
  )
}
