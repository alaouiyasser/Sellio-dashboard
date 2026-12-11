// Quiz /demarrer page rules (src/lib/quiz-rules.ts). Run: npm test.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { attributionFromUrl, isMoroccanMobile, visibleSteps } from '../src/lib/quiz-rules.ts'

test('visibleSteps: website question hidden when « no_site » is chosen (5 steps instead of 6)', () => {
  assert.deepEqual(visibleSteps(null), [1, 2, 3, 4, 5, 6])
  assert.deepEqual(visibleSteps(['carrier_entry']), [1, 2, 3, 4, 5, 6])
  assert.deepEqual(visibleSteps(['no_site', 'other']), [1, 2, 3, 5, 6])
})

test('isMoroccanMobile: 06 / 07 + 8 digits, like the API', () => {
  for (const p of ['0612345678', '07 12 34 56 78', '+212612345678', '00212712345678']) assert.ok(isMoroccanMobile(p), p)
  for (const p of ['0512345678', '061234567', '+33612345678', 'abc']) assert.ok(!isMoroccanMobile(p), p)
})

test('attributionFromUrl: utm_* and fbclid kept, other params dropped, fbp / fbc added', () => {
  assert.deepEqual(attributionFromUrl('?utm_campaign=dec&utm_content=video-a&fbclid=IwAR1&x=1', { fbp: 'fb.1.1.2' }),
    { utm_campaign: 'dec', utm_content: 'video-a', fbclid: 'IwAR1', fbp: 'fb.1.1.2' })
  assert.deepEqual(attributionFromUrl(''), {})
})
