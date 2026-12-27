'use client'
// Password reset by EMAIL only (Supabase email code; template must contain {{ .Token }}), then a new password.
// WhatsApp codes are off. Accounts created with Google have no password: they sign in with Google.
// Accounts created with the WhatsApp number (the sign-up since 23 Dec 2026, no email since 27 Dec) and older phone-only
// accounts have no email to receive the code: they write to support on WhatsApp.
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Loader2, ArrowLeft, MessageCircle } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { inputCls, primaryBtn } from '@/lib/auth-client'
import { AuthShell } from '@/components/auth/AuthShell'
import { PasswordField } from '@/components/auth/PasswordField'
import { supportWhatsapp } from '@/lib/support-whatsapp'
import { tx } from '@/lib/i18n'

export default function ForgotPage() {
  const supabase = createClient()
  const [step, setStep] = useState<'request' | 'reset'>('request')
  const [loading, setLoading] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [support, setSupport] = useState<string | null>(null)

  useEffect(() => { supportWhatsapp().then(setSupport).catch(() => {}) }, [])
  useEffect(() => {
    if (cooldown <= 0) return
    const t = setInterval(() => setCooldown((c) => (c <= 1 ? 0 : c - 1)), 1000)
    return () => clearInterval(t)
  }, [cooldown])

  async function sendCode() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { toast.error(tx('Email invalide')); return }
    setLoading(true)
    try {
      const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false } })
      if (error) { toast.error(tx('Aucun compte avec cet email')); return }
      setCooldown(60); setStep('reset')
      toast.success(tx('Code envoyé par email'))
    } finally { setLoading(false) }
  }

  async function resetPassword() {
    if (!/^\d{6}$/.test(code)) { toast.error(tx('Entrez le code à 6 chiffres')); return }
    if (password.length < 8) { toast.error(tx('Mot de passe : 8 caractères minimum')); return }
    if (password !== password2) { toast.error(tx('Les mots de passe ne correspondent pas')); return }
    setLoading(true)
    try {
      const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code, type: 'email' })
      if (error) { toast.error(tx('Code incorrect ou expiré')); return }
      const { error: upErr } = await supabase.auth.updateUser({ password })
      if (upErr) { toast.error(tx('Erreur, réessayez')); return }
      toast.success(tx('Mot de passe mis à jour'))
      window.location.href = '/orders'
    } finally { setLoading(false) }
  }

  return (
    <AuthShell
      subtitle={tx('Réinitialiser votre mot de passe')}
      footer={<button type="button" onClick={() => { window.location.href = '/login' }} className="inline-flex items-center gap-1 font-medium text-brand hover:underline"><ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" /> {tx('Retour à la connexion')}</button>}
    >
      {step === 'request' ? (
        <div className="flex flex-col gap-3">
          <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            {tx('Compte créé avec Google ? Pas de mot de passe : connectez-vous avec Google.')}
          </p>
          <input type="email" dir="ltr" placeholder={tx('Email du compte')} value={email} onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && sendCode()} className={`${inputCls} rtl:text-right`} />
          <button onClick={sendCode} disabled={loading} className={primaryBtn}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : tx('Recevoir le code par email')}
          </button>
          <p className="text-xs text-muted-foreground">
            {tx('Compte créé avec votre numéro WhatsApp ?')}{' '}
            {support ? (
              <a href={`https://wa.me/${support}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-brand hover:underline">
                <MessageCircle className="h-3.5 w-3.5" /> {tx('Écrivez au support sur WhatsApp')}
              </a>
            ) : tx('Écrivez au support Sellio sur WhatsApp.')}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <button onClick={() => { setStep('request'); setCode('') }} className="flex items-center gap-1 self-start text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" /> {tx('Changer d’email')}
          </button>
          <p className="text-sm text-muted-foreground">{tx('Code envoyé par email à {0}', [email.trim()])}</p>
          <input inputMode="numeric" maxLength={6} placeholder={tx('Code à 6 chiffres')} value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className={`${inputCls} text-center text-lg tracking-[0.3em]`} />
          <PasswordField value={password} onChange={setPassword} placeholder={tx('Nouveau mot de passe (8 caractères min.)')} autoComplete="new-password" />
          <PasswordField value={password2} onChange={setPassword2} placeholder={tx('Confirmer le mot de passe')} onEnter={resetPassword} autoComplete="new-password" />
          <button onClick={resetPassword} disabled={loading} className={primaryBtn}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : tx('Réinitialiser le mot de passe')}
          </button>
          <button onClick={sendCode} disabled={cooldown > 0 || loading} className="text-center text-xs text-brand transition disabled:text-muted-foreground">
            {cooldown > 0 ? tx('Renvoyer dans {0}s', [cooldown]) : tx('Renvoyer le code')}
          </button>
        </div>
      )}
    </AuthShell>
  )
}
