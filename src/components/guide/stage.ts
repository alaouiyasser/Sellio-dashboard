// The moving part of the first-visit guide: one light, one message, one camera, alive from the first step to the last.
// A new step only gives them a new goal: the light glides and takes the shape of the next thing, the page leans back and
// comes forward again, the message follows, then the arrow draws itself. Springs in lib/guide-motion.ts.
//
// One loop, driven by the time of the images (requestAnimationFrame). It reads the page first and writes after, moves the
// page with transform only, and at rest it only moves the small light that runs around the frame.
import { arrowOf, clipTo, onScreen, place, union, type Box, type GuideStep, type Placement, type Side } from '@/lib/guide'
import { FLAT, RUN, SPEED, clamp01, easeInOut, land, landed, pose, spring, step as spin, type Pose, type Spring } from '@/lib/guide-motion'
import { dark, drawArrow, runLight, sheet } from './light'

export const PHONE = 768
/** Height the shadow of the message is drawn at (guide-css .gt-shade). */
const SHADE = 280
const TOPBAR = 56, EDGE = 12, RADIUS = 16
export const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const boxOf = (el: Element): Box => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom } }
const shift = (b: Box, x: number, y: number): Box => ({ left: b.left + x, top: b.top + y, right: b.right + x, bottom: b.bottom + y })
const between = (v: number, a: number, b: number) => Math.min(Math.max(v, a), Math.max(a, b))

/** The elements of the first target list that has something drawn on the page. */
export function targetsOf(step: GuideStep): HTMLElement[] {
  for (const list of step.targets) {
    const els = list.flatMap((id) => [...document.querySelectorAll<HTMLElement>(`[data-guide="${id}"]`)]).filter((e) => e.offsetWidth > 0 && e.offsetHeight > 0)
    if (els.length) return els
  }
  return []
}

// ─── The page as seen by the camera ──────────────────────────────────────────────────────────────

const page = () => document.querySelector<HTMLElement>('.shell-main')
const PERSPECTIVE = 1400
const lens = (p: Pose) => `perspective(${PERSPECTIVE}px) rotateX(${p.rx.toFixed(3)}deg) rotateY(${p.ry.toFixed(3)}deg) scale(${p.s.toFixed(5)})`
let releasing: ReturnType<typeof setTimeout> | null = null

/** Around the middle of the screen, wherever the page is scrolled. */
function aim(main: HTMLElement): void {
  main.style.transform = 'none'
  const r = main.getBoundingClientRect()
  main.style.transformOrigin = `${window.innerWidth / 2 - r.left}px ${window.innerHeight / 2 - r.top}px`
}
/** Nothing of the camera stays on the page: a transform left there would move the fixed windows of the page. */
function bare(main: HTMLElement): void {
  for (const k of ['transform', 'transform-origin', 'transition', 'will-change']) main.style.removeProperty(k)
}
/** The page comes back to its place, softly. */
export function release(): void {
  const main = page()
  if (!main) return
  if (reduced() || !main.style.transform) { bare(main); return }
  main.style.transition = 'transform .55s cubic-bezier(.16,1,.3,1)'
  main.style.transform = lens(FLAT)
  if (releasing) clearTimeout(releasing)
  releasing = setTimeout(() => { releasing = null; bare(main) }, 570)
}
/** The page leans back behind the last card; returns the way back. */
export function leanBack(): () => void {
  const main = page()
  if (!main || reduced()) return () => {}
  if (releasing) { clearTimeout(releasing); releasing = null }
  main.style.transition = 'none'
  aim(main); main.style.transform = lens(FLAT); void main.offsetWidth
  main.style.transition = 'transform 1s cubic-bezier(.16,1,.3,1)'
  main.style.transform = lens({ s: 0.93, rx: 3, ry: 0 })
  return release
}

// ─── The stage ───────────────────────────────────────────────────────────────────────────────────

export interface StageElements {
  root: HTMLElement; ring: HTMLElement; veil: HTMLElement; shield: HTMLElement; shade: HTMLElement; walls: HTMLElement[]
  lines: HTMLCanvasElement; bubble: HTMLElement; top: HTMLElement; content: HTMLElement; foot: HTMLElement
}
export interface Live {
  step: GuideStep
  /** The page of the step is the one on screen. */
  here: boolean
  rtl: boolean
  onMenu: (open: boolean) => void
  /** The message has come on screen. */
  onShown: () => void
}

export function runStage(el: StageElements, live: { readonly current: Live }, wait: number): () => void {
  const calm = reduced()
  const start = page()
  if (releasing && start) { clearTimeout(releasing); releasing = null; bare(start) }

  // The light starts wide open (the whole page) and gathers on the first thing.
  const light = { left: spring(-80), top: spring(-80), right: spring(window.innerWidth + 80), bottom: spring(window.innerHeight + 80) }
  const card = { left: spring(0), top: spring(0), height: spring(0) }
  const show = spring(0), veil = spring(0)
  const cam: Record<keyof Pose, Spring> = { s: spring(wait ? 0.84 : 1), rx: spring(wait ? 9 : 0), ry: spring(0) }

  let raf = 0, last = 0, first = 0, began = 0, id = ''
  let shown = false, found = false, alone = false, rest = false, bring = false, brought = false
  let goneAt = 0, lostAt = 0, draw = 0, run = 0, inked = '', side: Side = 'below', from: Side = 'below'
  let scroll: Spring | null = null, key = '', view = '', iris: Box | null = null, camOn = false
  let hold: { left: number; top: number } | null = null
  let kept: { id: string; for: string; at: Placement } | null = null

  // His own scroll always wins over the camera's.
  const hands = () => { if (bring) { bring = false; brought = true; scroll = null } }
  window.addEventListener('wheel', hands, { passive: true })
  window.addEventListener('touchmove', hands, { passive: true })

  const put = (e: HTMLElement | null | undefined, x: number, y: number, w: number, h: number) => {
    if (e) { e.style.left = `${x}px`; e.style.top = `${y}px`; e.style.width = `${Math.max(0, w)}px`; e.style.height = `${Math.max(0, h)}px` }
  }
  const go = (s: Spring, goal: number, speed: number, dt: number) => (calm ? land(s, goal) : spin(s, goal, speed, dt))
  /** `stuck`: he scrolls the page himself, the frame stays on the thing. */
  const follow = (stuck: boolean, s: Spring, goal: number, speed: number, dt: number) => (stuck ? land(s, goal) : go(s, goal, speed, dt))

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    const { step, here, rtl, onMenu, onShown } = live.current
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 1 / 60
    last = now
    if (!first) first = now
    if (step.id !== id) {
      id = step.id; began = now; found = alone = rest = bring = brought = false; goneAt = lostAt = 0; scroll = null; iris = null
      el.bubble.dataset.rest = 'false'
    }

    // ── What the page looks like, camera aside ──
    const vw = document.documentElement.clientWidth, vh = window.innerHeight
    const phone = window.innerWidth <= PHONE
    const main = page()
    if (main && camOn) aim(main)
    const natural = el.top.offsetHeight + el.content.offsetHeight + el.foot.offsetHeight
    const size = { w: el.bubble.offsetWidth, h: Math.min(natural, vh - 24) }
    const under = step.menu && phone ? 4 : TOPBAR + 2
    const els = here ? targetsOf(step) : []
    const raw = union(els.map(boxOf))
    let goal: Placement | null = null, seen = false, pos = 0

    if (raw) {
      goneAt = 0
      if (alone) { alone = false; rest = false }
      const nav = step.menu ? els[0]!.closest<HTMLElement>('nav') : null
      const navBox = nav ? boxOf(nav) : null
      // The phone menu slides in: aim at where it will be.
      const slide = navBox && phone ? (rtl ? vw - navBox.right : -navBox.left) : 0
      const area = navBox && shift(navBox, slide, 0)
      const box = clipTo(raw, navBox)!, there = clipTo(shift(raw, slide, 0), area)!
      const scroller = nav ?? document.scrollingElement!
      pos = scroller.scrollTop
      const want = between(pos + boxOf(els[0]!).top - (navBox ? navBox.top + 10 : TOPBAR + 18), 0, scroller.scrollHeight - scroller.clientHeight)
      if (!rest && !bring && !brought) {
        const p = place(there, size, vw, vh, under)
        if (p.hole.top > there.top || p.hole.bottom < there.bottom || !onScreen(there, vw, vh, under)) bring = true
      }
      // Out of sight for a moment (scrolled away, menu closed): bring it back.
      seen = onScreen(box, vw, vh, under)
      if (seen || bring) lostAt = 0
      else if (!lostAt) lostAt = now
      else if (now - lostAt > 900) { lostAt = 0; rest = brought = false; bring = true; if (step.menu && phone) onMenu(true) }
      let ahead = 0
      if (bring) {
        ahead = pos - want
        scroll ??= spring(pos)
        go(scroll, want, SPEED.scroll, dt)
        if (landed(scroll, want, 0.5)) { land(scroll, want); bring = false; brought = true }
        if (nav) nav.scrollTop = scroll.x
        else window.scrollTo({ top: scroll.x, behavior: 'instant' })
        if (brought) scroll = null
      }
      // Where everything will stand once the page has stopped.
      goal = place(clipTo(shift(raw, slide, ahead), area)!, size, vw, vh, under)
      // A pixel of difference once the scroll has landed is no reason to move the message again.
      const same = kept && kept.id === id && kept.for === `${size.w}|${size.h}|${vw}|${vh}` && (['left', 'top', 'right', 'bottom'] as const).every((k) => Math.abs(kept!.at.hole[k] - goal!.hole[k]) < 3)
      if (same) goal = { ...goal, bubble: kept!.at.bubble, side: kept!.at.side }
      else kept = { id, for: `${size.w}|${size.h}|${vw}|${vh}`, at: goal }
      found = true
    } else if (here) {
      if (!goneAt) goneAt = now
      if (!alone && now - (found ? goneAt : began) > (found ? 1500 : 6000)) { alone = true; rest = bring = false; scroll = null }
    }

    // ── Goals ──
    if (now - first < wait) { if (!calm) camOn = true; paint(main, vw, vh); return }
    const lone = alone ? { left: (vw - size.w) / 2, top: Math.max(EDGE, (vh - size.h) / 2) } : null
    const spot = goal?.bubble ?? lone
    if (spot) hold = spot
    if (!shown && spot) {
      shown = true; onShown()
      land(card.left, spot.left); land(card.top, spot.top + (calm ? 0 : 90)); land(card.height, size.h)
      el.bubble.dataset.on = 'true'
    }
    const blind = shown && !goal && !(found && here && !alone)
    if (blind && !iris) { const x = (light.left.x + light.right.x) / 2, y = (light.top.x + light.bottom.x) / 2; iris = { left: x, top: y, right: x, bottom: y } }
    if (goal) iris = null
    const hole = goal?.hole ?? iris

    // ── Moves ──
    const turned = `${pos}|${window.scrollY}|${vw}|${vh}`
    const his = turned !== view && !bring && view !== '' && found
    view = turned
    const sideNow = goal?.side ?? side
    if (hole) for (const k of ['left', 'top', 'right', 'bottom'] as const) follow(his && rest, light[k], hole[k], SPEED.light, dt)
    if (shown && hold) {
      const to = { left: between(hold.left, EDGE, vw - size.w - EDGE), top: between(hold.top, EDGE, vh - size.h - EDGE), height: size.h }
      for (const k of ['left', 'top', 'height'] as const) follow(his && rest && sideNow === side, card[k], to[k], SPEED.card, dt)
      go(show, 1, 8.5, dt)
      go(veil, blind && !alone ? 0.5 : 0, SPEED.veil, dt)

      const still = (hole ? (['left', 'top', 'right', 'bottom'] as const).every((k) => landed(light[k], hole[k], 0.4)) : true)
        && (['left', 'top', 'height'] as const).every((k) => landed(card[k], to[k], 0.4)) && landed(show, 1, 0.004)
      const eye = calm ? FLAT : pose(!rest && ((blind && !alone) || now - began < 170), !!step.menu, rtl ? -1 : 1)
      for (const k of ['s', 'rx', 'ry'] as const) go(cam[k], eye[k], SPEED.camera, dt)
      const steady = landed(cam.s, eye.s, 0.0006) && landed(cam.rx, eye.rx, 0.03) && landed(cam.ry, eye.ry, 0.03)
      if (steady) for (const k of ['s', 'rx', 'ry'] as const) land(cam[k], eye[k])
      camOn = !calm && !(steady && eye === FLAT)

      const near = !!goal && Math.abs(card.left.x - to.left) + Math.abs(card.top.x - to.top) + Math.abs(light.left.x - goal.hole.left) + Math.abs(light.top.x - goal.hole.top) + Math.abs(light.bottom.x - goal.hole.bottom) < 24
      if (draw === 0) from = sideNow
      draw = clamp01(draw + (near && from === sideNow ? (calm ? 1 : dt / 0.5) : -dt / 0.09))

      const before = rest
      rest = still && steady && !bring && (alone || (!!goal && seen))
      if (rest && !before) {
        if (hole) for (const k of ['left', 'top', 'right', 'bottom'] as const) land(light[k], hole[k])
        for (const k of ['left', 'top', 'height'] as const) land(card[k], to[k])
        land(show, 1); land(veil, 0)
      }
      side = sideNow
    }
    const waits = String(blind && !alone && now - began > 350)
    if (el.bubble.dataset.wait !== waits) el.bubble.dataset.wait = waits
    if (el.ring.dataset.on !== String(!!goal)) el.ring.dataset.on = String(!!goal)
    if (!calm) run += RUN * dt
    paint(main, vw, vh)
    if (el.bubble.dataset.rest !== String(rest)) el.bubble.dataset.rest = String(rest)
  }

  function paint(main: HTMLElement | null, vw: number, vh: number): void {
    if (main) {
      // One layer for the whole visit: made once, then only moved (making it again at each step would cost an image).
      if (!calm && !main.style.willChange) { main.style.willChange = 'transform'; if (camOn) aim(main) }
      if (camOn) main.style.transform = lens({ s: cam.s.x, rx: cam.rx.x, ry: cam.ry.x })
      else if (main.style.transform) { main.style.removeProperty('transform'); main.style.removeProperty('transform-origin') }
    }
    const x = light.left.x, y = light.top.x, w = Math.max(0, light.right.x - x), h = Math.max(0, light.bottom.x - y)
    const c = { left: card.left.x, top: card.top.x, right: card.left.x + el.bubble.offsetWidth, bottom: card.top.x + card.height.x }
    const round = Math.min(RADIUS, w / 2, h / 2)
    const line = clamp01((Math.min(w, h) - 14) / 40)

    const now = `${x}|${y}|${w}|${h}|${c.left}|${c.top}|${c.bottom}|${show.x}|${veil.x}|${draw}|${vw}|${vh}|${rest}`
    // The light runs at every image; with reduced motion the arrow is drawn once.
    if (!calm || now !== inked) {
      inked = now
      const ctx = sheet(el.lines, vw, vh), a = arrowOf({ left: x, top: y, right: x + w, bottom: y + h }, c, from, vw)
      if (ctx) { dark(ctx, vw, vh, x, y, w, h, round, line); if (!calm) runLight(ctx, x, y, w, h, round, run, line); drawArrow(ctx, a, draw, calm ? 1 : run / RUN) }
      el.bubble.dataset.tip = draw > 0 ? `${a.x2},${a.y2}` : ''
    }
    if (now === key) return
    key = now
    put(el.ring, x, y, w, h)
    el.veil.style.opacity = veil.x.toFixed(3)
    // The thing framed can be used once everything stands still; until then nothing under the light takes a tap.
    if (el.shield.hidden !== rest) {
      el.shield.hidden = rest
      if (!rest) for (const e of el.walls) put(e, 0, 0, 0, 0)
    }
    if (rest) { put(el.walls[0], 0, 0, vw + 20, y); put(el.walls[1], 0, y + h, vw + 20, vh - y - h); put(el.walls[2], 0, y, x, h); put(el.walls[3], x + w, y, vw + 20 - x - w, h) }
    // The message leans into its own move, like a card in the hand.
    const far = 1 - show.x
    const tilt = (v: number) => between(v / 170, -7, 7)
    const rx = tilt(card.top.v) * -0.8 + far * 14, ry = tilt(card.left.v), scale = 1 - far * 0.12
    const flat = Math.abs(rx) < 0.02 && Math.abs(ry) < 0.02 && scale > 0.9995
    const at = (turn: string) => `translate3d(${c.left}px,${c.top}px,0)${flat ? '' : ` perspective(900px) rotateX(${rx.toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg) scale(${scale.toFixed(4)})`}${turn}`
    el.bubble.style.transform = at('')
    // Its shadow is a picture of its own, stretched with it: a large blur is never drawn again while the message grows.
    el.shade.style.transform = at(` translateY(${(card.height.x - SHADE) / 2}px) scaleY(${(card.height.x / SHADE).toFixed(4)})`)
    el.shade.style.opacity = clamp01(show.x * 1.5).toFixed(3)
    el.bubble.style.height = `${card.height.x}px`
    el.bubble.style.opacity = clamp01(show.x * 1.5).toFixed(3)
    el.bubble.dataset.long = String(rest && el.top.offsetHeight + el.content.offsetHeight + el.foot.offsetHeight > vh - 23)
  }

  raf = requestAnimationFrame(frame)
  return () => {
    cancelAnimationFrame(raf)
    window.removeEventListener('wheel', hands); window.removeEventListener('touchmove', hands)
    release()
    if (shown && !calm) farewell(el)
  }
}

/** A copy that only plays its way out: nothing in it can be pressed or read out. */
function haunt(ghost: HTMLElement): void {
  ghost.className = 'gt-ghosts'; ghost.inert = true; ghost.setAttribute('aria-hidden', 'true')
  for (const e of ghost.querySelectorAll('[id]')) if (!e.closest('svg')) e.removeAttribute('id')
  const css = document.querySelector('.gt style[data-guide-css]')
  if (css) ghost.append(css.cloneNode(true))
  document.body.append(ghost)
}
const SOFT = { easing: 'cubic-bezier(.3,0,.2,1)', fill: 'forwards' as const }

/** The last card steps back and the page lights up again. */
export function bow(card: HTMLElement): void {
  if (reduced()) return
  const ghost = document.createElement('div'), dim = document.createElement('div'), copy = card.cloneNode(true) as HTMLElement
  dim.className = 'gt-dim'; copy.removeAttribute('role')
  ghost.append(dim, copy)
  haunt(ghost)
  for (const e of [dim, copy, ...copy.querySelectorAll<HTMLElement>('*')]) e.style.animation = 'none'
  copy.animate([{ opacity: 1 }, { opacity: 0, transform: 'perspective(900px) translateY(26px) rotateX(-10deg) scale(.92)' }], { duration: 300, ...SOFT })
  dim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 480, ...SOFT })
  setTimeout(() => ghost.remove(), 500)
}

/** The visit leaves: the light opens on the whole page again (or gives way to the last card), the message steps back. */
function farewell(el: StageElements): void {
  const hole = el.ring.getBoundingClientRect(), ghost = el.root.cloneNode(true) as HTMLElement
  const bubble = ghost.querySelector<HTMLElement>('.gt-bubble')!, canvas = ghost.querySelector('canvas')!
  bubble.classList.remove('gt-bubble')
  for (const e of ghost.querySelectorAll('.gt-shield,.gt-wall,.gt-ring')) e.remove()
  haunt(ghost)
  bubble.animate([{ opacity: 1 }, { opacity: 0, transform: `${bubble.style.transform} perspective(900px) translateY(18px) rotateX(-8deg) scale(.93)` }], { duration: 260, ...SOFT })
  ghost.querySelector('.gt-shade')!.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, ...SOFT })
  const vw = document.documentElement.clientWidth, vh = window.innerHeight
  let first = 0
  const open = (now: number) => {
    if (!first) first = now
    // The last card brings its own dark: this one gives way to it. Otherwise the light opens on the whole page.
    const last = !!document.querySelector('.gt .gt-dim'), p = clamp01((now - first) / (last ? 420 : 560)), q = last ? 0 : easeInOut(p)
    const x = hole.left - (hole.left + 40) * q, y = hole.top - (hole.top + 40) * q, right = hole.right + (vw + 40 - hole.right) * q, bottom = hole.bottom + (vh + 40 - hole.bottom) * q
    const ctx = sheet(canvas, vw, vh)
    if (ctx) dark(ctx, vw, vh, x, y, right - x, bottom - y, Math.min(RADIUS, hole.width / 2, hole.height / 2), 1 - p)
    if (last) canvas.style.opacity = `${1 - p}`
    if (p < 1) requestAnimationFrame(open)
    else ghost.remove()
  }
  open(performance.now()); first = 0
  requestAnimationFrame(open)
  setTimeout(() => ghost.remove(), 1500)
}
