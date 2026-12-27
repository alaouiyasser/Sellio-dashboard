// Contact choice at the end of the sign-up (founder, 27 Dec 2026).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('waiting screen: WhatsApp or a call, slots from the API, WhatsApp opened in place inside Instagram', () => {
  const c = read('../src/components/quiz/ContactChoice.tsx')
  assert.match(c, /Comment préférez-vous être contacté \?/)
  assert.match(c, /\['whatsapp', MessageCircle, 'WhatsApp'\], \['appel', Phone, 'Appel'\]/)
  assert.match(c, /gate\.contactSlots/)                                     // slots come from the API (none already past)
  assert.match(c, /\/Instagram\|FBAN\|FBAV\|FB_IAB\/i/)
  assert.match(c, /inAppBrowser\(\) \? \{\} : \{ target: '_blank'/)
  assert.match(c, /encodeURIComponent\(gate\.activationText\)/)            // the message typed by the API, in French
  const page = read('../src/app/en-attente/page.tsx')
  assert.match(page, /\(gate\.contactSlots\?\.length \?\? 0\) > 0 \? <ContactChoice gate=\{gate\} onSaved=\{setGate\} \/>/)
})

test('call list: the merchant’s choice shows with its time', () => {
  const page = read('../src/app/admin/stores/page.tsx')
  assert.match(page, /it\.contact\.channel === 'whatsapp' \? 'Préfère WhatsApp' : 'Préfère un appel'/)
  const r = read('../src/components/admin/CallResults.tsx')
  assert.ok(r.indexOf('calls?.callbackDue') < r.indexOf('if (!calls?.last) return null'))
})
