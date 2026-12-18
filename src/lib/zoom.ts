// Photo zoom of the public store (components/storefront/Lightbox.tsx): pinch, double tap, wheel and pan maths.
// The photo is drawn with `translate(x, y) scale(s)` around its centre; points are measured from that centre.
// No imports: tested with `node --test` (tests/zoom.test.mjs).

export interface View { s: number; x: number; y: number }
export interface Size { w: number; h: number }

export const MIN_SCALE = 1
export const MAX_SCALE = 4
/** Double tap / double click / click on desktop: from the whole photo to this zoom, at the point touched. */
export const TAP_SCALE = 2.5
/** A horizontal drag of this many pixels (photo not zoomed) goes to the next / previous photo. */
export const SWIPE_PX = 60

export const IDENTITY: View = { s: 1, x: 0, y: 0 }

const clampN = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

/** Keeps the zoomed photo covering its box: never pulled further than its own edges. */
export function clampView(v: View, size: Size): View {
  const s = clampN(v.s, MIN_SCALE, MAX_SCALE)
  const mx = ((s - 1) * size.w) / 2, my = ((s - 1) * size.h) / 2
  return { s, x: clampN(v.x, -mx, mx) || 0, y: clampN(v.y, -my, my) || 0 }
}

/** Zoom to scale `next` keeping the photo point under `p` (from the centre) under it. */
export function zoomAt(v: View, next: number, p: { x: number; y: number }, size: Size): View {
  const s = clampN(next, MIN_SCALE, MAX_SCALE)
  const k = s / v.s
  return clampView({ s, x: p.x - (p.x - v.x) * k, y: p.y - (p.y - v.y) * k }, size)
}

/** Double tap: zoom in at the point, or back to the whole photo when already zoomed. */
export function toggleZoom(v: View, p: { x: number; y: number }, size: Size): View {
  return v.s > 1.05 ? IDENTITY : zoomAt(v, TAP_SCALE, p, size)
}

/** Pinch: the start view, the two fingers' distance and middle at start and now. */
export function pinch(start: View, d0: number, m0: { x: number; y: number }, d1: number, m1: { x: number; y: number }, size: Size): View {
  if (!(d0 > 0)) return start
  const s = clampN((start.s * d1) / d0, MIN_SCALE, MAX_SCALE)
  const k = s / start.s
  // The photo point under the first middle stays under the fingers' middle as they move.
  return clampView({ s, x: m1.x - (m0.x - start.x) * k, y: m1.y - (m0.y - start.y) * k }, size)
}

/** Next index after a swipe (photo not zoomed): -1 / 0 / +1, wrapping around the list. */
export function swipeTo(index: number, count: number, dx: number): number {
  if (count < 2 || Math.abs(dx) < SWIPE_PX) return index
  // Finger to the left = next photo. Right-to-left pages (Arabic) flip it.
  return (index + (dx < 0 ? 1 : -1) + count) % count
}

/** Desktop hover zoom of the main photo: the mouse position in the box as a transform origin (percent). */
export function hoverOrigin(px: number, py: number, box: { left: number; top: number; width: number; height: number }): string {
  if (!(box.width > 0) || !(box.height > 0)) return '50% 50%'
  const x = clampN(((px - box.left) / box.width) * 100, 0, 100), y = clampN(((py - box.top) / box.height) * 100, 0, 100)
  return `${Math.round(x * 10) / 10}% ${Math.round(y * 10) / 10}%`
}
