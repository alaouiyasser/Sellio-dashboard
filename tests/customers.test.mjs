// « Analyse clients » and « Agent IA » (founder's menu, 19 Dec 2026): search, filters, sorting, segment labels,
// delays, and the moves from Paramètres / Intégrations.
// Run: npm test  (Node ≥ 22.18 strips the types of src/lib/customers.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as C from '../src/lib/customers.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const row = (o) => ({ key: '212600000000', phone: '0600000000', name: null, city: null, orders: 1, confirmed: 1, delivered: 0, returned: 0, cancelled: 0, open: 0, spent: 0, lastOrderAt: '2026-12-01T10:00:00Z', firstOrderAt: '2026-12-01T10:00:00Z', deliveryRate: null, returnRate: null, blocked: false, segment: 'new', rating: null, ...o })
const rows = [
  row({ key: 'a', phone: '0612345678', name: 'Salma Idrissi', city: 'Tanger', orders: 4, delivered: 3, spent: 900, segment: 'loyal', lastOrderAt: '2026-12-10T10:00:00Z' }),
  row({ key: 'b', phone: '+212698765432', name: 'Omar', city: 'Casablanca', orders: 3, returned: 2, segment: 'risky', lastOrderAt: '2026-12-15T10:00:00Z' }),
  row({ key: 'c', phone: '0700112233', name: 'Nadia', city: 'Tétouan', segment: 'new', lastOrderAt: '2026-12-18T10:00:00Z' }),
]

test('search by name, city or phone in any spelling (06…, +212…, 212…)', () => {
  assert.deepEqual(C.filterCustomers(rows, 'salma', 'all', 'recent').map((r) => r.key), ['a'])
  assert.deepEqual(C.filterCustomers(rows, 'casa', 'all', 'recent').map((r) => r.key), ['b'])
  assert.deepEqual(C.filterCustomers(rows, '0698765432', 'all', 'recent').map((r) => r.key), ['b'])
  assert.deepEqual(C.filterCustomers(rows, '+212 612 34', 'all', 'recent').map((r) => r.key), ['a'])
  assert.deepEqual(C.filterCustomers(rows, '', 'all', 'recent').map((r) => r.key), ['c', 'b', 'a'])
})

test('segment filter, counts and sorts', () => {
  assert.deepEqual(C.filterCustomers(rows, '', 'risky', 'recent').map((r) => r.key), ['b'])
  assert.deepEqual(C.segmentCounts(rows), { all: 3, loyal: 1, new: 1, regular: 0, risky: 1, blocked: 0 })
  assert.deepEqual(C.filterCustomers(rows, '', 'all', 'orders').map((r) => r.key), ['a', 'b', 'c'])
  assert.deepEqual(C.filterCustomers(rows, '', 'all', 'spent').map((r) => r.key)[0], 'a')
  assert.deepEqual(C.filterCustomers(rows, '', 'all', 'returns').map((r) => r.key)[0], 'b')
  for (const s of ['loyal', 'new', 'regular', 'risky', 'blocked']) assert.ok(C.SEGMENTS[s].label && C.SEGMENTS[s].hint, s)
})

test('delays and rate changes', () => {
  assert.equal(C.fmtMinutes(null), null)
  assert.equal(C.fmtMinutes(12.4), '12 min')
  assert.equal(C.fmtMinutes(125), '2 h 05')
  assert.equal(C.fmtMinutes(120), '2 h')
  assert.equal(C.fmtMinutes(60 * 27), '1 j 3 h')
  assert.equal(C.rateChange(72.5, 70), 2.5)
  assert.equal(C.rateChange(null, 70), null)
})

test('pages: AI settings and WhatsApp number on « Agent IA », pixels on their own page, Sites without them', () => {
  const agent = read('../src/app/(dashboard)/agent-ia/page.tsx')
  assert.match(agent, /<AiModeSettings \/>/)
  assert.match(agent, /<IntegrationsManager scope="whatsapp" embedded \/>/)
  assert.match(agent, /const query = periodQuery\(period\)/)
  assert.match(agent, /fetchAgentStats\(query\)/)
  const settings = read('../src/app/(dashboard)/settings/page.tsx')
  assert.ok(!settings.includes('<AiModeSettings'), 'AI settings left Paramètres')
  assert.match(settings, /href="\/agent-ia"/)
  assert.match(read('../src/app/(dashboard)/pixels/page.tsx'), /<IntegrationsManager scope="pixels" \/>/)
  const mgr = read('../src/components/integrations/IntegrationsManager.tsx')
  assert.match(mgr, /scope === 'pixels' && tid && <PixelListCard tenantId=\{tid\} platform="meta" \/>/)
  assert.match(mgr, /\{scope === 'whatsapp' && \(waMode/)
  // Old links: /integrations#pixel… → /pixels, #whatsapp → /agent-ia, #livraison → /livraison.
  const page = read('../src/components/integrations/IntegrationsPage.tsx')
  for (const to of ['/livraison', '/pixels', '/agent-ia']) assert.ok(page.includes(`router.replace('${to}')`), to)
  // A customer row opens its page; blocking asks once more.
  assert.match(read('../src/app/(dashboard)/clients/page.tsx'), /href=\{`\/clients\/\$\{encodeURIComponent\(r\.key\)\}`\}/)
  assert.match(read('../src/app/(dashboard)/clients/[key]/page.tsx'), /if \(!c\.blocked && !sure\) \{ setSure\(true\); return \}/)
})

test('every new text exists in en, ar and es with the same placeholders', () => {
  const files = ['../src/app/(dashboard)/clients/page.tsx', '../src/app/(dashboard)/clients/[key]/page.tsx', '../src/app/(dashboard)/agent-ia/page.tsx', '../src/components/clients/ui.tsx']
  const keys = new Set()
  for (const f of files) for (const m of read(f).matchAll(/tx\(\s*'((?:[^'\\]|\\.)*)'/g)) keys.add(m[1])
  for (const s of Object.values(C.SEGMENTS)) { keys.add(s.label); keys.add(s.hint) }
  for (const lang of ['en', 'ar', 'es']) {
    const d = JSON.parse(read(`../messages/ui/${lang}.json`))
    for (const k of keys) {
      assert.ok(d[k], `${lang}: ${k}`)
      assert.deepEqual((d[k].match(/\{\d\}/g) ?? []).sort(), (k.match(/\{\d\}/g) ?? []).sort(), `${lang}: ${k}`)
    }
  }
})
