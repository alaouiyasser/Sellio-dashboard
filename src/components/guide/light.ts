// The dark and the light of the guide, drawn on one canvas: the hole in the dark, its fine yellow line, the spark that runs around the frame (the same idea as the loading
// bar at the top of the dashboard: a fine line and a light along it) and the arrow that draws itself. A canvas and not
// an animated SVG: one picture to place per image, nothing of the page to repaint under it.
import type { Arrow } from '@/lib/guide'
import { clamp01, easeOut } from '@/lib/guide-motion'

type Ctx = CanvasRenderingContext2D
/** The dark around the light: neutral, a little blue, so the page steps back without being painted. */
export const INK = 'rgba(8,6,30,.73)'
const GOLD = '255,222,89', GLOW = '255,248,214'
/** Length of the light behind its head, in pixels. */
const TAIL = 170

/** The canvas at the size of `w` × `h`, sharp on the screen, empty. */
export function sheet(c: HTMLCanvasElement, w: number, h: number): Ctx | null {
  const sharp = Math.min(window.devicePixelRatio || 1, 2.5), cw = Math.round(w * sharp), ch = Math.round(h * sharp)
  if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; c.style.width = `${w}px`; c.style.height = `${h}px` }
  const ctx = c.getContext('2d')
  if (!ctx) return null
  ctx.setTransform(sharp, 0, 0, sharp, 0, 0)
  ctx.clearRect(0, 0, w, h)
  ctx.lineCap = ctx.lineJoin = 'round'
  return ctx
}

/** The point at `s` pixels along a rounded rectangle, clockwise from its top left. */
function along(s: number, x: number, y: number, w: number, h: number, r: number): [number, number] {
  const bend = (Math.PI * r) / 2, a = w - 2 * r, b = h - 2 * r
  const sides: [number, (d: number) => [number, number]][] = [
    [a, (d) => [x + r + d, y]], [bend, (d) => [x + w - r + r * Math.sin(d / r), y + r - r * Math.cos(d / r)]],
    [b, (d) => [x + w, y + r + d]], [bend, (d) => [x + w - r + r * Math.cos(d / r), y + h - r + r * Math.sin(d / r)]],
    [a, (d) => [x + w - r - d, y + h]], [bend, (d) => [x + r - r * Math.sin(d / r), y + h - r + r * Math.cos(d / r)]],
    [b, (d) => [x, y + h - r - d]], [bend, (d) => [x + r - r * Math.cos(d / r), y + r - r * Math.sin(d / r)]],
  ]
  for (const [len, at] of sides) { if (s <= len) return at(s); s -= len }
  return [x + r, y]
}

/** ctx.roundRect for the older phones that lack it. */
function rounded(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** The dark with its hole, and the two soft glows of the fine line around it. */
export function dark(ctx: Ctx, vw: number, vh: number, x: number, y: number, w: number, h: number, r: number, alpha: number): void {
  ctx.fillStyle = INK
  ctx.beginPath(); ctx.rect(0, 0, vw, vh); if (w > 0.5 && h > 0.5) rounded(ctx, x, y, w, h, r); ctx.fill('evenodd')
  if (alpha <= 0.01) return
  for (const [width, a] of [[15, 0.05], [9, 0.08], [4.5, 0.16], [1.25, 0.85]] as const) {
    ctx.strokeStyle = `rgba(${GOLD},${a * alpha})`; ctx.lineWidth = width
    ctx.beginPath(); rounded(ctx, x, y, w, h, r); ctx.stroke()
  }
}

/** The light running around a frame, `run` pixels after it started. `warm`: on a white page, a deeper gold. */
export function runLight(ctx: Ctx, x: number, y: number, w: number, h: number, radius: number, run: number, alpha: number, warm = false): void {
  const r = Math.max(0.1, Math.min(radius, w / 2, h / 2)), around = 2 * (w + h) - 8 * r + 2 * Math.PI * r
  if (alpha <= 0.01 || around < 60) return
  const tail = Math.min(TAIL, around * 0.4), head = run % around
  const pts: [number, number][] = []
  for (let d = tail; d > 0; d -= 4) pts.push(along((head - d + around) % around, x, y, w, h, r))
  pts.push(along(head, x, y, w, h, r))
  const from = (i: number) => { ctx.beginPath(); ctx.moveTo(...pts[i]!); for (const p of pts.slice(i + 1)) ctx.lineTo(...p); ctx.stroke() }
  const part = (p: number) => Math.min(pts.length - 2, Math.floor(pts.length * p))
  const gold = warm ? '255,184,0' : GOLD, white = warm ? '255,205,60' : GLOW
  ctx.strokeStyle = `rgba(${gold},${0.06 * alpha})`
  ctx.lineWidth = 11; for (const p of [0.3, 0.55]) from(part(p))
  ctx.lineWidth = 6.5; for (const p of [0.45, 0.68, 0.84]) from(part(p))
  ctx.lineWidth = 2; ctx.strokeStyle = `rgba(${gold},${0.2 * alpha})`
  for (let i = 0; i < 9; i++) from(part(i * 0.09))
  ctx.strokeStyle = `rgba(${white},${0.55 * alpha})`
  for (const p of [0.74, 0.86, 0.94]) from(part(p))
}

type P = [number, number]
const mid = (a: P, b: P, p: number): P => [a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p]

/** The arrow drawn up to `draw` (0 to 1), from faint at the message to gold at the thing, with a glint now and then. */
export function drawArrow(ctx: Ctx, a: Arrow, draw: number, clock: number): void {
  if (draw <= 0) return
  const from: P = [a.x1, a.y1], bend: P = [a.cx, a.cy], to: P = [a.x2, a.y2], p = easeOut(draw), alpha = clamp01(draw * 3)
  const point = (t: number) => mid(mid(from, bend, t), mid(bend, to, t), t)
  const curve = (t0: number, t1: number) => { ctx.beginPath(); ctx.moveTo(...point(t0)); for (let i = 1; i <= 16; i++) ctx.lineTo(...point(t0 + ((t1 - t0) * i) / 16)); ctx.stroke() }
  const fade = ctx.createLinearGradient(...from, ...to)
  fade.addColorStop(0, `rgba(${GOLD},${0.1 * alpha})`); fade.addColorStop(0.6, `rgba(${GOLD},${alpha})`)
  ctx.lineWidth = 7; ctx.globalAlpha = 0.12; ctx.strokeStyle = fade; curve(0, p)
  ctx.lineWidth = 2; ctx.globalAlpha = 1; curve(0, p)
  const turn = Math.atan2(a.y2 - a.cy, a.x2 - a.cx), size = 10 * clamp01((p - 0.7) / 0.3)
  if (size > 0.5) {
    const wing = (o: number): P => [a.x2 - size * Math.cos(turn + o), a.y2 - size * Math.sin(turn + o)]
    ctx.strokeStyle = `rgba(${GOLD},${alpha})`; ctx.lineWidth = 2.25
    ctx.beginPath(); ctx.moveTo(...wing(0.62)); ctx.lineTo(...to); ctx.lineTo(...wing(-0.62)); ctx.stroke()
  }
  const glint = (clock % 2.6) / 0.9
  if (draw >= 1 && glint < 1) { ctx.strokeStyle = `rgba(${GLOW},${Math.sin(Math.PI * glint)})`; curve(Math.max(0, glint - 0.12), Math.min(1, glint + 0.04)) }
}
