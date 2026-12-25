'use client'
// A product photo of the public store that the buyer can zoom. Nothing happens by itself: the photo stays still when a
// mouse passes over it. A click / tap (or Enter) opens the full-screen viewer (Lightbox); two fingers on the photo open
// it too and the same pinch goes on inside it, from the photo's own place on the page. One finger scrolls the page.
import { useEffect, useRef, type ReactNode } from 'react'
import type { Box, Size } from '@/lib/zoom'

export interface TouchPt { id: number; x: number; y: number }
/** How the viewer was opened. */
export interface ZoomStart {
  /** The copy already on the page: shown at once while the original loads. */
  low: string | null
  photo: Size
  /** A tap / click point: a second tap right after it is a double tap. */
  tap?: { x: number; y: number }
  /** Two fingers on the page's photo: where it is, how it is framed, and the fingers. */
  pinch?: { box: Box; fit: 'contain' | 'cover'; touches: TouchPt[] }
}

export const touchPts = (list: TouchList): TouchPt[] => Array.from(list, (t) => ({ id: t.identifier, x: t.clientX, y: t.clientY }))

/** The page itself is zoomed (small text…): two fingers must still be able to zoom it out. */
const pageZoomed = () => (window.visualViewport?.scale ?? 1) > 1.01

export default function ZoomButton({ label, radius, onOpen, children }: {
  label: string; radius: number | string; onOpen: (start: ZoomStart) => void; children: ReactNode
}) {
  const box = useRef<HTMLButtonElement>(null)
  const open = useRef(onOpen)
  useEffect(() => { open.current = onOpen })
  const pinchedAt = useRef(0)

  // Not React props: these listeners must be able to stop the browser's own page zoom (React's touch listeners are passive).
  useEffect(() => {
    const el = box.current
    if (!el) return
    let ours = false
    const start = (e: TouchEvent) => {
      if (ours) { if (e.cancelable) e.preventDefault(); return }
      // Not cancelable: the page is already scrolling under the first finger, leave it alone.
      if (e.touches.length !== 2 || !e.cancelable || pageZoomed()) return
      if (!Array.from(e.touches).every((t) => el.contains(t.target as Node))) return
      const img = el.querySelector('img')
      if (!img) return
      e.preventDefault()
      ours = true
      const { left, top, width, height } = img.getBoundingClientRect()
      open.current({ ...shown(img), pinch: { box: { left, top, width, height }, fit: getComputedStyle(img).objectFit === 'cover' ? 'cover' : 'contain', touches: touchPts(e.touches) } })
    }
    const move = (e: TouchEvent) => { if (ours && e.cancelable) e.preventDefault() }
    const end = (e: TouchEvent) => { if (ours && e.touches.length === 0) { ours = false; pinchedAt.current = Date.now() } }
    // iOS Safari's own pinch.
    const gesture = (e: Event) => { if (ours) e.preventDefault() }
    const opts = { passive: false } as const
    el.addEventListener('touchstart', start, opts)
    el.addEventListener('touchmove', move, opts)
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', end)
    el.addEventListener('gesturestart', gesture, opts)
    el.addEventListener('gesturechange', gesture, opts)
    return () => {
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', end)
      el.removeEventListener('touchcancel', end)
      el.removeEventListener('gesturestart', gesture)
      el.removeEventListener('gesturechange', gesture)
    }
  }, [])

  return (
    <button ref={box} type="button" className="sf-zoom" aria-label={label} aria-haspopup="dialog" style={{ borderRadius: radius }}
      onClick={(e) => {
        // A click some browsers send when the fingers of a pinch leave the screen.
        if (Date.now() - pinchedAt.current < 400) return
        const img = e.currentTarget.querySelector('img')
        // detail 0: opened with the keyboard, no point on the screen.
        onOpen({ ...(img ? shown(img) : { low: null, photo: { w: 0, h: 0 } }), ...(e.detail > 0 && { tap: { x: e.clientX, y: e.clientY } }) })
      }}>
      {children}
    </button>
  )
}

/** What the page shows now: the downloaded copy and its size (null / 0 while it is still loading). */
const shown = (img: HTMLImageElement): { low: string | null; photo: Size } => ({
  low: img.complete && img.naturalWidth > 0 ? img.currentSrc || img.src : null,
  photo: { w: img.naturalWidth, h: img.naturalHeight },
})
