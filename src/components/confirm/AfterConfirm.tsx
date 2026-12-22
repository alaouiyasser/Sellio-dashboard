'use client'
// After « Confirmer » (founder, 22 Dec 2026: « une fois commande tconfirma… ead idoz l commande akhra »):
//   automatic sending → « Envoyée au livreur » by itself, then the tracking link;
//   manual sending → « Envoyer au livreur » first (1 action), then the link;
// the link goes to the customer only if the person wants (Copier / WhatsApp from her phone: Sellio's number never
// writes to customers of manually confirmed orders). « Commande suivante » moves on.
import { useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2, ChevronRight, Clock, Copy, Loader2, MessageCircle, Send, Truck, Undo2, WifiOff, AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'
import { tx } from '@/lib/i18n'
import { confirmApi, ApiError } from '@/lib/confirm-api'
import { AFTER_POLL_MAX_MS, AFTER_POLL_MS, safeWaUrl, type AfterConfirmData } from '@/lib/confirm'

export type AfterPhase = 'pending' | 'sent' | 'offline'

export default function AfterConfirm({ orderId, name, phase, until, hasNext, onUndo, onNow, onNext }: {
  orderId: string; name: string; phase: AfterPhase; until: number | null; hasNext: boolean
  onUndo: () => void; onNow: () => void; onNext: () => void
}) {
  const [d, setD] = useState<AfterConfirmData | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [shipping, setShipping] = useState(false)
  const [waitedOut, setWaitedOut] = useState(false)
  const [left, setLeft] = useState(0)
  const started = useRef(0)

  const read = useCallback(async () => {
    try { const r = await confirmApi.afterConfirm(orderId); setD(r); setErr(null); return r }
    catch (e) { setErr(e instanceof ApiError ? tx(e.message) : tx('Pas de connexion. Réessayez.')); return null }
  }, [orderId])

  // Once the confirmation is sent: read the parcel; while automatic sending runs, read again until the link comes.
  useEffect(() => {
    if (phase !== 'sent') return
    let alive = true
    let timer: ReturnType<typeof setTimeout> | null = null
    started.current = Date.now()
    const tick = async () => {
      const r = await read()
      if (!alive) return
      if (r?.step === 'sending') {
        if (Date.now() - started.current < AFTER_POLL_MAX_MS) timer = setTimeout(tick, AFTER_POLL_MS)
        else setWaitedOut(true)
      }
    }
    void tick()
    return () => { alive = false; if (timer) clearTimeout(timer) }
  }, [phase, read])

  // The « Défaire » countdown while the confirmation waits its 5 seconds.
  useEffect(() => {
    if (phase !== 'pending' || !until) return
    const f = () => setLeft(Math.max(0, Math.ceil((until - Date.now()) / 1000)))
    f()
    const id = setInterval(f, 250)
    return () => clearInterval(id)
  }, [phase, until])

  async function ship() {
    if (shipping) return
    setShipping(true)
    try {
      const r = await confirmApi.ship(orderId)
      toast.success(r.trackingCode ? tx('Envoyée au livreur : {0}', [r.trackingCode]) : tx('Envoyée au livreur'))
    } catch (e) { toast.error(e instanceof ApiError ? tx(e.message) : tx('Envoi impossible, réessayez.')) }
    finally { await read(); setShipping(false) }
  }

  async function copy() {
    if (!d?.share) return
    try { await navigator.clipboard.writeText(d.share.text); toast.success(tx('Message copié')) }
    catch { toast.error(tx('Copie impossible : appuyez longuement sur le lien pour le copier.')) }
  }

  const wa = safeWaUrl(d?.share?.whatsappUrl)
  const step = d?.step

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-4" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 16px)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)' }}>
      <div className="flex flex-col items-center pt-6 text-center">
        <CheckCircle2 size={56} className="text-success" />
        <h1 className="mt-3 text-2xl font-bold">{tx('Commande confirmée')}</h1>
        <p className="mt-1 text-muted-foreground">{name || tx('Client sans nom')}</p>
      </div>

      <div className="mt-6 flex-1 space-y-3">
        {phase === 'pending' && (
          <section className="rounded-2xl border border-border bg-card p-4 text-center">
            <p className="text-sm text-muted-foreground">{tx('La confirmation part dans {0} s.', [left])}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={onUndo} className="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-border font-semibold"><Undo2 size={18} />{tx('Défaire')}</button>
              <button type="button" onClick={onNow} className="flex h-12 items-center justify-center gap-1.5 rounded-xl bg-success font-semibold text-white"><CheckCircle2 size={18} />{tx('Confirmer maintenant')}</button>
            </div>
          </section>
        )}

        {phase === 'offline' && (
          <section className="flex items-start gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm">
            <WifiOff size={20} className="shrink-0 text-warning" />
            <span>{tx('Hors ligne : la confirmation partira au retour du réseau. L’envoi au livreur et le lien de suivi se feront ensuite, depuis Aujourd’hui.')}</span>
          </section>
        )}

        {phase === 'sent' && !d && !err && <div className="flex justify-center py-8"><Loader2 className="animate-spin text-muted-foreground" /></div>}
        {phase === 'sent' && err && !d && (
          <section className="rounded-2xl border border-border bg-card p-4 text-center text-sm">
            <p>{err}</p>
            <button type="button" onClick={() => void read()} className="mt-3 h-11 rounded-xl border border-border px-4 font-semibold">{tx('Réessayer')}</button>
          </section>
        )}

        {phase === 'sent' && d && (
          <section className="rounded-2xl border border-border bg-card p-4">
            {step === 'sent' && (
              <p className="flex items-center gap-2 font-semibold"><Truck size={20} className="text-success" />
                {tx('Envoyée au livreur')}{d.carrier ? ` · ${d.carrier}` : ''}{d.tracking ? <span className="font-mono text-sm text-muted-foreground" dir="ltr">{d.tracking}</span> : null}</p>
            )}
            {step === 'sending' && (
              <p className="flex items-center gap-2 font-semibold">
                {waitedOut ? <Clock size={20} className="text-muted-foreground" /> : <Loader2 size={20} className="animate-spin text-brand" />}
                {waitedOut ? tx('L’envoi automatique au livreur continue. Le suivi s’affichera dans Livraison.') : tx('Envoi automatique au livreur…')}
              </p>
            )}
            {step === 'scheduled' && (
              <p className="flex items-center gap-2 font-semibold"><Clock size={20} className="text-brand" />
                {d.scheduleTime ? tx('Elle part avec l’envoi programmé de {0}.', [d.scheduleTime]) : tx('Elle part avec l’envoi programmé.')}</p>
            )}
            {step === 'merchant_ships' && (
              <p className="flex items-center gap-2 font-semibold"><Truck size={20} className="text-muted-foreground" />{tx('Le marchand l’enverra au livreur.')}</p>
            )}
            {step === 'ship' && (
              <>
                <p className="text-sm text-muted-foreground">{tx('Étape suivante : envoyez le colis au livreur.')}</p>
                <button type="button" disabled={shipping} onClick={ship}
                  className="mt-3 flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-brand text-lg font-semibold text-brand-foreground disabled:opacity-60">
                  {shipping ? <Loader2 size={20} className="animate-spin" /> : <Send size={20} />}{tx('Envoyer au livreur')}
                </button>
              </>
            )}
            {step === 'error' && (
              <>
                <p className="flex items-start gap-2 text-sm"><AlertTriangle size={18} className="mt-0.5 shrink-0 text-destructive" />
                  <span><b>{tx('Le transporteur a refusé le colis')}</b>{d.shipError ? ` : ${d.shipError}` : ''}</span></p>
                {d.canShip
                  ? <button type="button" disabled={shipping} onClick={ship} className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-border font-semibold disabled:opacity-60">
                      {shipping ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}{tx('Réessayer l’envoi')}</button>
                  : <p className="mt-2 text-sm text-muted-foreground">{tx('Le marchand voit l’erreur sur la commande.')}</p>}
              </>
            )}
            {step === 'not_confirmed' && <p className="text-sm text-muted-foreground">{tx('Cette commande n’est plus confirmée.')}</p>}

            {d.share && step !== 'ship' && step !== 'not_confirmed' && (step !== 'sending' || waitedOut) && (
              <div className="mt-4 border-t border-border pt-4">
                <p className="text-sm font-semibold">{tx('Lien de suivi pour le client (facultatif)')}</p>
                <p className="mt-1 break-all font-mono text-xs text-muted-foreground" dir="ltr">{d.share.link}</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button type="button" onClick={copy} className="flex h-12 items-center justify-center gap-2 rounded-xl border border-border font-semibold"><Copy size={18} />{tx('Copier')}</button>
                  {wa
                    ? <a href={wa} target="_blank" rel="noopener noreferrer" className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[#25D366] font-semibold text-white"><MessageCircle size={18} />WhatsApp</a>
                    : <span className="flex h-12 items-center justify-center rounded-xl bg-muted text-sm text-muted-foreground">{tx('Numéro invalide')}</span>}
                </div>
              </div>
            )}
          </section>
        )}
      </div>

      {phase !== 'pending' && (
        <div className="space-y-2 pt-4">
          {phase === 'sent' && step === 'ship' && (
            <button type="button" onClick={onNext} className="h-11 w-full text-sm font-semibold text-muted-foreground">{tx('Envoyer plus tard')}</button>
          )}
          <button type="button" onClick={onNext} disabled={phase === 'sent' && step === 'ship' && shipping}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-foreground text-lg font-semibold text-background disabled:opacity-60">
            {hasNext ? tx('Commande suivante') : tx('Retour à la liste')}<ChevronRight size={20} className="rtl:rotate-180" />
          </button>
        </div>
      )}
    </main>
  )
}
