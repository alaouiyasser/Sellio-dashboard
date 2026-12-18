// Store photo zoom (lightbox): clamping, zoom at a point, pinch, swipe, hover origin.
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

test('pinch: fingers apart doubles the zoom around their middle; never below 1', () => {
  const v = Z.pinch(Z.IDENTITY, 100, { x: 0, y: 0 }, 200, { x: 0, y: 0 }, size)
  assert.deepEqual(v, { s: 2, x: 0, y: 0 })
  assert.equal(Z.pinch({ s: 2, x: 0, y: 0 }, 200, { x: 0, y: 0 }, 20, { x: 0, y: 0 }, size).s, 1)
  assert.deepEqual(Z.pinch(Z.IDENTITY, 0, { x: 0, y: 0 }, 50, { x: 0, y: 0 }, size), Z.IDENTITY)
})

test('swipe: past the threshold only, wrapping, one photo never moves', () => {
  assert.equal(Z.swipeTo(0, 3, -80), 1)
  assert.equal(Z.swipeTo(0, 3, 80), 2)
  assert.equal(Z.swipeTo(2, 3, -80), 0)
  assert.equal(Z.swipeTo(1, 3, -20), 1)
  assert.equal(Z.swipeTo(0, 1, -200), 0)
})

test('hover origin in percent, clamped to the box', () => {
  const box = { left: 100, top: 100, width: 200, height: 400 }
  assert.equal(Z.hoverOrigin(200, 300, box), '50% 50%')
  assert.equal(Z.hoverOrigin(0, 900, box), '0% 100%')
  assert.equal(Z.hoverOrigin(5, 5, { left: 0, top: 0, width: 0, height: 0 }), '50% 50%')
})

test('the product page opens the lightbox from the main photo and the Photos block', () => {
  const pv = readFileSync(new URL('../src/components/storefront/ProductView.tsx', import.meta.url), 'utf8')
  assert.match(pv, /<Lightbox\b/)
  assert.match(pv, /onOpen=/)
  const lb = readFileSync(new URL('../src/components/storefront/Lightbox.tsx', import.meta.url), 'utf8')
  for (const must of ['role="dialog"', 'aria-modal', 'Escape', 'ArrowRight', 'ArrowLeft', 'onPointerDown', "'wheel'", "touchAction: 'none'", 'prefers-reduced-motion'])
    assert.ok(lb.includes(must), must)
})
