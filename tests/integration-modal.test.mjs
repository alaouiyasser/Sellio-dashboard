// Delivery / store connection modals: never taller than the screen, their content scrolls inside, and
// « Enregistrer » stays in view (Ozon's form is longer than a laptop screen: the page looked frozen).
// Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('connect modal scrolls inside the screen and keeps « Enregistrer » visible', () => {
  const m = read('../src/components/integrations/IntegrationsManager.tsx')
  assert.match(m, /const modalPanel: React\.CSSProperties = \{[^}]*maxHeight: 'calc\(100dvh - 32px\)'[^}]*overflowY: 'auto'/)
  assert.equal((m.match(/style=\{\{ \.\.\.modalPanel/g) ?? []).length, 2) // connect + WhatsApp number
  assert.match(m, /position: 'sticky', bottom: 0, background: 'var\(--card\)'[^\n]*\n[^\n]*Annuler[\s\S]{0,400}Enregistrer/)
})

test('older grid modal has the same limit', () => {
  assert.match(read('../src/components/integrations/IntegrationsGrid.tsx'), /maxHeight: 'calc\(100dvh - 32px\)', overflowY: 'auto'/)
})
