// Call-first access: the waiting screen, where it sends the merchant, the shell gate and the founder's call list.
// Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import * as C from '../src/lib/call-first.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const g = (o = {}) => ({ needsActivation: false, needsPhone: false, needsEmail: false, needsCarrier: false, ...o })

test('waiting screen: phone and email first, stay while not activated, then straight into the dashboard', () => {
  assert.equal(C.nextAfterGate(g({ needsActivation: true, needsPhone: true })), '/completer-profil')
  assert.equal(C.nextAfterGate(g({ needsActivation: true })), null)
  assert.equal(C.nextAfterGate(g()), '/dashboard')
  // No delivery company yet: the dashboard all the same (founder, 26 Dec 2026), the carrier is its first step.
  assert.equal(C.nextAfterGate(g({ needsCarrier: true })), '/dashboard')
  assert.doesNotMatch(read('../src/components/layout/AppShell.tsx'), /needsCarrier\) \{/)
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

test('founder call list: hot leads first with an alert, call summary, quiz passed without an account, activation explained', () => {
  const admin = read('../src/app/admin/stores/page.tsx')
  assert.match(admin, /adminApi\.calls\(\)/)
  assert.match(admin, /const ORDER: CallPriority\[\] = \['hot', 'warm', 'normal', 'zero'\]/)
  assert.match(admin, /role="alert"/)
  assert.match(admin, /lead\{c\.hot > 1 \? 's' : ''\} chaud/)
  assert.match(admin, /it\.callMoment \? CALL_MOMENT\[it\.callMoment\]/)
  assert.match(admin, /zero: \{ title: '« 0 commande » : en dernier', badge: '0 commande'/)
  assert.match(admin, /it\.kind === 'quiz' && <Badge tone="brand"><UserX size=\{11\} \/> Compte pas créé<\/Badge>/)
  assert.match(admin, /adminApi\.dismissCall\(it\.sessionId!, removing\.reason\)/)
  assert.match(admin, /it\.summary\.facts\.map/)
  assert.match(admin, /it\.summary\.talkingPoints\.map/)
  assert.match(admin, /navigator\.clipboard\.writeText\(it\.summaryText\)/)
  assert.match(admin, /const isOpen = \(it: CallItem\) => open\[it\.key\] \?\? it\.priority === 'hot'/)
  // Modular billing: no free deliveries at activation, the merchant then chooses his plan.
  assert.match(admin, /modular === true \? 'sa formule s’active avec' : 'il reçoit 20 livraisons offertes'/)
  assert.match(admin, /Son dashboard s’ouvre et \$\{gift\}/)
  const api = read('../src/lib/admin-api.ts')
  assert.match(api, /calls: \(\) => call<CallQueue>\('\/calls'\)/)
  assert.match(api, /`\/calls\/quiz\/\$\{encodeURIComponent\(sessionId\)\}\/dismiss`/)
  const layout = read('../src/app/admin/layout.tsx')
  assert.match(layout, /href === '\/admin\/stores' && hotCalls > 0/)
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
