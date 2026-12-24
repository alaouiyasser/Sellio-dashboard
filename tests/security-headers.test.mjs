// Every page is sent with the browser protections set in next.config.ts.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const config = readFileSync(new URL('../next.config.ts', import.meta.url), 'utf8')

test('the protections cover every path', () => {
  assert.match(config, /source: '\/:path\*', headers: securityHeaders/)
  for (const h of ['X-Content-Type-Options', 'X-Frame-Options', 'Content-Security-Policy', 'Referrer-Policy', 'Permissions-Policy']) assert.ok(config.includes(`'${h}'`), h)
})

test('the camera stays available to the team app (parcel labels)', () => {
  assert.match(config, /camera=\(self\)/)
})
