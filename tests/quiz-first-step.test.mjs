// Quiz /demarrer, first screen (23 Dec 2026). Run: npm test.
// Since 20 Dec, visitors from the ads left on a bare « combien de commandes ? » with nothing about Sellio.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const ar = JSON.parse(read('../messages/ui/ar.json'))

test('a welcome screen says what Sellio does and that signup is free before question 1; every line exists in Arabic', () => {
  const page = read('../src/app/demarrer/page.tsx')
  const screens = read('../src/components/quiz/SignupScreens.tsx')
  // Dec 25: the welcome screen (components/quiz/SignupScreens.tsx) replaced the block above question 1.
  assert.match(page, /const showWelcome = !!quiz && step === 1 && !quiz\.answers\.orders_bucket && !welcomed && !noAccount/)
  assert.match(page, /showWelcome \? \(\s*<Welcome onStart=\{start\} \/>/)
  assert.match(page, /hint=\{tx\('En moyenne, toutes plateformes confondues\. Il n’y a pas de mauvaise réponse\.'\)\}/)
  for (const line of ['Moins d’appels, moins de retours', 'Inscription gratuite, en 1 minute environ']) assert.ok(screens.includes(line), line)
  const keys = [...(page + screens).matchAll(/tx\('([^']+)'/g)].map((m) => m[1])
  const missing = keys.filter((k) => !(k in ar))
  assert.deepEqual(missing, [], 'missing Arabic: ' + missing.join(' | '))
})
