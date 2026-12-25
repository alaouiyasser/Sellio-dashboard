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
  // Dec 25 evening: shown at once, while the session loads (pre-rendered), and gone when a returning visitor's answers arrive.
  assert.match(page, /const showWelcome = !welcomed && !noAccount && \(!state \|\| \(!!quiz && step === 1 && !quiz\.answers\.orders_bucket\)\)/)
  assert.match(page, /const screen = showWelcome \? 'welcome' : !state \? 'loading'/)
  assert.match(page, /showWelcome \? \(\s*<Welcome onStart=\{start\} \/>/)
  // The button stays on screen on a phone (sticky), where the Instagram browser left it below the fold.
  assert.match(screens, /su-item sticky bottom-0[^"]*sm:static/)
  // A tap before the script is ready counts: « Commencer » is a #commencer link that /demarrer reads.
  assert.match(screens, /<a href=\{`#\$\{WELCOME_START_HASH\}`\} onClick=\{\(e\) => \{ e\.preventDefault\(\); onStart\(\) \}\}/)
  assert.match(page, /window\.location\.hash === `#\$\{WELCOME_START_HASH\}`/)
  assert.match(page, /hint=\{tx\('En moyenne, toutes plateformes confondues\. Il n’y a pas de mauvaise réponse\.'\)\}/)
  for (const line of ['Moins d’appels, moins de retours', 'Inscription gratuite, en 1 minute environ']) assert.ok(screens.includes(line), line)
  const keys = [...(page + screens).matchAll(/tx\('([^']+)'/g)].map((m) => m[1])
  const missing = keys.filter((k) => !(k in ar))
  assert.deepEqual(missing, [], 'missing Arabic: ' + missing.join(' | '))
})
