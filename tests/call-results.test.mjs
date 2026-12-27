// Call results in the founder's call list (26 Dec 2026).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('call list: one tap per result, « À rappeler » asks when, history with dates, SQL reminder until it runs', () => {
  const c = readFileSync(new URL('../src/components/admin/CallResults.tsx', import.meta.url), 'utf8')
  for (const l of ['Injoignable', 'À rappeler', 'Intéressé, à suivre', 'Parlé, sans suite', 'Message WhatsApp envoyé', 'Pas intéressé', 'Pas sérieux', 'Mauvais numéro', 'S’est retiré'])
    assert.ok(c.includes(`label: '${l}'`), l)
  assert.match(c, /o\.id === 'rappeler' \? setCallback/)
  assert.match(c, /Dans 1 h[\s\S]*Ce soir 19 h[\s\S]*Demain 10 h[\s\S]*Demain 18 h/)
  assert.match(c, /dateFr\(h\.at, true\)/)
  assert.match(c, /docs\/sql\/2026-12-27-call-results\.sql/)
  const page = readFileSync(new URL('../src/app/admin/stores/page.tsx', import.meta.url), 'utf8')
  assert.match(page, /<CallResults item=\{it\} ready=\{queue\.resultsReady === true\}/)
  assert.match(page, /<CallStatusBadge calls=\{it\.calls\} \/>/)
})
