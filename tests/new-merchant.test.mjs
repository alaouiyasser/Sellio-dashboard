// « Nouveau marchand » on the founder's merchants page (26 Dec 2026).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('merchants page: « Nouveau marchand » badge with its rule, and a « Nouveaux » filter', () => {
  const s = readFileSync(new URL('../src/app/admin/merchants/page.tsx', import.meta.url), 'utf8')
  assert.match(s, /\{ k: 'new', label: 'Nouveaux' \}/)
  assert.match(s, /filter === 'new' \? !!m\.newMerchant/)
  assert.match(s, /<Badge tone="brand">Nouveau marchand<\/Badge>/)
  assert.match(s, /jusqu’à sa première commande livrée, 14 jours au plus/)
})
