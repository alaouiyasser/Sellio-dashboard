// Dashboard page-loading bar and button press feedback.
// Run: npm test  (node --test; Node ≥ 22.18 strips the types of src/lib/nav-progress.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as N from '../src/lib/nav-progress.ts'

const here = { origin: 'https://app.sellio.test', pathname: '/orders', search: '' }
const click = (o = {}) => ({ href: '/stock', target: null, download: false, button: 0, meta: false, ctrl: false, shift: false, alt: false, defaultPrevented: false, ...o })

test('trickle: grows fast then slowly, never past 90 %', () => {
  let p = 0.08
  for (let i = 0; i < 500; i++) { const n = N.trickle(p); assert.ok(n >= p); p = n }
  assert.equal(p, 0.9)
  assert.ok(N.trickle(0.1) - 0.1 > N.trickle(0.6) - 0.6)
  assert.equal(N.trickle(NaN), 0.08)
})

test('starts only for another dashboard page in this tab', () => {
  assert.equal(N.startsNavigation(click(), here), true)
  assert.equal(N.startsNavigation(click({ href: '/orders?status=pending' }), here), true)
  assert.equal(N.startsNavigation(click({ href: '/orders' }), here), false)
  assert.equal(N.startsNavigation(click({ href: '#top' }), here), false)
  assert.equal(N.startsNavigation(click({ href: 'https://wa.me/212600000000' }), here), false)
  assert.equal(N.startsNavigation(click({ href: 'mailto:a@b.c' }), here), false)
  assert.equal(N.startsNavigation(click({ target: '_blank' }), here), false)
  assert.equal(N.startsNavigation(click({ meta: true }), here), false)
  assert.equal(N.startsNavigation(click({ ctrl: true }), here), false)
  assert.equal(N.startsNavigation(click({ button: 1 }), here), false)
  assert.equal(N.startsNavigation(click({ download: true }), here), false)
  assert.equal(N.startsNavigation(click({ defaultPrevented: true }), here), false)
  assert.equal(N.startsNavigation(click({ href: null }), here), false)
})

test('the bar is mounted in the merchant shell and the founder console, styled in the Sellio brand blue, and buttons react to a press', () => {
  const shell = readFileSync(new URL('../src/components/layout/AppShell.tsx', import.meta.url), 'utf8')
  const admin = readFileSync(new URL('../src/app/admin/layout.tsx', import.meta.url), 'utf8')
  for (const src of [shell, admin]) assert.match(src, /<NavProgress \/>/)
  const css = readFileSync(new URL('../src/app/globals.css', import.meta.url), 'utf8')
  assert.match(css, /\.nav-progress-bar/)
  assert.match(css, /--np-from: #1800AD/i); assert.doesNotMatch(css, /#00e5ff/i)
  assert.match(css, /:active/)
  assert.match(css, /scale: \.96/)
  assert.match(css, /focus-visible/)
  const kit = readFileSync(new URL('../src/components/storefront/kit.tsx', import.meta.url), 'utf8')
  assert.match(kit, /sf-root :where\(button/); assert.match(kit, /data-sf-btn/)
})
