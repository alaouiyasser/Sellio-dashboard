'use client'
// Delivery step, required after a quiz signup before the dashboard opens: connect an API delivery company
// (Intégrations) or « Demander un setup avec un account manager ». Either one makes the merchant a lead.
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { CalendarClock, CheckCircle2, Loader2, Plug, Truck } from 'lucide-react'
import { primaryBtn } from '@/lib/auth-client'
import { GateShell } from '@/components/quiz/GateShell'
import { gateApi, GATE_OK_KEY, type Gate, type Moment } from '@/lib/onboarding-gate-api'
import { needsProfile } from '@/lib/call-first'
import { sellioTrackLead } from '@/lib/sellio-pixel'
import { tx } from '@/lib/i18n'

const MOMENTS: Array<{ id: Moment; label: string }> = [
  { id: 'matin', label: 'Le matin' }, { id: 'apres_midi', label: 'L’après-midi' }, { id: 'soir', label: 'Le soir' },
]

export default function DeliverySetupPage() {
  const [gate, setGate] = useState<Gate | null>(null)
  const [moment, setMoment] = useState<Moment | null>(null)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  useEffect(() => {
    gateApi.gate()
      .then((g) => {
        if (needsProfile(g)) { window.location.replace('/completer-profil'); return }
        if (g.needsActivation) { window.location.replace('/en-attente'); return }
        if (!g.needsCarrier && !g.setupRequest) { window.location.replace('/dashboard'); return }
        setGate(g); setSent(!!g.setupRequest)
      })
      .catch(() => window.location.replace('/dashboard'))
  }, [])

  async function request() {
    if (!moment) { toast.error(tx('Choisissez le moment qui vous convient')); return }
    setBusy(true)
    try {
      const r = await gateApi.setupRequest(moment)
      await sellioTrackLead(r.leadEventId, r.pains)
      try { sessionStorage.removeItem(GATE_OK_KEY) } catch {}
      setGate(r.gate); setSent(true)
    } catch (e) { toast.error(tx((e as Error).message)) } finally { setBusy(false) }
  }

  const choice = gate?.carrierChoice && gate.carrierChoice !== 'autre' && gate.carrierChoice !== 'none' ? gate.carrierChoice : null

  return (
    <GateShell subtitle={tx('Votre société de livraison')}>
      {!gate ? <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-brand" /></div> : sent ? (
        <div className="flex flex-col items-center gap-3 text-center">
          <CheckCircle2 className="h-10 w-10 text-brand" />
          <p className="font-semibold text-foreground">{tx('Demande envoyée')}</p>
          <p className="text-sm text-muted-foreground">{tx('Un account manager Sellio vous contacte sur WhatsApp au moment choisi pour tout configurer avec vous.')}</p>
          <button type="button" onClick={() => { window.location.href = '/dashboard' }} className={`${primaryBtn} w-full`}>{tx('Ouvrir mon dashboard')}</button>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <p className="text-sm text-muted-foreground">{tx('Sellio envoie vos commandes confirmées à votre société de livraison. Choisissez comment la connecter :')}</p>

          <div className="rounded-xl border border-border p-4">
            <div className="mb-1 flex items-center gap-2 font-semibold text-foreground"><Plug className="h-4 w-4 text-brand" /> {tx('Je connecte moi-même')}</div>
            <p className="mb-3 text-xs text-muted-foreground">{tx('Collez la clé API de votre société de livraison (2 minutes).')}</p>
            <button type="button" onClick={() => { window.location.href = `/livraison${choice ? `?connect=${encodeURIComponent(choice)}` : ''}` }} className={`${primaryBtn} w-full`}>
              <Truck className="h-4 w-4" /> {tx('Connecter ma société de livraison')}
            </button>
          </div>

          <div className="rounded-xl border border-border p-4">
            <div className="mb-1 flex items-center gap-2 font-semibold text-foreground"><CalendarClock className="h-4 w-4 text-brand" /> {tx('Demander un setup avec un account manager')}</div>
            <p className="mb-3 text-xs text-muted-foreground">{tx('On vous appelle sur WhatsApp et on configure tout avec vous. Quand préférez-vous ?')}</p>
            <div className="mb-3 grid grid-cols-3 gap-2">
              {MOMENTS.map((m) => (
                <button key={m.id} type="button" onClick={() => setMoment(m.id)}
                  className={`rounded-lg border px-2 py-2 text-xs font-medium transition ${moment === m.id ? 'border-brand bg-brand/5 text-foreground ring-2 ring-brand/20' : 'border-border text-muted-foreground hover:border-brand/50'}`}>
                  {tx(m.label)}
                </button>
              ))}
            </div>
            <button type="button" disabled={busy} onClick={request}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-brand py-2.5 text-sm font-semibold text-brand transition hover:bg-brand/5 disabled:opacity-60">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : tx('Envoyer ma demande')}
            </button>
          </div>
          <button type="button" onClick={() => { window.location.href = '/dashboard' }} className="text-sm font-medium text-muted-foreground transition hover:text-brand">
            {tx('Plus tard : ouvrir mon dashboard')}
          </button>
        </div>
      )}
    </GateShell>
  )
}
