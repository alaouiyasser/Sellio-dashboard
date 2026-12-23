// Quiz /demarrer, first screen and the end of sign-up (23 Dec 2026). Run: npm test.
// Since 20 Dec: visitors from the ads left on a bare « combien de commandes ? »; an ad lead whose email was already on an
// older account was sent back to /login twice after passing the quiz.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { localPhone, signupFailurePath } from '../src/lib/quiz-rules.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const ar = JSON.parse(read('../messages/ui/ar.json'))

test('question 1 opens with what Sellio does, that signup is free, and a hint; every line exists in Arabic', () => {
  const page = read('../src/app/demarrer/page.tsx')
  assert.match(page, /\{!noAccount && <Intro \/>\}/)
  assert.match(page, /hint=\{tx\('En moyenne, toutes plateformes confondues\. Il n’y a pas de mauvaise réponse\.'\)\}/)
  const keys = [...page.matchAll(/tx\('([^']+)'/g)].map((m) => m[1])
  const missing = keys.filter((k) => !(k in ar))
  assert.deepEqual(missing, [], 'missing Arabic: ' + missing.join(' | '))
})

test('Google sign-in refused by the API: no quiz → /demarrer, email on an older account → /demarrer?compte=existe, never a /login loop', () => {
  assert.equal(signupFailurePath(403, 'quiz_required'), '/demarrer?compte=aucun')
  assert.equal(signupFailurePath(409, 'email_already_registered'), '/demarrer?compte=existe')
  assert.equal(signupFailurePath(500, 'boom'), '/login?e=signup')
  const cb = read('../src/app/(auth)/auth/callback/page.tsx')
  assert.match(cb, /window\.location\.href = signupFailurePath\(res\.status, data\?\.error\)/)
  assert.doesNotMatch(cb, /\/login\?e=email/)
})

test('passed quiz + email already used: the page keeps the answers and says Sellio contacts him on his WhatsApp', () => {
  const page = read('../src/app/demarrer/page.tsx')
  assert.match(page, /const existingAccount = compte === 'existe'/)
  assert.match(page, /<Passed existingAccount=\{existingAccount\} phone=\{state\.phone \?\? null\} \/>/)
  assert.equal((page.match(/setExisting\(true\)/g) ?? []).length, 2)   // email code + email signup
  assert.match(read('../src/lib/quiz-api.ts'), /phone: d\.answers\?\.phone \?\? null/)
  assert.equal(localPhone('+212777136665'), '07 77 13 66 65')
  assert.equal(localPhone('+212612345678'), '06 12 34 56 78')
  assert.equal(localPhone(null), null)
  assert.equal(localPhone('+33612345678'), null)
})
