// Photo zoom of the public store (components/storefront/Lightbox.tsx, ZoomButton.tsx): pinch, double tap, wheel and pan maths.
// The photo is drawn with `translate(x, y) scale(s)` around its centre; points are measured from that centre.
// No imports: tested with `node --test` (tests/zoom.test.mjs).

export interface View { s: number; x: number; y: number }
export interface Size { w: number; h: number }
export interface Box { left: number; top: number; width: number; height: number }

export const MIN_SCALE = 1
export const MAX_SCALE = 4
/** Double tap / double click / click on desktop: from the whole photo to this zoom, at the point touched. */
export const TAP_SCALE = 2.5
/** A horizontal drag of this many pixels (photo not zoomed) goes to the next / previous photo. */
export const SWIPE_PX = 60
/** Dragging the whole photo down by this many pixels closes the viewer. */
export const DISMISS_PX = 90
/** Under the fingers the photo may get a little smaller than its box; it settles back on release (clampView). */
export const PINCH_MIN = 0.5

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

/**
 * Pinch: the start view, the two fingers' distance and middle at start and now. The photo point first pinched stays
 * exactly under the fingers' middle; the edges are only put back on release (clampView), like a phone's own gallery.
 */
export function pinch(start: View, d0: number, m0: { x: number; y: number }, d1: number, m1: { x: number; y: number }): View {
  if (!(d0 > 0)) return start
  const s = clampN((start.s * d1) / d0, Math.min(PINCH_MIN, start.s), MAX_SCALE)
  const k = s / start.s
  return { s, x: m1.x - (m0.x - start.x) * k, y: m1.y - (m0.y - start.y) * k }
}

/** The size a photo takes inside a box: whole ('contain') or filling it, edges cut ('cover'). Unknown photo size: the box. */
export function fitSize(photo: Size, box: Size, fit: 'contain' | 'cover' = 'contain'): Size {
  if (!(photo.w > 0) || !(photo.h > 0)) return box
  const k = (fit === 'cover' ? Math.max : Math.min)(box.w / photo.w, box.h / photo.h)
  return { w: photo.w * k, h: photo.h * k }
}

/** The view that draws the viewer's photo exactly over the page's photo, so a pinch started on the page does not jump. */
export function viewFrom(page: Box, pageFit: 'contain' | 'cover', photo: Size, stage: Box): View {
  const from = fitSize(photo, { w: page.width, h: page.height }, pageFit), to = fitSize(photo, { w: stage.width, h: stage.height })
  if (!(from.w > 0) || !(to.w > 0)) return IDENTITY
  return {
    s: from.w / to.w,
    x: page.left + page.width / 2 - (stage.left + stage.width / 2), y: page.top + page.height / 2 - (stage.top + stage.height / 2),
  }
}

/**
 * End of a pinch that started on the page: true = back to the page (the buyer pinched in, or hardly at all), false = the
 * viewer stays open. A small photo of the « Photos » block opens as soon as it is clearly spread, even below full size.
 */
export function backToPage(from: View, end: View): boolean {
  return end.s < 1.05 && end.s <= from.s * 1.15
}

/** Is this point (from the centre) on the photo as it is drawn now? */
export function onPhoto(p: { x: number; y: number }, v: View, size: Size): boolean {
  return Math.abs(p.x - v.x) <= (size.w * v.s) / 2 && Math.abs(p.y - v.y) <= (size.h * v.s) / 2
}

/** Next index after a swipe (photo not zoomed): -1 / 0 / +1, wrapping around the list. */
export function swipeTo(index: number, count: number, dx: number): number {
  if (count < 2 || Math.abs(dx) < SWIPE_PX) return index
  // Finger to the left = next photo. Right-to-left pages (Arabic) flip it.
  return (index + (dx < 0 ? 1 : -1) + count) % count
}
