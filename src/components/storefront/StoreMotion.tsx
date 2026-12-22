'use client'
// The store's animation (lib/store-motion.ts): blocks marked [data-sf-rv] that are BELOW the fold when a page opens are
// hidden (.sf-rv) and appear (.sf-in) as the buyer scrolls to them. What is on screen at once (first photo, price,
// order button) is never touched, so nothing waits. Only the innermost marked blocks move (a block holding product
// cards stays still while its cards appear one after the other). Nothing runs for « aucune », with « reduce motion »,
// or without IntersectionObserver: the page then simply shows everything.
import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import type { Motion } from '@/lib/store-motion'

export const REVEAL_ATTR = 'data-sf-rv'
/** Blocks that come into view together appear one after the other, 5 at most per wave. */
const WAVE = 5

export default function StoreMotion({ motion }: { motion: Motion }) {
  const path = usePathname()
  useEffect(() => {
    if (motion === 'aucune' || typeof IntersectionObserver === 'undefined') return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const all = [...document.querySelectorAll<HTMLElement>(`.sf-root [${REVEAL_ATTR}]`)]
    const leaves = all.filter((el) => !el.querySelector(`[${REVEAL_ATTR}]`) && el.getBoundingClientRect().top > window.innerHeight)
    if (!leaves.length) return
    const done = (el: HTMLElement) => { el.classList.remove('sf-rv', 'sf-in'); el.style.removeProperty('--sf-i') }
    const io = new IntersectionObserver((entries) => {
      entries.filter((e) => e.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left)
        .forEach((e, i) => {
          const el = e.target as HTMLElement
          io.unobserve(el)
          el.style.setProperty('--sf-i', String(Math.min(i, WAVE - 1)))
          el.classList.add('sf-in')
          // Once shown, the block is plain again (no delay left on a later hover).
          const end = (ev: TransitionEvent) => { if (ev.target === el) { el.removeEventListener('transitionend', end); done(el) } }
          el.addEventListener('transitionend', end)
          window.setTimeout(() => done(el), 2000)
        })
    }, { rootMargin: '0px 0px -8% 0px' })
    leaves.forEach((el) => { el.classList.add('sf-rv'); io.observe(el) })
    return () => { io.disconnect(); leaves.forEach(done) }
  }, [motion, path])
  return null
}
