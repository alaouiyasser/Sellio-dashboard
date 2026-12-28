// Account page of the sign-up (step 6), 27 Dec 2026: numbers as typed, nothing lost on return, where people stop, no Google in in-app browsers.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { isMoroccanMobile, latinDigits } from '../src/lib/quiz-rules.ts'
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('WhatsApp number: Arabic-Indic and Persian digits and the marks of a copied number pass, like the API', () => {
  for (const p of ['٠٦١٢٣٤٥٦٧٨', '۰۷۱۲۳۴۵۶۷۸', '\u202A+212 6 12 34 56 78\u202C', '\u200E06-12-34-56-78']) assert.ok(isMoroccanMobile(p), p)
  assert.equal(isMoroccanMobile('٠٥١٢٣٤٥٦٧٨'), false)
  assert.equal(latinDigits('٠٦'), '06')
})

test('typed answers kept on the phone (never the password), removed once the account exists', () => {
  const page = read('../src/app/demarrer/page.tsx')
  assert.match(page, /const DRAFT_FIELDS = \['shopName', 'fullName', 'shopLink', 'phone'\] as const/)
  assert.doesNotMatch(page.slice(page.indexOf('const DRAFT_FIELDS'), page.indexOf('const clearDraft')), /password/)
  assert.match(page, /useEffect\(\(\) => \{ saveDraft\(v\) \}, \[v\]\)/)
  assert.match(page, /clearDraft\(\)\n\s+if \(error\)/)
  assert.match(read('../src/app/en-attente/page.tsx'), /localStorage\.removeItem\(SIGNUP_DRAFT_KEY\)/)
})

test('where people stop: page seen, field focused, error codes, button, Google, page left; never a value', () => {
  const ev = read('../src/lib/signup-form-events.ts')
  assert.match(ev, /body: JSON\.stringify\(\{ events \}\)/)
  assert.match(ev, /keepalive: true/)
  assert.doesNotMatch(ev, /value/)
  const page = read('../src/app/demarrer/page.tsx')
  assert.match(page, /onFocusCapture=\{\(\) => trackForm\('focus', id\.slice\(3\) as FormField\)\}/)
  assert.match(page, /useEffect\(\(\) => \{ trackForm\('seen'\); return watchLeave\(\) \}, \[\]\)/)
  assert.match(page, /for \(const k of ORDER\) if \(e\[k\]\) trackForm\('error', k as FormField, codes\[k\] \?\? codeOf\(k\)\)/)
  assert.match(page, /\{ phone: 'taken' \}/)
  assert.match(page, /trackForm\('submit'\)/)
})

test('no Google button inside Instagram, Facebook or TikTok (Google refuses to sign in there)', async () => {
  const { isInAppBrowser } = await import('../src/lib/signup-form-events.ts').catch(() => ({}))
  const ev = read('../src/lib/signup-form-events.ts')
  assert.match(ev, /Instagram\|FBAN\|FBAV\|FB_IAB\|FBIOS\|Messenger\|musical_ly\|BytedanceWebview\|; wv\\\)/)
  if (isInAppBrowser) {
    assert.ok(isInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 27_3 like Mac OS X) Mobile/24C69 Instagram 460.0.0.34.63'))
    assert.ok(isInAppBrowser('Mozilla/5.0 (iPhone) Safari/604.1 [FBAN/FBIOS;FBAV/591.0.0.56.71]'))
    assert.ok(isInAppBrowser('Mozilla/5.0 (Linux; Android 10; K; wv) AppleWebKit/537.36 Chrome/159.0.0.0 Mobile Safari/537.36'))
    assert.equal(isInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) Version/27.2 Mobile/15E148 Safari/604.1'), false)
    assert.equal(isInAppBrowser('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/159.0.0.0 Mobile Safari/537.36'), false)
  }
  assert.match(read('../src/app/demarrer/page.tsx'), /\{!inApp && <>/)
})

test('after login nothing is asked: an activated merchant goes straight into the dashboard, email or not (28 Dec 2026)', async () => {
  const { needsProfile, nextAfterGate } = await import('../src/lib/call-first.ts')
  const g = { needsPhone: false, needsEmail: true, needsCarrier: false }
  assert.equal(needsProfile({ ...g, needsActivation: true }), false)
  assert.equal(nextAfterGate({ ...g, needsActivation: true }), null)          // stays on /en-attente
  assert.equal(needsProfile({ ...g, needsActivation: false }), false)
  assert.equal(nextAfterGate({ ...g, needsActivation: false }), '/dashboard')
  // Even an older API that still says needsPhone: an activated account is never sent to the profile step.
  assert.equal(nextAfterGate({ ...g, needsPhone: true, needsActivation: false }), '/dashboard')
  assert.equal(needsProfile({ ...g, needsEmail: false, needsPhone: true, needsActivation: true }), true)
  assert.match(read('../src/app/completer-profil/page.tsx'), /const askEmail = false as boolean/)
  for (const p of ['../src/components/layout/AppShell.tsx', '../src/app/configuration/livraison/page.tsx']) {
    const f = read(p)
    assert.match(f, /if \(needsProfile\(g\)\) \{ window\.location\.replace\('\/completer-profil'\); return \}/, p)
    assert.doesNotMatch(f, /g\.needsEmail\) \{ window\.location\.replace/, p)
  }
  assert.match(read('../src/app/en-attente/page.tsx'), /tx\('Pour vous reconnecter : votre numéro WhatsApp et votre mot de passe\.'\)/)
})
