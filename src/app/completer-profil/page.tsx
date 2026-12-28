'use client'
// « Complétez votre profil »: every account needs a WhatsApp number (06/07) and a real contact email.
// Blocking screen for older accounts that miss one of them (phone sign-ups have an internal login address).
// The email is the contact email (tenants.email); the login identity does not change. Since 27 Dec 2026 the sign-up
// no longer asks it: an account waiting for the founder's call is asked only a missing number, the email after activation.
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { inputCls, primaryBtn } from '@/lib/auth-client'
import { GateShell } from '@/components/quiz/GateShell'
import { gateApi, GATE_OK_KEY, type Gate } from '@/lib/onboarding-gate-api'
import { isMoroccanMobile } from '@/lib/quiz-api'
import { tx } from '@/lib/i18n'
import { needsProfile } from '@/lib/call-first'

const next = (g: Gate) => (g.needsActivation ? '/en-attente' : '/dashboard')

export default function CompleteProfilePage() {
  const [gate, setGate] = useState<Gate | null>(null)
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    gateApi.gate()
      .then((g) => { if (!needsProfile(g)) window.location.replace(next(g)); else setGate(g) })
      .catch(() => window.location.replace('/dashboard'))   // never lock the merchant out on an API error
  }, [])

  // Founder's rule (28 Dec 2026): the email is never asked here (optional in Paramètres); only a waiting account's number.
  const askEmail = false as boolean
  async function save() {
    if (!gate) return
    if (gate.needsPhone && !isMoroccanMobile(phone)) { toast.error(tx('Numéro WhatsApp invalide : 06 ou 07 suivi de 8 chiffres')); return }
    if (askEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { toast.error(tx('Email invalide')); return }
    setBusy(true)
    try {
      const g = await gateApi.saveProfile({ ...(gate.needsPhone ? { phone: phone.trim() } : {}), ...(askEmail ? { email: email.trim() } : {}) })
      try { sessionStorage.removeItem(GATE_OK_KEY) } catch {}
      toast.success(tx('Profil enregistré'))
      window.location.href = next(g)
    } catch (e) { toast.error(tx((e as Error).message)); setBusy(false) }
  }

  return (
    <GateShell subtitle={tx('Complétez votre profil')}>
      {!gate ? <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-brand" /></div> : (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">{tx('Pour vous contacter et sécuriser votre compte, il nous manque :')}</p>
          {gate.needsPhone && (
            <input type="tel" dir="ltr" autoComplete="tel" placeholder={tx('WhatsApp (06 ou 07…)')} value={phone} onChange={(e) => setPhone(e.target.value)} className={`${inputCls} rtl:text-right`} />
          )}
          {askEmail && (
            <input type="email" dir="ltr" autoComplete="email" placeholder={tx('Votre email')} value={email} onChange={(e) => setEmail(e.target.value)} className={`${inputCls} rtl:text-right`} />
          )}
          <button type="button" disabled={busy} onClick={save} className={primaryBtn}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : tx('Enregistrer')}
          </button>
        </div>
      )}
    </GateShell>
  )
}
