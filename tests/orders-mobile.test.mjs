// Orders on a phone: one card per order instead of a 760 px table, with call / WhatsApp buttons.
// Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const page = read('../src/app/(dashboard)/orders/page.tsx')

test('phone shows cards; the table stays for larger screens', () => {
  assert.match(page, /const isMobile = useIsMobile\(\)/)
  assert.match(page, /\{isMobile \? \(/)
  assert.match(page, /<OrderCard key=\{o\.id\}/)
  assert.match(page, /minWidth: 760/)
})

test('each card opens the order and calls or WhatsApps the client', () => {
  assert.match(page, /window\.location\.href = `\/orders\/\$\{o\.id\}`/)
  assert.match(page, /href=\{`tel:\$\{phone\.replace/)
  assert.match(page, /const wa = waLink\(phone\)/)
  assert.match(page, /rel="noopener noreferrer"/)
  // Loading and empty states exist on the phone too.
  assert.equal((page.match(/Aucune commande sur cette période\./g) ?? []).length, 2)
})

test('new strings exist in en, ar and es', () => {
  for (const lang of ['en', 'ar', 'es']) {
    const d = JSON.parse(read(`../messages/ui/${lang}.json`))
    for (const k of ['Ouvrir la commande {0}', 'Appeler', 'WhatsApp']) assert.ok(d[k], `${lang}: ${k}`)
  }
})
