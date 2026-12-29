'use client'
// Founder console → Liste d'appels: the Sellio stores not online yet. « Activer » puts one online, « Activer tout »
// all of them one after the other (API activateDraftStore): nothing is debited and no message goes to the merchant.
// A store the API cannot publish (Essentiel, Site forfait not paid) shows the reason and has no button.
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { CheckCircle2, Loader2, Store } from 'lucide-react'
import { adminApi, type DraftStore } from '@/lib/admin-api'
import { Badge, Card, ErrorBox, Skeleton, btn, dateFr } from '@/components/admin/ui'
import { CALLS_CHANGED_EVENT } from '@/components/admin/SignupCard'

const s = (n: number) => (n > 1 ? 's' : '')
/** No active plan yet: the activation starts Site 0,5 %. */
const getsSitePct = (d: DraftStore) => d.plan?.status !== 'active'
const PCT_RULE = 'Site 0,5 % (0 DH maintenant, 0,5 % par commande de la boutique ; les commandes attendent si le solde commission est vide et qu’il ne reste plus de commandes offertes)'

export default function DraftStoresCard() {
  const [stores, setStores] = useState<DraftStore[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  /** The store being activated, or 'all'. */
  const [busy, setBusy] = useState<string | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [failures, setFailures] = useState<{ storeId: string; name: string; message: string }[]>([])

  const load = useCallback(() => {
    adminApi.draftStores().then((l) => { setStores(l); setError(null) }).catch((e) => setError((e as Error).message))
  }, [])
  useEffect(load, [load])
  // An account activated elsewhere (bell, popup, this card): the list follows.
  useEffect(() => {
    window.addEventListener(CALLS_CHANGED_EVENT, load)
    return () => window.removeEventListener(CALLS_CHANGED_EVENT, load)
  }, [load])

  const ready = (stores ?? []).filter((d) => !d.blocked)
  const empty = ready.filter((d) => d.activeProducts === 0)
  const closed = ready.filter((d) => !d.accountActivated)
  const closedWaiting = closed.filter((d) => d.waitingCall)
  const noCarrier = ready.filter((d) => !d.carrierConnected)
  const pct = ready.filter(getsSitePct)

  async function activateOne(d: DraftStore) {
    const lines = [
      `Mettre « ${d.name} » en ligne ?`,
      d.activeProducts === 0 && 'Attention : cette boutique n’a aucun produit.',
      !d.accountActivated && `Son compte s’ouvre aussi${d.waitingCall ? ' (il attend encore votre appel)' : ''}.`,
      getsSitePct(d) && `Formule : ${PCT_RULE}.`,
      !d.carrierConnected && 'Pas de société de livraison : ses commandes attendront qu’il en connecte une.',
      'Aucun message n’est envoyé au marchand.',
    ].filter(Boolean)
    if (!confirm(lines.join('\n'))) return
    setBusy(d.storeId); setFailures([])
    try {
      await adminApi.activateDraftStore(d.storeId)
      toast.success(`« ${d.name} » est en ligne`)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(null)
      window.dispatchEvent(new Event(CALLS_CHANGED_EVENT)) // reloads this list and the call list
    }
  }

  async function activateAll() {
    const list = ready
    const failed: typeof failures = []
    setBusy('all'); setFailures([])
    for (const [i, d] of list.entries()) {
      setProgress({ done: i, total: list.length })
      try { await adminApi.activateDraftStore(d.storeId) }
      catch (e) { failed.push({ storeId: d.storeId, name: d.name, message: (e as Error).message }) }
    }
    setFailures(failed); setProgress(null); setBusy(null); setConfirming(false)
    const n = list.length - failed.length
    if (n > 0) toast.success(`${n} boutique${s(n)} en ligne`)
    if (failed.length) toast.error(`${failed.length} boutique${s(failed.length)} en échec : voir la liste`)
    window.dispatchEvent(new Event(CALLS_CHANGED_EVENT))
  }

  return (
    <Card title={`Boutiques en brouillon${stores ? ` (${stores.length})` : ''}`} icon={Store}
      hint="Les boutiques Sellio pas encore en ligne. Les activer ne débite rien et n’envoie aucun message au marchand.">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {error && <ErrorBox message={error} onRetry={load} />}
        {!stores && !error && <Skeleton h={80} />}
        {stores?.length === 0 && <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>Toutes les boutiques sont en ligne.</p>}

        {ready.length > 0 && !confirming && (
          <div>
            <button type="button" onClick={() => setConfirming(true)} disabled={busy !== null} style={{ ...btn('primary'), opacity: busy !== null ? 0.6 : 1 }}>
              <CheckCircle2 size={14} /> Activer tout ({ready.length})
            </button>
          </div>
        )}

        {confirming && (ready.length > 0 || busy === 'all') && (
          <div role="group" aria-label="Activer toutes les boutiques" style={{ padding: '14px 16px', borderRadius: 12, border: '1.5px solid var(--brand)', display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13, lineHeight: 1.5, overflowWrap: 'anywhere' }}>
            <strong>{ready.length} boutique{s(ready.length)} {ready.length > 1 ? 'passent' : 'passe'} en ligne</strong>
            <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 5 }}>
              {empty.length > 0 && <li style={{ color: 'var(--destructive)' }}>{empty.length} sans aucun produit : {empty.map((d) => d.name).join(', ')}.</li>}
              {closed.length > 0 && <li>{closed.length} compte{s(closed.length)} {closed.length > 1 ? 's’ouvrent' : 's’ouvre'}{closedWaiting.length > 0 ? `, dont ${closedWaiting.length} qui ${closedWaiting.length > 1 ? 'attendent' : 'attend'} encore votre appel` : ''}.</li>}
              {pct.length > 0 && <li>{pct.length} compte{s(pct.length)} sans formule active {pct.length > 1 ? 'passent' : 'passe'} en {PCT_RULE}.</li>}
              {noCarrier.length > 0 && <li>{noCarrier.length} sans société de livraison : leurs commandes attendront qu’une soit connectée.</li>}
              <li>Rien n’est débité et aucun message n’est envoyé aux marchands.</li>
            </ul>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <button type="button" onClick={activateAll} disabled={busy !== null} style={{ ...btn('primary'), opacity: busy !== null ? 0.6 : 1 }}>
                {busy === 'all' ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Confirmer
              </button>
              <button type="button" onClick={() => setConfirming(false)} disabled={busy !== null} style={btn('ghost')}>Annuler</button>
              {progress && <span role="status">En cours ({progress.done + 1}/{progress.total}), gardez la page ouverte.</span>}
            </div>
          </div>
        )}

        {failures.length > 0 && (
          <div role="alert" style={{ fontSize: 13, color: 'var(--destructive)', overflowWrap: 'anywhere' }}>
            <strong>Pas activée{s(failures.length)} :</strong>
            <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
              {failures.map((f) => <li key={f.storeId}>{f.name} : {f.message}</li>)}
            </ul>
          </div>
        )}

        {(stores ?? []).map((d) => (
          <div key={d.storeId} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
            <div style={{ flex: '1 1 220px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ fontSize: 13.5, overflowWrap: 'anywhere' }}>
                <Link href={`/admin/merchants/${d.tenantId}`} style={{ color: 'var(--brand)', fontWeight: 650, textDecoration: 'none' }}>{d.name}</Link>
                <span style={{ color: 'var(--text-muted)', fontSize: 12.5 }}> · {d.slug} · créée le {dateFr(d.createdAt)}</span>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {d.activeProducts === 0 ? <Badge tone="destructive">Aucun produit</Badge> : <Badge>{d.activeProducts} produit{s(d.activeProducts)}</Badge>}
                {!d.accountActivated && <Badge tone="warning">Compte pas activé</Badge>}
                {d.waitingCall && <Badge tone="warning">Attend votre appel</Badge>}
                {!d.carrierConnected && <Badge tone="warning">Pas de société de livraison</Badge>}
              </div>
              {!d.carrierConnected && <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Ses commandes attendront qu’il connecte une société de livraison.</span>}
              {d.blocked && <span style={{ fontSize: 12.5, color: 'var(--destructive)' }}>{d.blocked}</span>}
            </div>
            {!d.blocked && (
              <button type="button" onClick={() => activateOne(d)} disabled={busy !== null || confirming} style={{ ...btn('primary'), opacity: busy !== null || confirming ? 0.6 : 1 }}>
                {busy === d.storeId ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Activer
              </button>
            )}
          </div>
        ))}
      </div>
    </Card>
  )
}
