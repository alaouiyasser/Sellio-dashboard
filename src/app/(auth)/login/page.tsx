'use client'

import { afterLoginPath } from '@/lib/after-login'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Loader2, X, RotateCw, ChevronRight } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { apiPost, inputCls, primaryBtn } from '@/lib/auth-client'
import { AuthShell } from '@/components/auth/AuthShell'
import { PasswordField } from '@/components/auth/PasswordField'

import { tx } from '@/lib/i18n'
import { latinDigits } from '@/lib/quiz-rules'
import { isInAppBrowser } from '@/lib/signup-form-events'
import { displayIdentifier, type SavedAccount } from '@/lib/accounts'
import { forgetAccount, loadAccounts, openSavedAccount } from '@/lib/account-switch'
import { Avatar } from '@/components/layout/AccountMenu'
import { INACTIVITY_DAYS, readLastLogin, staleSaved, writeLastLogin, type LastLogin } from '@/lib/session-policy'
function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
    </svg>
  )
}

function LastUsedPill() {
  return <span className="shrink-0 rounded-full bg-brand/10 px-2 py-0.5 text-[10.5px] font-semibold text-brand">{tx('Dernière utilisation')}</span>
}

export default function LoginPage() {
  const supabase = createClient()
  const [restoring, setRestoring] = useState(true)
  // The WhatsApp number is the only login typed here (founder's rule, 28 Dec 2026): Google stays for accounts opened with it.
  const [email, setEmail] = useState(() => {
    const prefill = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('email') : null
    const shown = prefill ? displayIdentifier(prefill) : ''
    return shown.includes('@') ? '' : shown
  })
  const [fieldError, setFieldError] = useState<string | null>(null)
  // Google refuses to sign in inside Instagram's and Facebook's browser: the button is not offered there (as on /demarrer).
  const [inApp] = useState(() => typeof navigator !== 'undefined' && isInAppBrowser(navigator.userAgent))
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  // « Ajouter un compte » (?ajout=1): the account he was on is kept aside; no automatic login here.
  // Read once in the browser (the first render shows the spinner while the session is restored, so the server
  // and the browser render the same thing).
  const [adding] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('ajout') === '1')
  const [saved, setSaved] = useState<SavedAccount[]>(() => (typeof window !== 'undefined' ? loadAccounts() : []))
  const [opening, setOpening] = useState<string | null>(null)
  const [hint, setHint] = useState<SavedAccount | null>(null)
  /** « Dernière utilisation » on this device: the account and the way in used last (never a password). */
  const [last] = useState<LastLogin | null>(() => (typeof window !== 'undefined' ? readLastLogin() : null))
  const lastAccountId = last?.userId ?? saved[0]?.id ?? null
  /** A saved session left unused INACTIVITY_DAYS days opens with its login again, not in one tap. */
  const isExpired = (a: SavedAccount) => a.expired || !a.session || staleSaved(a.lastUsedAt)

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        window.location.href = '/auth/reset'
      }
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    const e = new URLSearchParams(window.location.search).get('e')
    if (new URLSearchParams(window.location.search).get('inactif') === '1') toast(tx('Pas de visite depuis {0} jours : reconnectez-vous.', [String(INACTIVITY_DAYS)]))
    if (e === 'email') toast.error(tx('Cet email a déjà un compte Sellio : connectez-vous avec votre numéro WhatsApp et votre mot de passe, ou écrivez au support Sellio sur WhatsApp.'), { duration: 12000 })
    else if (e === 'phone') toast.error(tx('Votre compte Sellio a été créé avec votre numéro de téléphone : entrez votre numéro et votre mot de passe ci-dessous.'), { duration: 12000 })
    else if (e === 'signup') toast.error(tx('Création échouée, réessayez'))
  }, [])

  useEffect(() => {
    let cancel = false
    ;(async () => {
      if (window.location.hash.includes('type=recovery')) { return }
      if (new URLSearchParams(window.location.search).get('ajout') === '1') { setRestoring(false); return }
      try {
        const { res, data } = await apiPost('/api/auth/session/restore', {})
        if (!cancel && res.ok && data?.status === 'authenticated') {
          await supabase.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token })
          window.location.href = afterLoginPath()
          return
        }
      } catch {}
      if (!cancel) setRestoring(false)
    })()
    return () => { cancel = true }
  }, [])

  async function googleLogin() {
    // Several accounts on this device: Google shows its account chooser instead of reusing the last Google account.
    const many = adding || saved.length > 0
    const loginHint = hint?.kind === 'google' ? hint.email : null
    writeLastLogin('google')   // the account id is added once it opens (AppShell)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin + '/auth/callback',
        ...(many || loginHint ? { queryParams: { prompt: 'select_account', ...(loginHint ? { login_hint: loginHint } : {}) } } : {}),
      },
    })
    if (error) toast.error(error.message)
  }

  /** A saved account: opens in one tap; when its session expired, its login is filled in below. */
  async function pickSaved(a: SavedAccount) {
    if (opening) return
    if (!isExpired(a)) {
      setOpening(a.id)
      const r = await openSavedAccount(a.id)
      if (r === 'ok') { window.location.assign(afterLoginPath()); return }
      setOpening(null)
      setSaved(loadAccounts())
    }
    setHint(a)
    if (a.kind === 'google') toast(tx('Session expirée : continuez avec Google ({0}).', [a.email]))
    else if (a.kind === 'phone') { setEmail(displayIdentifier(a.email)); setPassword(''); toast(tx('Session expirée : entrez votre mot de passe.')) }
    // An older account opened with an email: the email is no longer typed here, Google opens it.
    else toast(tx('Session expirée : continuez avec Google ({0}).', [a.email]))
  }

  async function forgetSaved(a: SavedAccount) {
    setSaved(await forgetAccount(a.id))
    if (hint?.id === a.id) setHint(null)
  }

  async function emailLogin() {
    if (email.includes('@')) {
      setFieldError(inApp
        ? tx('Connectez-vous avec votre numéro WhatsApp, pas avec un email. Compte créé avec Google ? Ouvrez cette page dans Chrome ou Safari.')
        : tx('Connectez-vous avec votre numéro WhatsApp, pas avec un email. Compte créé avec Google ? Utilisez « Continuer avec Google ».'))
      return
    }
    const login = loginIdentifier(email)
    if (!login) { setFieldError(tx('Numéro WhatsApp invalide : 06 ou 07 suivi de 8 chiffres')); return }
    if (!password) { toast.error(tx('Entrez votre mot de passe')); return }
    setLoading(true)
    let { error } = await supabase.auth.signInWithPassword({ email: login, password })
    // Accounts opened on /demarrer log in with an address built from their WhatsApp number; the email typed at
    // signup is their contact email. The API finds that account and signs in on the server (26 Dec 2026).
    // A number also goes there: the founder's test numbers move to their newest account, whose address is tagged.
    if (error) {
      const { res, data } = await apiPost('/api/auth/password-login', { login: latinDigits(email).trim(), password }).catch(() => ({ res: null, data: null }))
      if (res?.ok && data?.access_token && data?.refresh_token) {
        ({ error } = await supabase.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token }))
      }
    }
    if (error) toast.error(tx('Numéro ou mot de passe incorrect'))
    else {
      const { data: me } = await supabase.auth.getUser()
      writeLastLogin('phone', me.user?.id ?? null)
      window.location.href = afterLoginPath()
    }
    setLoading(false)
  }

  if (restoring) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-brand" />
      </div>
    )
  }

  return (
    <AuthShell
      subtitle={adding ? tx('Ajouter un compte Sellio') : saved.length ? tx('Choisissez un compte') : tx('Connectez-vous à votre dashboard')}
      footer={
        <>{tx("Pas encore de compte ?")}{' '}
          <button type="button" onClick={() => { window.location.href = '/demarrer' }}
            className="font-medium text-brand hover:underline">{tx('Créer un compte')}</button>
        </>
      }
    >
      {saved.length > 0 && (
        <div className="mb-5">
          <ul className="flex flex-col overflow-hidden rounded-xl border border-border">
            {saved.map((a) => {
              const expired = isExpired(a)
              const lastHere = a.id === lastAccountId
              return (
                <li key={a.id} className="flex items-center border-b border-border last:border-b-0">
                  <button type="button" onClick={() => pickSaved(a)} disabled={!!opening}
                    className={`flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-start transition hover:bg-muted/50 ${hint?.id === a.id ? 'bg-muted/50' : ''}`}>
                    <Avatar label={a.label} url={a.avatarUrl} size={34} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-foreground">{a.label}</span>
                        {lastHere && <LastUsedPill />}
                      </span>
                      <span dir="ltr" className="block truncate text-xs text-muted-foreground rtl:text-right">
                        {expired ? tx('Session expirée · reconnectez-vous') : displayIdentifier(a.email)}
                      </span>
                    </span>
                    {opening === a.id ? <Loader2 className="h-4 w-4 animate-spin text-brand" />
                      : expired ? <RotateCw className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                      : <ChevronRight className="h-4 w-4 text-muted-foreground rtl:rotate-180" aria-hidden />}
                  </button>
                  <button type="button" onClick={() => forgetSaved(a)} disabled={!!opening}
                    aria-label={tx('Retirer {0} de cet appareil', [a.label])} title={tx('Retirer de cet appareil')}
                    className="me-1 grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition hover:bg-muted/60 hover:text-foreground">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              )
            })}
          </ul>
          <div className="mt-4 flex items-center gap-3 text-xs text-muted-foreground">
            <div className="h-px flex-1 bg-border" /> {tx('ou un autre compte')} <div className="h-px flex-1 bg-border" />
          </div>
        </div>
      )}
      {!inApp && <>
        <button onClick={googleLogin}
          className="mb-4 flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-background py-2.5 text-sm font-medium text-foreground transition hover:bg-muted/50">
          <GoogleIcon /> {tx("Continuer avec Google")}
          {last?.method === 'google' && <LastUsedPill />}
        </button>

        <div className="mb-4 flex items-center gap-3 text-xs text-muted-foreground">
          <div className="h-px flex-1 bg-border" /> {tx("ou")} <div className="h-px flex-1 bg-border" />
        </div>
      </>}

      <div className="flex flex-col gap-2">
        {last?.method === 'phone' && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            {tx('Avec votre numéro')} <LastUsedPill />
          </div>
        )}
        <label htmlFor="login-phone" className="text-sm font-medium text-foreground">{tx('Numéro WhatsApp')}</label>
        <input id="login-phone" type="tel" dir="ltr" inputMode="tel" autoComplete="username" placeholder={tx('06 ou 07…')} value={email}
          onChange={(e) => { setEmail(e.target.value); setFieldError(null) }}
          className={`${inputCls} rtl:text-right ${fieldError ? 'border-destructive ring-2 ring-destructive/15' : ''}`} aria-invalid={!!fieldError} />
        {fieldError && <p className="su-pop text-xs font-medium text-destructive" role="alert">{fieldError}</p>}
        <PasswordField value={password} onChange={setPassword} placeholder={tx("Mot de passe")} onEnter={emailLogin} />
        <div className="flex justify-end">
          <button type="button" onClick={() => { window.location.href = '/auth/forgot' }}
            className="text-xs text-muted-foreground transition hover:text-brand">{tx('Mot de passe oublié ?')}</button>
        </div>
        <button onClick={emailLogin} disabled={loading} className={`${primaryBtn} mt-1`}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : tx("Se connecter")}
        </button>
      </div>
    </AuthShell>
  )
}

/**
 * Login is a Moroccan WhatsApp number only (28 Dec 2026). Phone accounts sign in with their internal login address
 * p<digits>@phone.sellioagency.com (same rule as the API's phoneLoginEmail). Arabic digits and copied numbers pass.
 */
function loginIdentifier(input: string): string | null {
  const v = latinDigits(input).trim()
  if (v.includes('@')) return null
  let s = v.replace(/[\s().\-]/g, '')
  if (s.startsWith('00')) s = s.slice(2)
  const digits = s.replace(/\D/g, '')
  const nsn = digits.startsWith('212') ? digits.slice(3) : digits.startsWith('0') ? digits.slice(1) : digits
  return /^[5-7]\d{8}$/.test(nsn) ? `p212${nsn}@phone.sellioagency.com` : null
}
