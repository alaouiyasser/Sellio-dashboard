'use client'
// Call-first access (founder's rule, Dec 2026): a new Démarrage account waits here until the founder has called
// it and pressed « Activer » in /admin/stores. First words (23 Dec 2026): the account is created and the Sellio
// team contacts the merchant within 24 hours; the dashboard proxy sends every other page here until then. The merchant picks when to be called and can write to Sellio on
// WhatsApp. The page checks every 30 s (and when the tab comes back): once activated it opens Livraison, where
// the delivery company is connected together during the call.
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { CheckCircle2, KeyRound, Loader2, MessageCircle, PhoneCall } from 'lucide-react'
import { GateShell } from '@/components/quiz/GateShell'
import { NextSteps, ProfileCard, SIGNUP_PROFILE_KEY } from '@/components/quiz/SignupScreens'
import type { SignupSummary } from '@/lib/signup-summary'
import { gateApi, GATE_OK_KEY, type Gate, type Moment } from '@/lib/onboarding-gate-api'
import { CALL_MOMENTS, nextAfterGate, waitingWhatsappLink } from '@/lib/call-first'
import ContactChoice from '@/components/quiz/ContactChoice'
import { tx } from '@/lib/i18n'
import { createClient } from '@/lib/supabase'
import { PHONE_LOGIN_DOMAIN } from '@/lib/accounts'

export default function WaitingPage() {
  const [gate, setGate] = useState<Gate | null>(null)
  const [busy, setBusy] = useState<Moment | null>(null)
  const [changing, setChanging] = useState(false)
  /** Account opened with the WhatsApp number (internal login address): it logs in again with the number. */
  const [phoneLogin, setPhoneLogin] = useState(false)
  /** « Votre profil Sellio », built on step 6 from the merchant's own answers (this tab only, see SIGNUP_PROFILE_KEY). */
  const [profile] = useState<SignupSummary | null>(() => {
    try {
      const raw = typeof window !== 'undefined' ? sessionStorage.getItem(SIGNUP_PROFILE_KEY) : null
      const p = raw ? JSON.parse(raw) : null
      return p && Array.isArray(p.facts) && Array.isArray(p.points) ? p as SignupSummary : null
    } catch { return null }
  })

  useEffect(() => {
    createClient().auth.getUser()
      .then(({ data }) => setPhoneLogin(String(data.user?.email ?? '').toLowerCase().endsWith(`@${PHONE_LOGIN_DOMAIN}`)))
      .catch(() => {})
  }, [])

  useEffect(() => {
    let alive = true
    const check = (first: boolean) => gateApi.gate()
      .then((g) => {
        if (!alive) return
        const to = nextAfterGate(g)
        if (to) {
          if (to !== '/completer-profil') try { sessionStorage.removeItem(GATE_OK_KEY) } catch {}
          window.location.replace(to); return
        }
        setGate(g)
      })
      .catch(() => { if (first) window.location.replace('/dashboard') })   // never lock the merchant out on an API error
    check(true)
    const timer = setInterval(() => check(false), 30_000)
    const onFocus = () => { if (document.visibilityState === 'visible') check(false) }
    document.addEventListener('visibilitychange', onFocus)
    return () => { alive = false; clearInterval(timer); document.removeEventListener('visibilitychange', onFocus) }
  }, [])

  async function pick(m: Moment) {
    setBusy(m)
    try {
      const g = await gateApi.callRequest(m)
      setGate(g); setChanging(false)
      toast.success(tx('C’est noté : nous vous appelons {0}.', [tx(CALL_MOMENTS.find((x) => x.id === m)!.when)]))
    } catch (e) {
      if ((e as { status?: number }).status === 409) { window.location.replace('/dashboard'); return }   // activated meanwhile
      toast.error(tx((e as Error).message))
    } finally { setBusy(null) }
  }

  const chosen = gate?.callRequest?.preferredMoment ?? null
  const wa = waitingWhatsappLink(gate?.supportWhatsapp, tx('Bonjour Sellio, je viens de créer mon compte et j’attends votre appel pour l’activer.'))

  // Steps follow the merchant's choice; the older screen (no slots from the API) is the call flow.
  const contactChannel = !gate ? null : (gate.contactSlots?.length ?? 0) > 0 ? (gate.callRequest?.channel ?? null) : 'appel'
  return (
    <GateShell subtitle={tx('Compte créé, en attente d’activation')}>
      {!gate ? <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-brand" /></div> : (
        <div className="su-step flex flex-col gap-5">
          <div className="flex flex-col items-center gap-2 text-center">
            <span className="su-pop su-ring grid h-14 w-14 place-items-center rounded-full bg-brand text-brand-foreground"><CheckCircle2 className="h-7 w-7" /></span>
            <p className="su-item text-xl font-extrabold text-foreground" style={{ '--i': 0 } as React.CSSProperties}>{tx('Votre compte est créé !')}</p>
            <p className="su-item text-sm text-foreground" style={{ '--i': 1 } as React.CSSProperties}>{tx('L’équipe Sellio vous contacte dans les 24 heures pour activer votre compte.')}</p>
          </div>
          <div className="rounded-xl border border-border p-4">
            <p className="mb-3 text-sm font-semibold text-foreground">{tx('Et maintenant ?')}</p>
            <NextSteps channel={contactChannel} />
            {contactChannel === 'appel' && <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground"><PhoneCall className="h-3.5 w-3.5" /> {tx('L’appel dure une dizaine de minutes.')}</p>}
          </div>

          {(gate.contactSlots?.length ?? 0) > 0 ? <ContactChoice gate={gate} onSaved={setGate} /> : (<>
          {chosen && !changing ? (
            <div className="flex items-center gap-3 rounded-xl border border-border p-4">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-brand" />
              <div className="min-w-0 flex-1 text-sm">
                <div className="font-semibold text-foreground">{tx('Appel prévu {0}', [tx(CALL_MOMENTS.find((x) => x.id === chosen)?.when ?? '')])}</div>
                <div className="text-muted-foreground">{tx('Gardez votre WhatsApp à portée de main.')}</div>
              </div>
              <button type="button" onClick={() => setChanging(true)} className="text-xs font-semibold text-brand hover:underline">{tx('Changer')}</button>
            </div>
          ) : (
            <div className="rounded-xl border border-border p-4">
              <p className="mb-3 text-sm font-semibold text-foreground">{tx('Quand préférez-vous être appelé ?')}</p>
              <div className="grid grid-cols-3 gap-2">
                {CALL_MOMENTS.map((m) => (
                  <button key={m.id} type="button" disabled={busy !== null} onClick={() => pick(m.id)} aria-pressed={chosen === m.id}
                    className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-2.5 text-xs font-medium transition disabled:opacity-60 ${chosen === m.id ? 'border-brand bg-brand/5 text-foreground ring-2 ring-brand/20' : 'border-border text-muted-foreground hover:border-brand/50'}`}>
                    {busy === m.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />} {tx(m.label)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {wa && (
            <a href={wa} target="_blank" rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-brand py-2.5 text-sm font-semibold text-brand transition hover:bg-brand/5">
              <MessageCircle className="h-4 w-4" /> {tx('Écrire à Sellio sur WhatsApp')}
            </a>
          )}
          </>)}
          {phoneLogin && (
            <p className="flex items-start gap-2 rounded-lg bg-muted/50 px-3 py-2.5 text-xs text-muted-foreground">
              <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {tx('Pour vous reconnecter : votre numéro WhatsApp ou votre email, et votre mot de passe.')}
            </p>
          )}
          {profile && <ProfileCard summary={profile} />}
          <p className="text-center text-xs text-muted-foreground">{tx('Cette page s’ouvre toute seule sur votre dashboard dès que votre compte est activé.')}</p>
        </div>
      )}
    </GateShell>
  )
}
