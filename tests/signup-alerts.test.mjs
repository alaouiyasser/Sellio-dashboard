// New-signup flow (23 Dec 2026): the account is created on the quiz's last page, waits behind a server gate, and
// the founder gets a popup with « Activer ». Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as S from '../src/lib/signup-alerts.ts'
import * as C from '../src/lib/call-first.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const item = (key, o = {}) => ({
  key, kind: 'activation', requestId: `r-${key}`, signupAt: null, waitingSince: '2026-12-20T10:00:00Z',
  summary: { facts: [{ label: 'Volume', value: '16 à 30 commandes / jour' }, { label: 'Email', value: 'sara@example.com' }, { label: 'Problèmes', value: 'x' }, { label: 'Nom', value: 'Sara' }] }, ...o,
})

test('pending signups: activation requests only, newest signup first; unseen ones; seen list kept to pending keys', () => {
  const items = [
    item('a', { signupAt: '2026-12-21T10:00:00Z' }), item('q', { kind: 'quiz', requestId: null }),
    item('b', { signupAt: '2026-12-23T09:00:00Z' }), item('c', { requestId: null }),
  ]
  assert.deepEqual(S.pendingSignups(items).map((i) => i.key), ['b', 'a'])
  assert.deepEqual(S.unseenSignups(items, new Set(['a'])).map((i) => i.key), ['b'])
  assert.deepEqual(S.nextSeen(new Set(['a', 'old']), ['a', 'b'], ['b']), ['a', 'b'])
})

test('popup facts: who, email, volume… in a fixed order, never the call talking points', () => {
  assert.deepEqual(S.signupFacts(item('a')).map((f) => f.label), ['Nom', 'Email', 'Volume'])
})

test('server gate: a Démarrage account not activated reaches only the waiting screen and the open pages', () => {
  assert.equal(C.waitsForActivation({ plan: 'demarrage', activated_at: null }), true)
  assert.equal(C.waitsForActivation({ plan: 'demarrage', activated_at: '2026-12-23' }), false)
  assert.equal(C.waitsForActivation({ plan: 'croissance', activated_at: null }), false)
  assert.equal(C.waitsForActivation(null), false)
  for (const p of ['/en-attente', '/completer-profil', '/demarrer', '/login', '/auth/callback', '/admin', '/admin/stores']) assert.equal(C.openWhileWaiting(p), true, p)
  for (const p of ['/', '/dashboard', '/orders', '/livraison', '/configuration/livraison', '/integrations', '/administration', '/en-attente-x']) assert.equal(C.openWhileWaiting(p), false, p)
  const proxy = read('../src/proxy.ts')
  assert.match(proxy, /if \(user && !isMember && !openWhileWaiting\(path\) && request\.cookies\.get\(OPEN_COOKIE\)\?\.value !== user\.id\)/)
  assert.match(proxy, /from\('tenants'\)\.select\('plan, activated_at'\)\.eq\('id', user\.id\)\.maybeSingle\(\)/)
  assert.match(proxy, /if \(!error && waitsForActivation\(t\)\) \{\s*const res = NextResponse\.redirect\(new URL\('\/en-attente', request\.url\)\)/)
})

test('step 6: shop details + WhatsApp + password on one page (5 fields, no city, no email: 27 Dec 2026), no email code; then the waiting screen with the 24 h message', () => {
  const page = read('../src/app/demarrer/page.tsx')
  assert.match(page, /quizApi\.quizSignup\(\{ phone: v\.phone\.trim\(\), password: v\.password \}\)/)
  assert.doesNotMatch(page, /id="su-email"|id="su-city"/)
  assert.match(page, /signInWithPassword\(\{ email: r\.loginEmail, password: v\.password \}\)/)
  assert.match(page, /window\.location\.href = '\/en-attente'/)
  assert.doesNotMatch(page, /sendEmailCode|emailSignup|Recevoir le code/)
  // Founder's rule (25 Dec 2026): one page, the number typed once; the shop details are saved before the account (lead kept).
  assert.match(page, /<AccountStep key="account" passed=\{state\.kind === 'passed'\}/)
  assert.match(page, /if \(!\(await saveShop\(\)\)\) return\n      if \(Object\.keys\(accErr\)\.length\) \{ show\(accErr\); return \}/)
  assert.doesNotMatch(page, /function Passed\(|function Identity\(/)
  assert.equal((page.match(/<input id="su-phone"/g) ?? []).length, 1)
  // an expired or refused quiz is said in words, never a silent reload (25 Dec 2026)
  assert.doesNotMatch(page, /err\.message === 'quiz_required' \|\| err\.message === 'locked'\) window\.location\.reload\(\)/)
  assert.match(page, /err\.message === 'quiz_required'\) \{ trackForm\('error', null, 'expired'\); toast\.error\(/)
  assert.match(page, /tx\('Modifier mes réponses au questionnaire'\)/)
  assert.match(read('../src/lib/quiz-api.ts'), /post\('\/api\/auth\/quiz-signup', b\)/)
  const wait = read('../src/app/en-attente/page.tsx')
  assert.match(wait, /tx\('L’équipe Sellio vous contacte dans les 24 heures pour activer votre compte\.'\)/)
  for (const l of ['ar', 'en', 'es']) {
    const d = JSON.parse(read(`../messages/ui/${l}.json`))
    for (const k of ['L’équipe Sellio vous contacte dans les 24 heures pour activer votre compte.', 'Votre compte est créé !', 'Il ne reste plus qu’à créer votre compte gratuit.',
      'Ce numéro a déjà un compte Sellio : connectez-vous avec votre numéro et votre mot de passe.']) assert.ok(d[k], `${l}: ${k}`)
  }
})

test('founder console: the bell polls new signups, opens a popup with « Activer », the call list follows', () => {
  const bell = read('../src/components/admin/AdminBell.tsx')
  assert.match(bell, /toast\.custom\(/)
  assert.match(bell, /setInterval\(loadSignups, 30_000\)/)
  assert.match(bell, /if \(prev === null\) \{ saveSeenSignups/)   // first visit: no popup storm for old accounts
  const card = read('../src/components/admin/SignupCard.tsx')
  assert.match(card, /await adminApi\.approveActivation\(it\.requestId, noPlan \? 'later' : undefined\)/)
  assert.match(card, /if \(!confirm\(/)
  assert.match(read('../src/app/admin/stores/page.tsx'), /window\.addEventListener\(CALLS_CHANGED_EVENT, load\)/)
})

test('the Instagram field never blocks: no client error, an @ shown in front, the username kept', () => {
  const page = readFileSync(new URL('../src/app/demarrer/page.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(page, /e\.shopLink = /)
  assert.match(page, /label=\{tx\('Instagram de votre boutique'\)\}/)
  assert.match(page, /placeholder="maboutique"/)
  assert.match(page, /autoCapitalize="none"/)
})
