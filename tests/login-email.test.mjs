// Quiz accounts log in with the email typed at sign-up too (26 Dec 2026): the login page falls back to the API.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('a failed number login asks /api/auth/password-login with the number typed and opens the session it returns', () => {
  const page = read('../src/app/(auth)/login/page.tsx')
  // The number as typed (Arabic digits made Latin): a founder test number opens the account that holds it now.
  assert.match(page, /apiPost\('\/api\/auth\/password-login', \{ login: latinDigits\(email\)\.trim\(\), password \}\)/)
  assert.match(page, /supabase\.auth\.setSession\(\{ access_token: data\.access_token, refresh_token: data\.refresh_token \}\)/)
  // One message for every failure: it must not tell whether the number has an account.
  assert.match(page, /if \(error\) toast\.error\(tx\('Numéro ou mot de passe incorrect'\)\)/)
  const ar = JSON.parse(read('../messages/ui/ar.json'))
  assert.ok(ar['Pour vous reconnecter : votre numéro WhatsApp et votre mot de passe.'])
})

// 28 Dec 2026, founder's rule: merchants log in with their WhatsApp number only, never an email; Google stays.
test('the login field asks for the WhatsApp number only and explains when an email is typed', () => {
  const page = read('../src/app/(auth)/login/page.tsx')
  assert.match(page, /<input id="login-phone" type="tel" dir="ltr" inputMode="tel"/)
  assert.doesNotMatch(page, /Email ou téléphone|Avec votre email|inputMode="email"/)
  assert.match(page, /if \(email\.includes\('@'\)\) \{\s+setFieldError\(inApp/)
  assert.match(page, /tx\('Connectez-vous avec votre numéro WhatsApp, pas avec un email\. Compte créé avec Google \? Utilisez « Continuer avec Google »\.'\)/)
  assert.match(page, /Continuer avec Google/)
  // Google is hidden where it can't work (Instagram/Facebook browser); the email message then points to Chrome or Safari.
  assert.match(page, /\{!inApp && <>/)
  assert.match(page, /Ouvrez cette page dans Chrome ou Safari/)
  assert.match(page, /tx\('Connectez-vous à votre dashboard'\)/)
  assert.match(page, /tx\('Mot de passe oublié \?'\)/)
  for (const l of ['ar', 'en', 'es']) {
    const d = JSON.parse(read(`../messages/ui/${l}.json`))
    for (const k of ['Numéro WhatsApp', 'Connectez-vous à votre dashboard', 'Mot de passe oublié ?', 'Créer un compte', 'Numéro ou mot de passe incorrect',
      'Connectez-vous avec votre numéro WhatsApp, pas avec un email. Compte créé avec Google ? Utilisez « Continuer avec Google ».']) assert.ok(d[k], `${l}: ${k}`)
  }
  for (const p of ['../src/app/(auth)/auth/lien/page.tsx', '../src/app/en-attente/page.tsx', '../src/app/(auth)/auth/forgot/page.tsx']) {
    assert.doesNotMatch(read(p), /ou votre email|Email du compte|verifyOtp/)
  }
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

test('« Marchands » gives an activated merchant\'s login link in one tap; forgot password never sends a number account to an email', () => {
  const list = read('../src/app/admin/merchants/page.tsx')
  assert.match(list, /\{m\.activatedAt && \(\s+<div style=\{\{ marginTop: 6, whiteSpace: 'normal', width: 200 \}\} onClick=\{\(e\) => e\.stopPropagation\(\)\}><LoginLinkButton tenantId=\{m\.id\} compact \/><\/div>/)
  const forgot = read('../src/app/(auth)/auth/forgot/page.tsx')
  assert.doesNotMatch(forgot, /type="email"|signInWithOtp|resetPasswordForEmail|verifyOtp/)
  assert.match(forgot, /wa\.me\/\$\{support\}\?text=/)
})

// 28 Dec 2026, founder's ask: « Mot de passe oublié » sends a code on WhatsApp (API password-reset), new password, dashboard.
test('forgot password: number, code on WhatsApp, new password, straight in; when no code can leave, support and never « code envoyé »', () => {
  const f = read('../src/app/(auth)/auth/forgot/page.tsx')
  assert.match(f, /apiPost\('\/api\/auth\/password-reset\/request', \{ phone: latinDigits\(phone\)\.trim\(\) \}\)/)
  assert.match(f, /apiPost\('\/api\/auth\/password-reset\/confirm', \{ phone: latinDigits\(phone\)\.trim\(\), code, password \}\)/)
  assert.match(f, /autoComplete="one-time-code"/)
  assert.match(f, /supabase\.auth\.setSession\(\{ access_token: data\.access_token, refresh_token: data\.refresh_token \}\)/)
  assert.match(f, /window\.location\.href = afterLoginPath\(\)/)
  // Unavailable / send failed: the support button, and the code step is not opened.
  assert.match(f, /setCantSend\(true\)\n\s+setError\(tx\('Le code ne peut pas être envoyé sur WhatsApp pour le moment/)
  assert.match(f, /Si un compte Sellio utilise le \{0\}, un code vient d’être envoyé sur WhatsApp/)
  for (const l of ['ar', 'en', 'es']) {
    const d = JSON.parse(read(`../messages/ui/${l}.json`))
    for (const k of ['Recevoir le code sur WhatsApp', 'Changer le mot de passe et entrer', 'Code incorrect. Il vous reste {0} essais.']) assert.ok(d[k], `${l}: ${k}`)
  }
  assert.match(read('../src/app/admin/stores/page.tsx'), /Code « Mot de passe oublié » : WhatsApp non connecté\./)
})
