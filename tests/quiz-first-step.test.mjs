// Quiz /demarrer, first screen (23 Dec 2026). Run: npm test.
// Since 20 Dec, visitors from the ads left on a bare « combien de commandes ? » with nothing about Sellio.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const ar = JSON.parse(read('../messages/ui/ar.json'))

test('question 1 opens with what Sellio does, that signup is free, and a hint; every line exists in Arabic', () => {
  const page = read('../src/app/demarrer/page.tsx')
  assert.match(page, /\{!noAccount && <Intro \/>\}/)
  assert.match(page, /hint=\{tx\('En moyenne, toutes plateformes confondues\. Il n’y a pas de mauvaise réponse\.'\)\}/)
  for (const line of ['Moins d’appels, moins de retours', 'Inscription gratuite, en 1 minute environ']) assert.ok(page.includes(line), line)
  const keys = [...page.matchAll(/tx\('([^']+)'/g)].map((m) => m[1])
  const missing = keys.filter((k) => !(k in ar))
  assert.deepEqual(missing, [], 'missing Arabic: ' + missing.join(' | '))
})
