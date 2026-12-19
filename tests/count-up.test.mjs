// Count-up figures (Tableau de bord, Bénéfice), button press feedback, page bar fixes.
// Run: npm test  (node --test; Node ≥ 22.18 strips the types of src/lib/count-up.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as C from '../src/lib/count-up.ts'

test('easeOutExpo: 0 → 1, fast start, soft end', () => {
  assert.equal(C.easeOutExpo(0), 0)
  assert.equal(C.easeOutExpo(1), 1)
  assert.ok(C.easeOutExpo(0.2) > 0.7)
  assert.ok(C.easeOutExpo(0.9) - C.easeOutExpo(0.8) < 0.01)
  for (let t = 0; t < 1; t += 0.05) assert.ok(C.easeOutExpo(t + 0.05) >= C.easeOutExpo(t))
})

test('frames end exactly on the value, rounded to its decimals, also counting down', () => {
  assert.equal(C.frameValue(0, 1234, 1), 1234)
  assert.equal(C.frameValue(0, 12.5, 1, 1), 12.5)
  assert.equal(Number.isInteger(C.frameValue(0, 1234, 0.37)), true)
  const v = C.frameValue(500, 100, 0.5)
  assert.ok(v < 500 && v >= 100)
  assert.equal(C.frameValue(0, 0, 0.5), 0)
})

test('duration: 0 when nothing moves, 0.7 to 1.4 s otherwise', () => {
  assert.equal(C.countDuration(5, 5), 0)
  assert.ok(C.countDuration(0, 3) >= 700)
  assert.ok(C.countDuration(0, 10_000_000) <= 1400)
})

test('the dashboard and profit pages use CountUp; buttons and the page bar are wired', () => {
  const home = readFileSync(new URL('../src/app/(dashboard)/dashboard/page.tsx', import.meta.url), 'utf8')
  const profit = readFileSync(new URL('../src/app/(dashboard)/profit/page.tsx', import.meta.url), 'utf8')
  assert.match(home, /<CountUp\b/)
  assert.match(profit, /<CountUp\b/)
  const bar = readFileSync(new URL('../src/components/layout/NavProgress.tsx', import.meta.url), 'utf8')
  assert.match(bar, /addEventListener\('click', onClick, true\)/, 'capture phase: Next <Link> cancels the click')
  const shell = readFileSync(new URL('../src/components/layout/AppShell.tsx', import.meta.url), 'utf8')
  assert.match(shell, /<PressFeedback \/>/)
  const press = readFileSync(new URL('../src/components/layout/PressFeedback.tsx', import.meta.url), 'utf8')
  assert.match(press, /touchstart/)
})
