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
  // In « Planifiés » with its time; the fiche keeps it too.
  assert.match(page, /plannedByMerchant\(it\) && it\.contact && <span[^>]*> · \{it\.contact\.channel === 'whatsapp' \? 'il préfère WhatsApp' : 'il préfère un appel'\} \(son choix\)/)
  assert.match(page, /\{it\.contact\.channel === 'whatsapp' \? 'WhatsApp' : 'Un appel'\} : \{dateFr\(it\.contact\.at, true\)\}/)
})

test('no « Et maintenant ? » block (it spoke only of the call); shorter WhatsApp button in every language', () => {
  const page = read('../src/app/en-attente/page.tsx')
  assert.doesNotMatch(page, /Et maintenant|NextSteps|L’appel dure/)
  assert.match(read('../src/components/quiz/ContactChoice.tsx'), /tx\('Écrire sur WhatsApp'\)/)
  for (const l of ['ar', 'en', 'es']) {
    const m = JSON.parse(read(`../messages/ui/${l}.json`))
    for (const k of ['Écrire sur WhatsApp', 'Choisissez WhatsApp ou un appel', 'Choisissez le moment qui vous convient', 'Ce moment est passé : choisissez-en un autre']) assert.ok(m[k], `${l}: ${k}`)
  }
})
