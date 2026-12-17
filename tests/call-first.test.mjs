// Call-first access: the waiting screen, where it sends the merchant, the shell gate and the founder's call list.
// Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import * as C from '../src/lib/call-first.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const g = (o = {}) => ({ needsActivation: false, needsPhone: false, needsEmail: false, needsCarrier: false, ...o })

test('waiting screen: phone and email first, stay while not activated, then Livraison', () => {
  assert.equal(C.nextAfterGate(g({ needsActivation: true, needsPhone: true })), '/completer-profil')
  assert.equal(C.nextAfterGate(g({ needsActivation: true })), null)
  assert.equal(C.nextAfterGate(g()), '/livraison')
  assert.equal(C.nextAfterGate(g({ needsCarrier: true })), '/configuration/livraison')
  for (const p of ['completer-profil', 'configuration/livraison']) assert.ok(existsSync(new URL(`../src/app/${p}/page.tsx`, import.meta.url)), p)
  assert.ok(existsSync(new URL('../src/app/(dashboard)/livraison/page.tsx', import.meta.url)))
})

test('WhatsApp link only with a real support number', () => {
  assert.equal(C.waitingWhatsappLink(null, 'x'), null)
  assert.equal(C.waitingWhatsappLink('12', 'x'), null)
  assert.equal(C.waitingWhatsappLink('+212 6 00 00 00 00', 'Bonjour & merci'), 'https://wa.me/212600000000?text=Bonjour%20%26%20merci')
  assert.deepEqual(C.CALL_MOMENTS.map((m) => m.id), ['matin', 'apres_midi', 'soir'])
})

test('every gate sends a waiting account to /en-attente; the page polls and saves the call time', () => {
  assert.match(read('../src/components/layout/AppShell.tsx'), /if \(g\.needsActivation\) \{ window\.location\.replace\('\/en-attente'\); return \}/)
  assert.match(read('../src/app/configuration/livraison/page.tsx'), /if \(g\.needsActivation\) \{ window\.location\.replace\('\/en-attente'\); return \}/)
  assert.match(read('../src/app/completer-profil/page.tsx'), /g\.needsActivation \? '\/en-attente'/)
  const page = read('../src/app/en-attente/page.tsx')
  assert.match(page, /setInterval\(\(\) => check\(false\), 30_000\)/)
  assert.match(page, /gateApi\.callRequest\(m\)/)
  assert.match(read('../src/lib/onboarding-gate-api.ts'), /'\/onboarding\/call-request'/)
})

test('founder call list: call time, « 0 commande » badge, activation explained', () => {
  const admin = read('../src/app/admin/stores/page.tsx')
  assert.match(admin, /r\.zero_orders && <span[^>]*>0 commande<\/span>/)
  assert.match(admin, /r\.call_moment \? CALL_MOMENT\[r\.call_moment\]/)
  // Modular billing: no free deliveries at activation, the merchant then chooses his plan.
  assert.match(admin, /modular === true \? 'il choisit ensuite sa formule' : 'il reçoit 20 livraisons offertes'/)
  assert.match(admin, /Son dashboard s’ouvre et \$\{gift\}/)
})

test('waiting screen strings exist in en, ar and es with the same placeholders', () => {
  const page = read('../src/app/en-attente/page.tsx')
  const keys = new Set([...page.matchAll(/tx\('([^']+)'/g)].map((m) => m[1]))
  for (const m of C.CALL_MOMENTS) { keys.add(m.label); keys.add(m.when) }
  const ph = (s) => [...s.matchAll(/\{\d+\}/g)].map((m) => m[0]).sort().join()
  for (const lang of ['en', 'ar', 'es']) {
    const d = JSON.parse(read(`../messages/ui/${lang}.json`))
    for (const k of keys) { assert.ok(d[k], `${lang}: ${k}`); assert.equal(ph(d[k]), ph(k), `${lang}: ${k}`) }
  }
})
