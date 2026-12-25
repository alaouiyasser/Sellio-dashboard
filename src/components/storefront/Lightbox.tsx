'use client'
// Full-screen photo viewer of the public store: opens from the product's main photo and the « Photos » block (ZoomButton).
// Mobile: pinch to zoom (a pinch started on the page's photo goes on here), double tap to zoom in / out, drag to move a
// zoomed photo, swipe to change photo, swipe down or tap beside the photo to close.
// Desktop: click to zoom in at the point / out, wheel to zoom, drag to move, ← → to change photo, Esc or a click beside
// the photo to close. Maths in lib/zoom.ts (tested). Rendered in a portal so no parent (sticky bars, transforms) can clip it.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react'
import {
  DISMISS_PX, IDENTITY, SWIPE_PX, TAP_SCALE, backToPage, clampView, fitSize, onPhoto, pinch, swipeTo, toggleZoom, viewFrom, zoomAt, type Size, type View,
} from '@/lib/zoom'
import { touchPts, type ZoomStart } from './ZoomButton'

export interface LightboxLabels { close: string; prev: string; next: string; zoomIn: string; zoomOut: string; photo: string }
export const LIGHTBOX_FR: LightboxLabels = {
  close: 'Fermer', prev: 'Photo précédente', next: 'Photo suivante', zoomIn: 'Zoomer', zoomOut: 'Dézoomer', photo: 'Photo {0} sur {1}',
}

type Pt = { x: number; y: number }

type Gesture = { kind: 'pan' | 'pinch' | 'swipe' | 'idle'; axis: 'x' | 'y' | null; view: View; p0: Pt; d0: number; m0: Pt; moved: boolean }

export default function Lightbox({ images, start, from, alt, accent, labels = LIGHTBOX_FR, dir = 'ltr', onClose }: {
  images: string[]; start: number
  /** How the buyer opened it (ZoomButton): the page's copy of the photo, and the fingers of a pinch still going on. */
  from?: ZoomStart
  alt: string; accent: string; labels?: LightboxLabels; dir?: 'ltr' | 'rtl'; onClose: () => void
}) {
  const [first] = useState(() => Math.min(Math.max(start, 0), Math.max(images.length - 1, 0)))
  const [index, setIndex] = useState(first)
  const [view, setView] = useState<View>(IDENTITY)
  const [dragging, setDragging] = useState(!!from?.pinch)
  /** How dark the page behind is (1 = the viewer, lighter while the photo is dragged down). */
  const [shade, setShade] = useState(1)
  /** The photo goes back to its place on the page, then the viewer closes. */
  const [closing, setClosing] = useState(false)
  /** Mouse beside the photo: a click there closes. */
  const [beside, setBeside] = useState(false)
  // The page's copy shows at once; the original replaces it when it is ready (same photo, same place).
  const low = from?.low && from.low !== images[first] ? from.low : null
  const [sharp, setSharp] = useState(!low)
  const stage = useRef<HTMLDivElement>(null)
  const img = useRef<HTMLImageElement>(null)
  const dialog = useRef<HTMLDivElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  // The view as the last event left it: a gesture never starts from a view React has not drawn yet.
  const viewRef = useRef<View>(IDENTITY)
  const apply = useCallback((next: View | ((v: View) => View)) => {
    viewRef.current = typeof next === 'function' ? next(viewRef.current) : next
    setView(viewRef.current)
  }, [])
  // Live fingers / mouse (« t… »: fingers of a pinch started on the page), and what a gesture started from.
  const pointers = useRef(new Map<number | string, Pt>())
  const gesture = useRef<Gesture | null>(null)
  /** Set while the pinch started on the page is not over: the page photo's own place. */
  const pageView = useRef<View | null>(null)
  const lastTap = useRef<{ t: number; p: Pt } | null>(null)
  const openedAt = useRef(0)
  const count = images.length

  /** The whole photo's size on screen (zoom 1). */
  const size = useCallback((): Size => {
    const box = { w: stage.current?.clientWidth ?? 0, h: stage.current?.clientHeight ?? 0 }
    const im = img.current
    return fitSize({ w: im?.naturalWidth ?? 0, h: im?.naturalHeight ?? 0 }, box)
  }, [])
  /** A screen point, from the stage centre (where the photo's centre is). */
  const local = useCallback((x: number, y: number): Pt => {
    const r = stage.current?.getBoundingClientRect()
    return r ? { x: x - (r.left + r.width / 2), y: y - (r.top + r.height / 2) } : { x: 0, y: 0 }
  }, [])
  const rtl = () => !!stage.current && getComputedStyle(stage.current).direction === 'rtl'

  const go = useCallback((to: number) => {
    if (count < 2) return
    setIndex(((to % count) + count) % count)
    apply(IDENTITY)
  }, [count, apply])
  const next = useCallback(() => go(index + 1), [go, index])
  const prev = useCallback(() => go(index - 1), [go, index])

  // Page under the viewer does not scroll (nor move when its scrollbar goes away); focus moves in, and back to the photo
  // that opened it on close.
  useEffect(() => {
    openedAt.current = Date.now()
    if (from?.tap) lastTap.current = { t: Date.now(), p: from.tap }
    const opener = document.activeElement as HTMLElement | null
    const { overflow, paddingRight } = document.body.style
    const bar = window.innerWidth - document.documentElement.clientWidth
    document.body.style.overflow = 'hidden'
    if (bar > 0) document.body.style.paddingRight = `${bar}px`
    closeBtn.current?.focus({ preventScroll: true })
    return () => {
      document.body.style.overflow = overflow
      document.body.style.paddingRight = paddingRight
      opener?.focus?.({ preventScroll: true })
    }
    // `from` is how it was opened: read once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!low) return
    let on = true
    const im = new Image()
    im.src = images[first]!
    im.decode().then(() => { if (on) setSharp(true) }, () => { /* the page's copy stays */ })
    return () => { on = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!closing) return
    const id = window.setTimeout(onClose, 220)
    return () => window.clearTimeout(id)
  }, [closing, onClose])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return }
      const flip = rtl()
      if (e.key === 'ArrowRight') { e.preventDefault(); if (flip) prev(); else next() }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); if (flip) next(); else prev() }
      else if (e.key === '+' || e.key === '=') apply((v) => zoomAt(v, v.s * 1.5, { x: 0, y: 0 }, size()))
      else if (e.key === '-') apply((v) => zoomAt(v, v.s / 1.5, { x: 0, y: 0 }, size()))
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
  }, [next, prev, onClose, apply, size])

  // Wheel / trackpad pinch: zoom at the cursor ('wheel' listener not passive, so the page does not scroll).
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002))
      apply((v) => zoomAt(v, v.s * f, local(e.clientX, e.clientY), size()))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [apply, local, size])

  // ─── Gestures: fingers and mouse, wherever they started ──────────────────────
  const begin = () => {
    const pts = [...pointers.current.values()]
    const v = viewRef.current
    if (pts.length >= 2) {
      const [a, b] = pts as [Pt, Pt]
      gesture.current = { kind: 'pinch', axis: null, view: v, p0: a, d0: Math.hypot(a.x - b.x, a.y - b.y), m0: local((a.x + b.x) / 2, (a.y + b.y) / 2), moved: true }
    } else gesture.current = pts.length ? { kind: v.s > 1.01 ? 'pan' : 'swipe', axis: null, view: v, p0: pts[0]!, d0: 0, m0: { x: 0, y: 0 }, moved: false } : null
  }
  const down = (id: number | string, p: Pt) => {
    pointers.current.set(id, p)
    begin()
    setShade(1)
    setDragging(true)
  }
  const move = (id: number | string, p: Pt) => {
    if (!pointers.current.has(id)) return
    pointers.current.set(id, p)
    const g = gesture.current
    if (!g || g.kind === 'idle') return
    if (g.kind === 'pinch') {
      const [a, b] = [...pointers.current.values()] as [Pt, Pt]
      apply(pinch(g.view, g.d0, g.m0, Math.hypot(a.x - b.x, a.y - b.y), local((a.x + b.x) / 2, (a.y + b.y) / 2)))
      return
    }
    const dx = p.x - g.p0.x, dy = p.y - g.p0.y
    if (Math.hypot(dx, dy) > 6) g.moved = true
    if (g.kind === 'pan') {
      if (g.moved) setDragging(true)
      apply(clampView({ s: g.view.s, x: g.view.x + dx, y: g.view.y + dy }, size()))
      return
    }
    // Whole photo: sideways it follows the finger to the next / previous one, downwards it leaves (one direction per drag).
    if (!g.moved) return
    g.axis ??= dy > Math.abs(dx) ? 'y' : 'x'
    if (g.axis === 'x') apply({ s: 1, x: dx, y: 0 })
    else { apply({ s: 1, x: 0, y: Math.max(0, dy) }); setShade(1 - Math.min(0.7, Math.max(0, dy) / 400)) }
  }
  /** The photo back on its edges (animated: `dragging` is off). */
  const settle = () => apply((v) => (v.s < 1.05 ? IDENTITY : clampView(v, size())))
  const up = (id: number | string, p: Pt, how: 'mouse' | 'touch' | 'cancel') => {
    if (!pointers.current.has(id)) return
    pointers.current.delete(id)
    const g = gesture.current
    const page = pageView.current
    if (pointers.current.size > 0) {
      // One finger of a pinch left: the photo settles, the other finger may go on moving a zoomed photo.
      setDragging(false)
      if (!page || !backToPage(page, viewRef.current)) settle()
      begin()
      const rest = gesture.current as Gesture | null
      if (rest?.kind === 'swipe') rest.kind = 'idle'
      if (rest) rest.moved = true
      return
    }
    gesture.current = null
    pageView.current = null
    setDragging(false)
    if (!g) return
    if (page && backToPage(page, viewRef.current)) { apply(page); setClosing(true); return }
    if (g.kind === 'swipe' && g.moved && how !== 'cancel') {
      const dx = p.x - g.p0.x, dy = p.y - g.p0.y
      if (g.axis === 'y' && dy > DISMISS_PX) { onClose(); return }
      const to = g.axis === 'x' && Math.abs(dx) >= SWIPE_PX ? swipeTo(index, count, rtl() ? -dx : dx) : index
      if (to !== index) { go(to); return }
    }
    setShade(1)
    if (g.moved || how === 'cancel') { settle(); return }
    // A tap or a click. The one that opened the viewer counts as the first of a double tap / double click.
    const at = local(p.x, p.y), now = Date.now(), lt = lastTap.current
    const again = !!lt && now - lt.t < 320 && Math.hypot(lt.p.x - p.x, lt.p.y - p.y) < 30
    const zoomed = viewRef.current.s > 1.01
    if (!zoomed && !again && now - openedAt.current > 400 && !onPhoto(at, viewRef.current, size())) { onClose(); return }
    // Mouse: one click zooms in / out (the second click of a double click does not undo the first).
    if (how === 'mouse' ? !again || !zoomed : again) { apply((v) => toggleZoom(v, at, size())); lastTap.current = how === 'mouse' ? { t: now, p } : null }
    else lastTap.current = { t: now, p }
  }

  // A pinch started on the page's photo: the viewer's photo starts exactly over it and follows the same fingers. Their
  // events keep going to the page's photo (where they started), so they are read on the window.
  const live = useRef({ move, up })
  useEffect(() => { live.current = { move, up } })
  useLayoutEffect(() => {
    const p = from?.pinch, r = stage.current?.getBoundingClientRect()
    if (!p || !r) return
    const at = viewFrom(p.box, p.fit, from.photo, r)
    pageView.current = at
    apply(at)
    for (const t of p.touches) pointers.current.set(`t${t.id}`, { x: t.x, y: t.y })
    begin()
    const onMove = (e: TouchEvent) => { for (const t of touchPts(e.changedTouches)) live.current.move(`t${t.id}`, t) }
    const onUp = (e: TouchEvent) => { for (const t of touchPts(e.changedTouches)) live.current.up(`t${t.id}`, t, e.type === 'touchcancel' ? 'cancel' : 'touch') }
    window.addEventListener('touchmove', onMove, { passive: true })
    window.addEventListener('touchend', onUp)
    window.addEventListener('touchcancel', onUp)
    return () => {
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onUp)
      window.removeEventListener('touchcancel', onUp)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button') || (e.pointerType === 'mouse' && e.button !== 0)) return
    e.currentTarget.setPointerCapture(e.pointerId)
    down(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  const onPointerMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && !pointers.current.size) setBeside(!onPhoto(local(e.clientX, e.clientY), viewRef.current, size()))
    move(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  const onPointerUp = (e: RPointerEvent<HTMLDivElement>) =>
    up(e.pointerId, { x: e.clientX, y: e.clientY }, e.type === 'pointercancel' ? 'cancel' : e.pointerType === 'mouse' ? 'mouse' : 'touch')

  // Opened by a click only (never on the server render).
  if (!count || typeof document === 'undefined') return null
  const zoomed = view.s > 1.01
  const iconBtn = (extra: React.CSSProperties = {}): React.CSSProperties => ({
    width: 44, height: 44, display: 'grid', placeItems: 'center', borderRadius: 999, border: '1px solid rgba(255,255,255,.18)',
    background: 'rgba(20,20,20,.55)', color: '#fff', cursor: 'pointer', backdropFilter: 'blur(6px)', ...extra,
  })
  const counter = labels.photo.replace('{0}', String(index + 1)).replace('{1}', String(count))

  const src = index === first && !sharp && low ? low : images[index]
  const fade = closing ? 0 : 1

  return createPortal(
    <div ref={dialog} role="dialog" aria-modal="true" aria-label={alt} className="sf-lb" dir={dir}
      style={{ position: 'fixed', inset: 0, zIndex: 1000, overflow: 'hidden', display: 'flex', flexDirection: 'column', color: '#fff', fontFamily: 'inherit' }}>
      <style>{`
        /* Opening: opacity only, and « backwards » only. An animation that keeps its end state would hold the photo's
           transform for good and no zoom would show. */
        .sf-lb-shade, .sf-lb-ui { animation: sf-lb-in .2s ease-out backwards; transition: opacity .2s ease; }
        .sf-lb-img { transition: transform .28s cubic-bezier(.2,.8,.2,1); }
        .sf-lb-img[data-in] { animation: sf-lb-in .2s ease-out backwards; }
        .sf-lb-img[data-live] { transition: none; }
        .sf-lb button { transition: transform .12s ease, background-color .15s ease; -webkit-tap-highlight-color: transparent; }
        .sf-lb button:active { transform: scale(.92); }
        .sf-lb button:hover { background-color: rgba(60,60,60,.7); }
        .sf-lb[dir=rtl] { --sf-flip: scaleX(-1); }
        .sf-lb button:focus-visible { outline: 2px solid ${accent}; outline-offset: 2px; }
        @keyframes sf-lb-in { from { opacity: 0 } }
        @media (prefers-reduced-motion: reduce) { .sf-lb-shade, .sf-lb-ui, .sf-lb-img[data-in] { animation: none } .sf-lb-shade, .sf-lb-ui, .sf-lb-img, .sf-lb button { transition: none } }
      `}</style>
      <div className="sf-lb-shade" aria-hidden style={{ position: 'absolute', inset: 0, background: 'rgba(8,8,10,.94)', opacity: shade * fade }} />
      <div className="sf-lb-ui" style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: 'calc(10px + env(safe-area-inset-top)) 12px 10px', opacity: fade, pointerEvents: 'none' }}>
        <span aria-live="polite" style={{ position: 'relative', fontSize: 14, minWidth: 0 }}>
          {count > 1 && <span dir="ltr" aria-hidden style={{ display: 'inline-block', padding: '5px 11px', borderRadius: 999, background: 'rgba(20,20,20,.55)' }}>{index + 1} / {count}</span>}
          <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>{counter}</span>
        </span>
        <div style={{ display: 'flex', gap: 8, pointerEvents: 'auto' }}>
          <button type="button" aria-label={zoomed ? labels.zoomOut : labels.zoomIn} style={iconBtn()}
            onClick={() => apply((v) => (v.s > 1.01 ? IDENTITY : zoomAt(v, TAP_SCALE, { x: 0, y: 0 }, size())))}>
            {zoomed ? <ZoomOut size={20} /> : <ZoomIn size={20} />}
          </button>
          <button ref={closeBtn} type="button" aria-label={labels.close} onClick={onClose} style={iconBtn()}><X size={22} /></button>
        </div>
      </div>

      <div ref={stage} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
        style={{ position: 'relative', flex: 1, minHeight: 0, touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', cursor: zoomed ? (dragging ? 'grabbing' : 'grab') : beside ? 'default' : 'zoom-in' }}>
        {/* The whole photo, as large as the screen allows (fitSize 'contain'). It may go over the bars once zoomed. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={images[index]} ref={img} src={src} alt={`${alt} (${index + 1}/${count})`} draggable={false} decoding="sync"
          className="sf-lb-img" data-in={from?.pinch && index === first ? undefined : ''} data-live={dragging ? '' : undefined}
          style={{
            position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', display: 'block', pointerEvents: 'none',
            transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.s})`, willChange: 'transform',
          }} />
        {count > 1 && !zoomed && (<>
          <button type="button" className="sf-lb-ui" aria-label={labels.prev} onClick={prev} style={iconBtn({ position: 'absolute', insetInlineStart: 12, top: '50%', marginTop: -22, opacity: fade })}>
            <ChevronLeft size={22} style={{ transform: 'var(--sf-flip, none)' }} />
          </button>
          <button type="button" className="sf-lb-ui" aria-label={labels.next} onClick={next} style={iconBtn({ position: 'absolute', insetInlineEnd: 12, top: '50%', marginTop: -22, opacity: fade })}>
            <ChevronRight size={22} style={{ transform: 'var(--sf-flip, none)' }} />
          </button>
        </>)}
      </div>

      {count > 1 && (
        <div className="sf-lb-ui" style={{ position: 'relative', zIndex: 1, display: 'flex', gap: 8, padding: '10px 12px calc(12px + env(safe-area-inset-bottom))', overflowX: 'auto', justifyContent: 'safe center', opacity: fade }}>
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
