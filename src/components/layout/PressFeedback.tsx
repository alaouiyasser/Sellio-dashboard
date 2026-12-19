'use client'
// Every button of the dashboard reacts to a press, on a computer and on a phone: it sinks a little
// (globals.css .press-on) and a soft ripple spreads from the finger or the pointer, in the button's own text
// colour. The ripple is drawn in a fixed overlay clipped to the button's box and corners, so no button's own
// position, overflow or transform is ever changed. Disabled buttons, inputs and anything marked
// data-no-press are left alone. Reduced motion: no ripple, no sink.
import { useEffect } from 'react'

const PRESSABLE = 'button, [role="button"], [role="tab"], [role="menuitem"], a.shell-nav-item, a[data-press], summary'

function ripple(el: HTMLElement, x: number, y: number) {
  const r = el.getBoundingClientRect()
  if (r.width < 8 || r.height < 8) return
  const cs = getComputedStyle(el)
  const box = document.createElement('span')
  box.className = 'press-ripple-box'
  box.setAttribute('aria-hidden', 'true')
  Object.assign(box.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, borderRadius: cs.borderRadius, color: cs.color })
  const size = Math.hypot(Math.max(x - r.left, r.right - x), Math.max(y - r.top, r.bottom - y)) * 2
  const dot = document.createElement('span')
  dot.className = 'press-ripple'
  Object.assign(dot.style, { width: `${size}px`, height: `${size}px`, left: `${x - r.left - size / 2}px`, top: `${y - r.top - size / 2}px` })
  box.appendChild(dot)
  document.body.appendChild(box)
  setTimeout(() => box.remove(), 550)
}

export default function PressFeedback() {
  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    let pressed: HTMLElement | null = null
    const release = () => {
      const el = pressed
      if (!el) return
      pressed = null
      el.classList.remove('press-on'); el.classList.add('press-off')
      setTimeout(() => el.classList.remove('press-off'), 240)
    }
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || reduced?.matches) return
      const el = (e.target as Element | null)?.closest?.(PRESSABLE) as HTMLElement | null
      if (!el || el.closest('[data-no-press]')) return
      if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return
      release()
      pressed = el
      el.classList.remove('press-off'); el.classList.add('press-on')
      ripple(el, e.clientX, e.clientY)
    }
    // iOS Safari applies :active only when the page listens to touches.
    const touch = () => {}
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('pointerup', release, true)
    document.addEventListener('pointercancel', release, true)
    document.addEventListener('dragstart', release, true)
    document.addEventListener('touchstart', touch, { passive: true })
    window.addEventListener('blur', release)
    return () => {
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('pointerup', release, true)
      document.removeEventListener('pointercancel', release, true)
      document.removeEventListener('dragstart', release, true)
      document.removeEventListener('touchstart', touch)
      window.removeEventListener('blur', release)
    }
  }, [])
  return null
}
