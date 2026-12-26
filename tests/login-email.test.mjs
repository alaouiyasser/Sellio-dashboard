// Quiz accounts log in with the email typed at sign-up too (26 Dec 2026): the login page falls back to the API.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('a failed email login asks /api/auth/password-login and opens the session it returns', () => {
  const page = read('../src/app/(auth)/login/page.tsx')
  assert.match(page, /if \(error && !login\.endsWith\('@phone\.sellioagency\.com'\)\)/)
  assert.match(page, /apiPost\('\/api\/auth\/password-login', \{ login, password \}\)/)
  assert.match(page, /supabase\.auth\.setSession\(\{ access_token: data\.access_token, refresh_token: data\.refresh_token \}\)/)
  // One message for every failure: it must not tell whether the email has an account.
  assert.match(page, /if \(error\) toast\.error\(tx\("Identifiant ou mot de passe incorrect"\)\)/)
  const ar = JSON.parse(read('../messages/ui/ar.json'))
  assert.ok(ar['Pour vous reconnecter : votre numéro WhatsApp ou votre email, et votre mot de passe.'])
})
