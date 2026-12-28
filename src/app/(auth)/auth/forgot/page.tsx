'use client'
// « Mot de passe oublié » (28 Dec 2026, founder's ask): a 6-digit code on WhatsApp to the account's number, then a new
// password on the same screen, then straight into the dashboard (API: modules/auth/password-reset.ts). No email: accounts
// log in with their WhatsApp number. Same answer whether or not the number has an account. When the code can't leave
// (WhatsApp channel down), the page says so and shows the support button, never « code envoyé ».
import { useEffect, useState } from 'react'
import { Loader2, ArrowLeft, MessageCircle } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { apiPost, inputCls, primaryBtn } from '@/lib/auth-client'
import { AuthShell } from '@/components/auth/AuthShell'
import { PasswordField } from '@/components/auth/PasswordField'
import { supportWhatsapp } from '@/lib/support-whatsapp'
import { afterLoginPath } from '@/lib/after-login'
import { writeLastLogin } from '@/lib/session-policy'
import { isMoroccanMobile, latinDigits } from '@/lib/quiz-rules'
import { tx } from '@/lib/i18n'

type Step = 'phone' | 'code'

export default function ForgotPage() {
  const [step, setStep] = useState<Step>('phone')
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** The code could not leave: the support button is shown big. */
  const [cantSend, setCantSend] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [support, setSupport] = useState<string | null>(null)
  useEffect(() => { supportWhatsapp().then(setSupport).catch(() => {}) }, [])
  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  const supportHref = support ? `https://wa.me/${support}?text=${encodeURIComponent(tx('Bonjour Sellio, j’ai oublié mon mot de passe.'))}` : null

  async function sendCode() {
    if (loading) return
    setError(null); setCantSend(false)
    if (!isMoroccanMobile(latinDigits(phone))) { setError(tx('Numéro WhatsApp invalide : 06 ou 07 suivi de 8 chiffres')); return }
    setLoading(true)
    try {
      const { res, data } = await apiPost('/api/auth/password-reset/request', { phone: latinDigits(phone).trim() })
      if (res.ok && data?.ok) { setStep('code'); setCode(''); setCooldown(Number(data.cooldownSeconds) || 60); return }
      if (res.status === 429) {
        const s = Number(data?.retryAfterSeconds) || 60
        if (data?.error === 'cooldown') { setStep('code'); setCooldown(s); return }   // a code was just sent
        setError(tx('Trop de demandes pour ce numéro. Réessayez dans {0} minutes.', [String(Math.max(1, Math.ceil(s / 60)))]))
        return
      }
      if (res.status === 400) { setError(tx('Numéro WhatsApp invalide : 06 ou 07 suivi de 8 chiffres')); return }
      setCantSend(true)
      setError(tx('Le code ne peut pas être envoyé sur WhatsApp pour le moment. Écrivez au support Sellio : l’équipe vous aide à retrouver l’accès.'))
    } catch {
      setCantSend(true)
      setError(tx('Le code ne peut pas être envoyé sur WhatsApp pour le moment. Écrivez au support Sellio : l’équipe vous aide à retrouver l’accès.'))
    } finally { setLoading(false) }
  }

  async function resetPassword() {
    if (loading) return
    setError(null)
    if (!/^\d{6}$/.test(code)) { setError(tx('Entrez le code à 6 chiffres reçu sur WhatsApp')); return }
    if (password.length < 8) { setError(tx('Le mot de passe doit contenir au moins 8 caractères')); return }
    if (password !== password2) { setError(tx('Les deux mots de passe ne sont pas identiques')); return }
    setLoading(true)
    try {
      const { res, data } = await apiPost('/api/auth/password-reset/confirm', { phone: latinDigits(phone).trim(), code, password })
      if (res.ok && data?.access_token) {
        const supabase = createClient()
        const { error: e } = await supabase.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token })
        if (e) { setError(tx('Mot de passe changé. Connectez-vous avec votre numéro et votre nouveau mot de passe.')); setLoading(false); return }
        const { data: me } = await supabase.auth.getUser()
        writeLastLogin('phone', me.user?.id ?? null)
        window.location.href = afterLoginPath()
        return
      }
      if (data?.error === 'invalid') {
        const n = Number(data.remainingAttempts) || 0
        setError(n === 1 ? tx('Code incorrect. Il vous reste 1 essai.') : tx('Code incorrect. Il vous reste {0} essais.', [String(n)]))
      } else if (data?.error === 'weak_password') setError(tx('Le mot de passe doit contenir au moins 8 caractères'))
      else if (data?.error === 'invalid_input') setError(tx('Entrez le code à 6 chiffres reçu sur WhatsApp'))
      else if (res.status === 410) { setError(tx('Ce code n’est plus valable. Demandez un nouveau code.')); setCode('') }
      else setError(tx('Impossible pour le moment, réessayez dans un instant.'))
    } catch { setError(tx('Impossible pour le moment, réessayez dans un instant.')) }
    setLoading(false)
  }

  const supportLink = supportHref && (
    <a href={supportHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-brand hover:underline">
      <MessageCircle className="h-3.5 w-3.5" /> {tx('Écrire au support sur WhatsApp')}
    </a>
  )

  return (
    <AuthShell
      subtitle={tx('Mot de passe oublié ?')}
      footer={<button type="button" onClick={() => { window.location.href = '/login' }} className="inline-flex items-center gap-1 font-medium text-brand hover:underline"><ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" /> {tx('Retour à la connexion')}</button>}
    >
      {step === 'phone' ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-foreground">{tx('Entrez le numéro WhatsApp de votre compte : vous recevez un code sur WhatsApp pour choisir un nouveau mot de passe.')}</p>
          <label htmlFor="reset-phone" className="text-sm font-medium text-foreground">{tx('Numéro WhatsApp')}</label>
          <input id="reset-phone" type="tel" dir="ltr" inputMode="tel" autoComplete="tel" placeholder={tx('06 ou 07…')} value={phone}
            onChange={(e) => { setPhone(e.target.value); setError(null); setCantSend(false) }} onKeyDown={(e) => e.key === 'Enter' && sendCode()}
            className={`${inputCls} rtl:text-right ${error && !cantSend ? 'border-destructive ring-2 ring-destructive/15' : ''}`} aria-invalid={!!error && !cantSend} />
          {error && <p className="text-xs font-medium text-destructive" role="alert">{error}</p>}
          {cantSend && supportHref ? (
            <a href={supportHref} target="_blank" rel="noopener noreferrer" className={`${primaryBtn} py-3`}>
              <MessageCircle className="h-4 w-4" /> {tx('Écrire au support sur WhatsApp')}
            </a>
          ) : (
            <button onClick={sendCode} disabled={loading} className={primaryBtn}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : tx('Recevoir le code sur WhatsApp')}
            </button>
          )}
          <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            {tx('Compte créé avec Google ? Pas de mot de passe : connectez-vous avec Google.')}
          </p>
          {!cantSend && supportLink && <p className="text-center text-xs text-muted-foreground">{tx('Pas de code ?')} {supportLink}</p>}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <button onClick={() => { setStep('phone'); setCode(''); setError(null) }} className="flex items-center gap-1 self-start text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" /> {tx('Changer de numéro')}
          </button>
          <p className="text-sm text-foreground">{tx('Si un compte Sellio utilise le {0}, un code vient d’être envoyé sur WhatsApp. Il est valable 10 minutes.', [latinDigits(phone).trim()])}</p>
          <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder={tx('Code à 6 chiffres')} value={code} aria-label={tx('Code à 6 chiffres')}
            onChange={(e) => { setCode(latinDigits(e.target.value).replace(/\D/g, '').slice(0, 6)); setError(null) }}
            className={`${inputCls} text-center text-lg tracking-[0.3em]`} />
          <PasswordField value={password} onChange={setPassword} placeholder={tx('Nouveau mot de passe')} autoComplete="new-password" />
          <p className="-mt-1 text-xs text-muted-foreground">{tx('8 caractères minimum')}</p>
          <PasswordField value={password2} onChange={setPassword2} placeholder={tx('Confirmer le mot de passe')} onEnter={resetPassword} autoComplete="new-password" />
          {error && <p className="text-xs font-medium text-destructive" role="alert">{error}</p>}
          <button onClick={resetPassword} disabled={loading} className={primaryBtn}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : tx('Changer le mot de passe et entrer')}
          </button>
          <button onClick={sendCode} disabled={cooldown > 0 || loading} className="text-center text-xs text-brand transition disabled:text-muted-foreground">
            {cooldown > 0 ? tx('Renvoyer le code dans {0} s', [String(cooldown)]) : tx('Renvoyer le code')}
          </button>
          {supportLink && <p className="text-center text-xs text-muted-foreground">{tx('Pas de code ?')} {supportLink}</p>}
        </div>
      )}
    </AuthShell>
  )
}
