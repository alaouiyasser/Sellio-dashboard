// Store photo zoom (lightbox): clamping, zoom at a point, pinch (also started on the page), swipe; nothing on hover.
// Run: npm test  (node --test; Node ≥ 22.18 strips the types of src/lib/zoom.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as Z from '../src/lib/zoom.ts'

const size = { w: 400, h: 600 }

test('clamp: scale 1..4, the photo never pulled past its own edges', () => {
  assert.deepEqual(Z.clampView({ s: 0.5, x: 30, y: -30 }, size), { s: 1, x: 0, y: 0 })
  assert.deepEqual(Z.clampView({ s: 9, x: 0, y: 0 }, size), { s: 4, x: 0, y: 0 })
  assert.deepEqual(Z.clampView({ s: 2, x: 999, y: -999 }, size), { s: 2, x: 200, y: -300 })
})

test('zoom at a point keeps that point still', () => {
  const p = { x: 100, y: -50 }
  const v = Z.zoomAt(Z.IDENTITY, 2, p, size)
  // photo point q under p: p = x + s·q; before q = p, after it must still be p
  assert.equal(v.x + v.s * p.x, p.x); assert.equal(v.y + v.s * p.y, p.y)
  assert.deepEqual(v, { s: 2, x: -100, y: 50 })
})

test('double tap: in at the point, then back to the whole photo', () => {
  const v = Z.toggleZoom(Z.IDENTITY, { x: 0, y: 0 }, size)
  assert.equal(v.s, Z.TAP_SCALE)
  assert.deepEqual(Z.toggleZoom(v, { x: 10, y: 10 }, size), Z.IDENTITY)
})

test('pinch: fingers apart doubles the zoom; the point pinched stays under the fingers, edges settle on release', () => {
  const o = { x: 0, y: 0 }
  assert.deepEqual(Z.pinch(Z.IDENTITY, 100, o, 200, o), { s: 2, x: 0, y: 0 })
  assert.deepEqual(Z.pinch(Z.IDENTITY, 0, o, 50, o), Z.IDENTITY)
  // The photo point under the first middle is still under the middle after moving both fingers.
  const m0 = { x: 40, y: -30 }, m1 = { x: 90, y: 60 }, v = Z.pinch(Z.IDENTITY, 100, m0, 250, m1)
  assert.equal(v.x + v.s * m0.x, m1.x); assert.equal(v.y + v.s * m0.y, m1.y)
  // Smaller than its box only while the fingers are down, never beyond the maximum.
  assert.equal(Z.pinch({ s: 2, x: 0, y: 0 }, 200, o, 20, o).s, Z.PINCH_MIN)
  assert.equal(Z.clampView(Z.pinch({ s: 2, x: 0, y: 0 }, 200, o, 20, o), size).s, 1)
  assert.equal(Z.pinch(Z.IDENTITY, 10, o, 900, o).s, Z.MAX_SCALE)
})

test('photo size in its box: whole or filling it; unknown size = the box', () => {
  assert.deepEqual(Z.fitSize({ w: 800, h: 1000 }, { w: 400, h: 400 }), { w: 320, h: 400 })
  assert.deepEqual(Z.fitSize({ w: 800, h: 1000 }, { w: 400, h: 400 }, 'cover'), { w: 400, h: 500 })
  assert.deepEqual(Z.fitSize({ w: 0, h: 0 }, { w: 400, h: 300 }), { w: 400, h: 300 })
})

test('a pinch started on the page: the viewer photo is drawn exactly over the page photo', () => {
  const stage = { left: 0, top: 64, width: 390, height: 640 }, photo = { w: 800, h: 1000 }
  for (const fit of ['contain', 'cover']) {
    const box = { left: 20, top: 300, width: 350, height: 350 }
    const v = Z.viewFrom(box, fit, photo, stage)
    const page = Z.fitSize(photo, { w: 350, h: 350 }, fit), full = Z.fitSize(photo, { w: 390, h: 640 })
    assert.ok(Math.abs(full.w * v.s - page.w) < 1e-9 && Math.abs(full.h * v.s - page.h) < 1e-9, fit)
    assert.equal(stage.left + stage.width / 2 + v.x, 195); assert.equal(stage.top + stage.height / 2 + v.y, 475)
  }
  assert.deepEqual(Z.viewFrom({ left: 0, top: 0, width: 0, height: 0 }, 'contain', photo, stage), Z.IDENTITY)
})

test('end of that pinch: spread = the viewer stays, pinched in or barely moved = back to the page', () => {
  const main = { s: 0.92, x: 0, y: 0 }, tile = { s: 0.45, x: 0, y: 0 }
  assert.equal(Z.backToPage(main, { s: 1.8, x: 0, y: 0 }), false)
  assert.equal(Z.backToPage(main, { s: 0.95, x: 0, y: 0 }), true)
  assert.equal(Z.backToPage(main, { s: 0.6, x: 0, y: 0 }), true)
  assert.equal(Z.backToPage(tile, { s: 0.8, x: 0, y: 0 }), false)
  assert.equal(Z.backToPage(tile, { s: 0.46, x: 0, y: 0 }), true)
})

test('on the photo or beside it (a tap beside closes)', () => {
  const s = { w: 300, h: 400 }
  assert.equal(Z.onPhoto({ x: 149, y: -199 }, Z.IDENTITY, s), true)
  assert.equal(Z.onPhoto({ x: 160, y: 0 }, Z.IDENTITY, s), false)
  assert.equal(Z.onPhoto({ x: 160, y: 0 }, { s: 2, x: 0, y: 0 }, s), true)
})

test('swipe: past the threshold only, wrapping, one photo never moves', () => {
  assert.equal(Z.swipeTo(0, 3, -80), 1)
  assert.equal(Z.swipeTo(0, 3, 80), 2)
  assert.equal(Z.swipeTo(2, 3, -80), 0)
  assert.equal(Z.swipeTo(1, 3, -20), 1)
  assert.equal(Z.swipeTo(0, 1, -200), 0)
})

const read = (f) => readFileSync(new URL(`../src/components/storefront/${f}`, import.meta.url), 'utf8')

test('the photo never zooms by itself: no hover rule on it, no mouse-move listener', () => {
  const kit = read('kit.tsx')
  assert.doesNotMatch(kit, /\.sf-zoom[^{]*:hover[^{]*img[^{]*\{/)
  assert.doesNotMatch(kit, /\.sf-zoom[^{]*\{[^}]*(transform|scale)\s*:\s*(scale|[\d.])/)
  for (const f of ['ProductView.tsx', 'ZoomButton.tsx', 'kit.tsx']) assert.doesNotMatch(read(f), /onMouse(Move|Enter|Over)|hoverOrigin/, f)
})

test('the viewer: the opening animation never holds the photo transform (it hid every zoom)', () => {
  const css = /<style>\{`([\s\S]*?)`\}<\/style>/.exec(read('Lightbox.tsx'))[1].replace(/\/\*[\s\S]*?\*\//g, '')
  for (const [, v] of css.matchAll(/animation:\s*([^;}]+)/g)) assert.doesNotMatch(v, /\b(both|forwards)\b/, v)
  assert.doesNotMatch(/@keyframes sf-lb-in \{[^@]*/.exec(css)[0], /transform|scale/)
})

test('the product page opens the viewer from the main photo and the Photos block, by tap or by pinch', () => {
  const pv = read('ProductView.tsx')
  assert.match(pv, /<Lightbox\b[^>]*from=\{viewer\.start\}/)
  assert.match(pv, /<ZoomButton\b/)
  assert.match(read('kit.tsx'), /<ZoomButton\b/)
  const zb = read('ZoomButton.tsx')
  for (const must of ["'touchstart', start, opts", 'passive: false', 'e.touches.length !== 2', 'e.cancelable', 'aria-haspopup="dialog"', 'onClick'])
    assert.ok(zb.includes(must), must)
  const lb = read('Lightbox.tsx')
  for (const must of ['role="dialog"', 'aria-modal', 'Escape', 'ArrowRight', 'ArrowLeft', 'onPointerDown', "'wheel'", "touchAction: 'none'", 'prefers-reduced-motion', 'touchmove', 'DISMISS_PX'])
    assert.ok(lb.includes(must), must)
})
