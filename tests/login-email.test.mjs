// Quiz accounts log in with the email typed at sign-up too (26 Dec 2026): the login page falls back to the API.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('a failed email login asks /api/auth/password-login and opens the session it returns', () => {
  const page = read('../src/app/(auth)/login/page.tsx')
  // A number too (as typed): a founder test number opens the account that holds it now.
  assert.match(page, /const typed = login\.endsWith\('@phone\.sellioagency\.com'\) \? email\.trim\(\) : login/)
  assert.match(page, /apiPost\('\/api\/auth\/password-login', \{ login: typed, password \}\)/)
  assert.match(page, /supabase\.auth\.setSession\(\{ access_token: data\.access_token, refresh_token: data\.refresh_token \}\)/)
  // One message for every failure: it must not tell whether the email has an account.
  assert.match(page, /if \(error\) toast\.error\(tx\("Identifiant ou mot de passe incorrect"\)\)/)
  const ar = JSON.parse(read('../messages/ui/ar.json'))
  assert.ok(ar['Pour vous reconnecter : votre numéro WhatsApp ou votre email, et votre mot de passe.'])
})

test('the founder console never stays on a page whose buttons all fail: a refused call checks the account again', () => {
  const api = read('../src/lib/admin-api.ts')
  assert.match(api, /res\.status === 401 \|\| res\.status === 403\) && typeof window !== 'undefined'\) window\.dispatchEvent\(new Event\(ADMIN_ACCESS_LOST_EVENT\)\)/)
  const layout = read('../src/app/admin/layout.tsx')
  assert.match(layout, /window\.addEventListener\(ADMIN_ACCESS_LOST_EVENT, check\)/)
  assert.match(layout, /Compte ouvert sur cet appareil/)
  assert.match(layout, /Se connecter avec le compte fondateur/)
})

test('« Activer » on an account with no plan asks which plan under the card; the popup opens the account on the plan picker', () => {
  const page = read('../src/app/admin/stores/page.tsx')
  assert.match(page, /if \(modular === true && !it\.planChoice\) \{ setChoosing\(\{ key: it\.key, plan: null \}\); return \}/)
  assert.match(page, /adminApi\.approveActivation\(it\.requestId!, plan\)/)
  assert.match(page, /\{ id: 'later', label: 'Il choisira lui-même'/)
  const card = read('../src/components/admin/SignupCard.tsx')
  assert.match(card, /adminApi\.approveActivation\(it\.requestId, noPlan \? 'later' : undefined\)/)
})
