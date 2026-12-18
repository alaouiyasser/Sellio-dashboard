'use client'
// Full-screen photo viewer of the public store: opens from the product's main photo and the « Photos » block.
// Mobile: pinch to zoom, double tap to zoom in / out, drag to move a zoomed photo, swipe to change photo.
// Desktop: click to zoom in at the point / out, wheel to zoom, drag to move, ← → to change photo, Esc to close.
// Maths in lib/zoom.ts (tested). Rendered in a portal so no parent (sticky bars, transforms) can clip it.
import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react'
import { IDENTITY, SWIPE_PX, TAP_SCALE, clampView, pinch, swipeTo, toggleZoom, zoomAt, type View } from '@/lib/zoom'

export interface LightboxLabels { close: string; prev: string; next: string; zoomIn: string; zoomOut: string; photo: string }
export const LIGHTBOX_FR: LightboxLabels = {
  close: 'Fermer', prev: 'Photo précédente', next: 'Photo suivante', zoomIn: 'Zoomer', zoomOut: 'Dézoomer', photo: 'Photo {0} sur {1}',
}

type Pt = { x: number; y: number }

export default function Lightbox({ images, start, alt, accent, labels = LIGHTBOX_FR, dir = 'ltr', onClose }: {
  images: string[]; start: number; alt: string; accent: string; labels?: LightboxLabels; dir?: 'ltr' | 'rtl'; onClose: () => void
}) {
  const [index, setIndex] = useState(() => Math.min(Math.max(start, 0), Math.max(images.length - 1, 0)))
  const [view, setView] = useState<View>(IDENTITY)
  const [dragging, setDragging] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const img = useRef<HTMLImageElement>(null)
  const dialog = useRef<HTMLDivElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const viewRef = useRef(view)
  useEffect(() => { viewRef.current = view }, [view])
  // Live pointers, and what a gesture started from (pinch, pan or swipe).
  const pointers = useRef(new Map<number, Pt>())
  const gesture = useRef<{ kind: 'pan' | 'pinch' | 'swipe'; view: View; p0: Pt; d0: number; m0: Pt; moved: boolean } | null>(null)
  const lastTap = useRef<{ t: number; p: Pt } | null>(null)
  const count = images.length

  const size = () => ({ w: img.current?.offsetWidth ?? 0, h: img.current?.offsetHeight ?? 0 })
  /** A screen point, from the stage centre (where the photo's centre is). */
  const local = (x: number, y: number): Pt => {
    const r = stage.current?.getBoundingClientRect()
    return r ? { x: x - (r.left + r.width / 2), y: y - (r.top + r.height / 2) } : { x: 0, y: 0 }
  }
  const rtl = () => !!stage.current && getComputedStyle(stage.current).direction === 'rtl'

  const go = useCallback((to: number) => {
    if (count < 2) return
    setIndex(((to % count) + count) % count)
    setView(IDENTITY)
  }, [count])
  const next = useCallback(() => go(index + 1), [go, index])
  const prev = useCallback(() => go(index - 1), [go, index])

  // Page under the viewer does not scroll; focus moves in, and back to the photo that opened it on close.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    closeBtn.current?.focus()
    return () => { document.body.style.overflow = overflow; opener?.focus?.() }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return }
      const flip = rtl()
      if (e.key === 'ArrowRight') { e.preventDefault(); if (flip) prev(); else next() }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); if (flip) next(); else prev() }
      else if (e.key === '+' || e.key === '=') setView((v) => zoomAt(v, v.s * 1.5, { x: 0, y: 0 }, size()))
      else if (e.key === '-') setView((v) => zoomAt(v, v.s / 1.5, { x: 0, y: 0 }, size()))
      else if (e.key === 'Tab') {
        // Focus stays inside the viewer.
        const f = dialog.current?.querySelectorAll<HTMLElement>('button:not([disabled])')
        if (!f?.length) return
        const first = f[0]!, last = f[f.length - 1]!
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [next, prev, onClose])

  // Wheel / trackpad pinch: zoom at the cursor ('wheel' listener not passive, so the page does not scroll).
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002))
      setView((v) => zoomAt(v, v.s * f, local(e.clientX, e.clientY), size()))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const startGesture = () => {
    const pts = [...pointers.current.values()]
    if (pts.length >= 2) {
      const [a, b] = pts as [Pt, Pt]
      gesture.current = { kind: 'pinch', view: viewRef.current, p0: a, d0: Math.hypot(a.x - b.x, a.y - b.y), m0: local((a.x + b.x) / 2, (a.y + b.y) / 2), moved: true }
    } else if (pts.length === 1) {
      gesture.current = { kind: viewRef.current.s > 1.01 ? 'pan' : 'swipe', view: viewRef.current, p0: pts[0]!, d0: 0, m0: { x: 0, y: 0 }, moved: false }
    } else gesture.current = null
  }

  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    startGesture()
    setDragging(true)
  }
  const onPointerMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const g = gesture.current
    if (!g) return
    const pts = [...pointers.current.values()]
    if (g.kind === 'pinch' && pts.length >= 2) {
      const [a, b] = pts as [Pt, Pt]
      setView(pinch(g.view, g.d0, g.m0, Math.hypot(a.x - b.x, a.y - b.y), local((a.x + b.x) / 2, (a.y + b.y) / 2), size()))
      return
    }
    const dx = e.clientX - g.p0.x, dy = e.clientY - g.p0.y
    if (Math.hypot(dx, dy) > 6) g.moved = true
    if (g.kind === 'pan') setView(clampView({ s: g.view.s, x: g.view.x + dx, y: g.view.y + dy }, size()))
    // Swipe: the photo follows the finger sideways, then goes to the next one or back on release.
    else if (g.kind === 'swipe') setView({ s: 1, x: dx, y: 0 })
  }
  const onPointerUp = (e: RPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return
    const g = gesture.current
    const p = { x: e.clientX, y: e.clientY }
    pointers.current.delete(e.pointerId)
    if (g?.kind === 'swipe') {
      const dx = p.x - g.p0.x
      const to = swipeTo(index, count, rtl() ? -dx : dx)
      if (to !== index && Math.abs(dx) >= SWIPE_PX) go(to)
      else setView(IDENTITY)
    }
    if (g && !g.moved && pointers.current.size === 0) {
      const at = local(p.x, p.y)
      if (e.pointerType === 'mouse') setView((v) => toggleZoom(v, at, size()))
      else {
        // Double tap on a phone (two taps close in time and place).
        const now = Date.now(), lt = lastTap.current
        if (lt && now - lt.t < 320 && Math.hypot(lt.p.x - p.x, lt.p.y - p.y) < 30) { setView((v) => toggleZoom(v, at, size())); lastTap.current = null }
        else lastTap.current = { t: now, p }
      }
    }
    if (viewRef.current.s < 1.02 && g?.kind !== 'swipe') setView(IDENTITY)
    if (pointers.current.size) startGesture()
    else { gesture.current = null; setDragging(false) }
  }

  // Opened by a click only (never on the server render).
  if (!count || typeof document === 'undefined') return null
  const zoomed = view.s > 1.01
  const iconBtn = (extra: React.CSSProperties = {}): React.CSSProperties => ({
    width: 44, height: 44, display: 'grid', placeItems: 'center', borderRadius: 999, border: '1px solid rgba(255,255,255,.18)',
    background: 'rgba(20,20,20,.55)', color: '#fff', cursor: 'pointer', backdropFilter: 'blur(6px)', ...extra,
  })
  const counter = labels.photo.replace('{0}', String(index + 1)).replace('{1}', String(count))

  return createPortal(
    <div ref={dialog} role="dialog" aria-modal="true" aria-label={alt} className="sf-lb" dir={dir}
      style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(8,8,10,.94)', display: 'flex', flexDirection: 'column', color: '#fff', fontFamily: 'inherit' }}>
      <style>{`
        .sf-lb { animation: sf-lb-in .2s ease-out both; }
        .sf-lb-img { animation: sf-lb-zoom .26s cubic-bezier(.2,.8,.2,1) both; }
        .sf-lb button { transition: transform .12s ease, background-color .15s ease; -webkit-tap-highlight-color: transparent; }
        .sf-lb button:active { transform: scale(.92); }
        .sf-lb button:hover { background-color: rgba(60,60,60,.7); }
        .sf-lb[dir=rtl] { --sf-flip: scaleX(-1); }
        .sf-lb button:focus-visible { outline: 2px solid ${accent}; outline-offset: 2px; }
        @keyframes sf-lb-in { from { opacity: 0 } to { opacity: 1 } }
        @keyframes sf-lb-zoom { from { opacity: 0; transform: scale(.94) } to { opacity: 1; transform: scale(1) } }
        @media (prefers-reduced-motion: reduce) { .sf-lb, .sf-lb-img { animation: none } .sf-lb button { transition: none } }
      `}</style>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: 'calc(10px + env(safe-area-inset-top)) 12px 10px' }}>
        <span aria-live="polite" style={{ fontSize: 14, opacity: 0.85, minWidth: 60 }}>{count > 1 ? <span dir="ltr">{index + 1} / {count}</span> : ''}<span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>{counter}</span></span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" aria-label={zoomed ? labels.zoomOut : labels.zoomIn} style={iconBtn()}
            onClick={() => setView((v) => (v.s > 1.01 ? IDENTITY : zoomAt(v, TAP_SCALE, { x: 0, y: 0 }, size())))}>
            {zoomed ? <ZoomOut size={20} /> : <ZoomIn size={20} />}
          </button>
          <button ref={closeBtn} type="button" aria-label={labels.close} onClick={onClose} style={iconBtn()}><X size={22} /></button>
        </div>
      </div>

      <div ref={stage} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
        style={{ position: 'relative', flex: 1, minHeight: 0, display: 'grid', placeItems: 'center', overflow: 'hidden', touchAction: 'none', userSelect: 'none', cursor: zoomed ? (dragging ? 'grabbing' : 'grab') : 'zoom-in' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={images[index]} ref={img} src={images[index]} alt={`${alt} (${index + 1}/${count})`} draggable={false} className="sf-lb-img"
          style={{
            maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', display: 'block', pointerEvents: 'none',
            transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.s})`,
            transition: dragging ? 'none' : 'transform .28s cubic-bezier(.2,.8,.2,1)', willChange: 'transform',
          }} />
        {count > 1 && (<>
          <button type="button" aria-label={labels.prev} onClick={prev} style={iconBtn({ position: 'absolute', insetInlineStart: 12, top: '50%', marginTop: -22 })}>
            <ChevronLeft size={22} style={{ transform: 'var(--sf-flip, none)' }} />
          </button>
          <button type="button" aria-label={labels.next} onClick={next} style={iconBtn({ position: 'absolute', insetInlineEnd: 12, top: '50%', marginTop: -22 })}>
            <ChevronRight size={22} style={{ transform: 'var(--sf-flip, none)' }} />
          </button>
        </>)}
      </div>

      {count > 1 && (
        <div style={{ display: 'flex', gap: 8, padding: '10px 12px calc(12px + env(safe-area-inset-bottom))', overflowX: 'auto', justifyContent: 'safe center' }}>
          {images.map((u, i) => (
            <button key={u} type="button" onClick={() => go(i)} aria-label={labels.photo.replace('{0}', String(i + 1)).replace('{1}', String(count))} aria-current={i === index}
              style={{ flexShrink: 0, width: 54, height: 54, padding: 0, borderRadius: 8, overflow: 'hidden', cursor: 'pointer', background: '#111',
                border: i === index ? `2px solid ${accent}` : '2px solid transparent', opacity: i === index ? 1 : 0.6 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
            </button>
          ))}
        </div>
      )}
    </div>,
    document.body,
  )
}
