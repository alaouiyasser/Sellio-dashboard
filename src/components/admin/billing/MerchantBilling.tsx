'use client'
// One merchant's modular billing in the founder console (technical spec « Founder admin » →
// app/admin/merchants/[id]): balances, plan and pending switch, a manual correction (reason admin_adjust),
// « Attribuer une offre » (each offer once per merchant) and the latest movements. Renders nothing while the
// billing tables or routes are not deployed.
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Gift, Loader2, Receipt, Wallet } from 'lucide-react'
import { Card, Badge, dateFr, mad, int, th, td, btn, inputStyle } from '@/components/admin/ui'
import { adminBillingApi } from '@/lib/admin-billing-api'
import {
  PLAN_LABEL, STATE_LABEL, WALLET_KINDS, WALLET_LABEL, adjustError, offerSummary,
  type TenantBilling, type WalletKind, type WelcomeOffer,
} from '@/lib/admin-billing'

const REASON: Record<string, string> = {
  recharge: 'Recharge', welcome_grant: 'Offre de bienvenue', admin_adjust: 'Correction Sellio', site_commission: 'Commission',
  site_commission_welcome: 'Commande offerte', site_commission_upsell: 'Commission offre ajoutée', ai_confirmation_hold: 'Confirmation IA (réservé)',
  ai_confirmation_release: 'Confirmation IA (rendu)', action_carrier_push: 'Envoi transporteur', action_carrier_push_refund: 'Envoi raté (rendu)',
  migration_legacy_credit: 'Livraisons offertes converties', team_seat: 'Confirmatrice (un mois)', team_seat_refund: 'Confirmatrice (rendu)',
}
const amountText = (kind: WalletKind, v: unknown) => {
  const x = Number(v)
  return kind === 'actions' ? `${x > 0 ? '+' : ''}${int(x)}` : `${x > 0 ? '+' : ''}${mad(x, true)}`
}
const balanceText = (kind: WalletKind, v: unknown) => (kind === 'actions' ? int(Number(v)) : mad(Number(v), true))

export default function MerchantBilling({ tenantId }: { tenantId: string }) {
  const [b, setB] = useState<TenantBilling | null>(null)
  const [missing, setMissing] = useState(false)
  const [offers, setOffers] = useState<WelcomeOffer[]>([])
  const [adj, setAdj] = useState<{ kind: WalletKind; amount: string; note: string }>({ kind: 'actions', amount: '', note: '' })
  const [offerId, setOfferId] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  // One formula change per 7 days: the date of the next allowed change (null = now or unknown).
  const [nextChange, setNextChange] = useState<string | null>(null)
  const load = useCallback(() => {
    adminBillingApi.tenant(tenantId).then((r) => { setB(r); setMissing(false) }).catch(() => setMissing(true))
    adminBillingApi.planChange(tenantId).then((r) => setNextChange(r.nextChangeAt)).catch(() => setNextChange(null))
    adminBillingApi.offers().then(setOffers).catch(() => setOffers([]))
  }, [tenantId])
  useEffect(load, [load])

  if (missing || !b) return null

  async function adjust(e: React.FormEvent) {
    e.preventDefault()
    const amount = Number(adj.amount.trim().replace(',', '.'))
    const err = adjustError(adj.kind, amount, adj.note)
    if (err) { toast.error(err); return }
    if (!confirm(`${amount > 0 ? 'Ajouter' : 'Retirer'} ${balanceText(adj.kind, Math.abs(amount))} sur le solde ${WALLET_LABEL[adj.kind]} ? Raison : ${adj.note.trim()}`)) return
    setBusy('adjust')
    try {
      const r = await adminBillingApi.adjust(tenantId, { kind: adj.kind, amount, note: adj.note.trim(), idem: crypto.randomUUID() })
      toast.success(`Solde ${WALLET_LABEL[adj.kind]} : ${balanceText(adj.kind, r.balanceAfter)}`)
      setAdj((x) => ({ ...x, amount: '', note: '' })); load()
    } catch (err2) { toast.error((err2 as Error).message) } finally { setBusy(null) }
  }

  async function grant(e: React.FormEvent) {
    e.preventDefault()
    const o = offers.find((x) => x.id === offerId)
    if (!o) { toast.error('Choisissez une offre.'); return }
    if (!confirm(`Attribuer « ${o.name} » (${offerSummary(o)}) à ce marchand ? Une offre ne se donne qu’une fois par marchand.`)) return
    setBusy('grant')
    try { await adminBillingApi.grantOffer(o.id, tenantId); toast.success('Offre attribuée'); setOfferId(''); load() }
    catch (err) { toast.error((err as Error).message) } finally { setBusy(null) }
  }

  const sub = b.subscription
  const granted = new Set(b.grants.map((g) => g.offer_id))
  const tone = b.state === 'active' ? 'success' : b.state === 'blocked' ? 'destructive' : 'warning'

  return (
    <>
      <Card title="Facturation" icon={Wallet} right={<Badge tone={tone}>{STATE_LABEL[b.state] ?? b.state}</Badge>}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 14 }}>
          {WALLET_KINDS.map((k) => (
            <div key={k} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 12 }}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{WALLET_LABEL[k]}</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: Number(b.wallets[k]) < 0 ? 'var(--destructive)' : 'var(--text)' }}>{balanceText(k, b.wallets[k])}</div>
              {k === 'ai_confirmation' && typeof b.wallets.aiConfirmationsLeft === 'number' && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{int(b.wallets.aiConfirmationsLeft)} confirmations</div>}
            </div>
          ))}
        </div>
        <div style={{ fontSize: 13, color: 'var(--text)', display: 'flex', flexDirection: 'column', gap: 4 }}>
          {sub ? (
            <>
              <div><b>{PLAN_LABEL[sub.plan]}</b>{sub.plan !== 'site_pct' && <> · {mad(Number(sub.price_dh), true)} / mois</>} · {sub.plan === 'site_pct' ? 'sans fin' : `jusqu’au ${dateFr(sub.period_end)}`}</div>
              {sub.pending_plan && <div style={{ color: 'var(--warning)' }}>{sub.pending_from ? `Passe en ${PLAN_LABEL[sub.pending_plan]} le ${dateFr(sub.pending_from)}` : `Demande de passage en ${PLAN_LABEL[sub.pending_plan]} (file d’attente)`}</div>}
              {sub.payment_ref && <div style={{ color: 'var(--brand)' }}>Virement déclaré : {sub.payment_ref} (file d’attente)</div>}
              {nextChange && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', color: 'var(--text-muted)' }}>
                  <span>Prochain changement de formule possible le {dateFr(nextChange, true)} (une fois tous les 7 jours).</span>
                  <button type="button" disabled={busy !== null} style={{ ...btn('ghost'), padding: '4px 10px', fontSize: 12 }} onClick={async () => {
                    if (!confirm('Autoriser ce marchand à changer de formule maintenant ? La limite de 7 jours est levée une fois.')) return
                    setBusy('cooldown')
                    try { const r = await adminBillingApi.allowPlanChange(tenantId); setNextChange(r.nextChangeAt); toast.success('Le marchand peut changer de formule maintenant') }
                    catch (err) { toast.error((err as Error).message) } finally { setBusy(null) }
                  }}>{busy === 'cooldown' ? <Loader2 size={13} className="animate-spin" /> : null} Autoriser un changement maintenant</button>
                </div>
              )}
            </>
          ) : <div style={{ color: 'var(--text-muted)' }}>Aucune formule choisie.</div>}
        </div>

        <form onSubmit={adjust} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
          <span style={{ fontSize: 12, fontWeight: 650, color: 'var(--text-muted)' }}>Correction</span>
          <select value={adj.kind} onChange={(e) => setAdj((x) => ({ ...x, kind: e.target.value as WalletKind }))} style={inputStyle} aria-label="Solde">
            {WALLET_KINDS.map((k) => <option key={k} value={k}>{WALLET_LABEL[k]}</option>)}
          </select>
          <input value={adj.amount} onChange={(e) => setAdj((x) => ({ ...x, amount: e.target.value }))} placeholder={adj.kind === 'actions' ? '+250 ou −10' : '+50 ou −2,10'} inputMode="decimal" style={{ ...inputStyle, width: 110 }} aria-label="Montant" />
          <input value={adj.note} onChange={(e) => setAdj((x) => ({ ...x, note: e.target.value }))} placeholder="Raison (visible dans l’historique)" maxLength={300} style={{ ...inputStyle, flex: '1 1 200px' }} aria-label="Raison" />
          <button type="submit" disabled={busy !== null} style={btn('ghost')}>{busy === 'adjust' ? <Loader2 size={14} className="animate-spin" /> : null} Appliquer</button>
        </form>
      </Card>

      <Card title="Offres de bienvenue" icon={Gift} hint="Chaque offre se donne une seule fois par marchand. Elle s’ajoute aux soldes tout de suite ; les mois Essentiel offerts comptent à l’activation de la formule.">
        {b.grants.length > 0 ? (
          <ul style={{ listStyle: 'none', margin: '0 0 12px', padding: 0, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
            {b.grants.map((g) => (
              <li key={g.id}><b>{g.welcome_offers?.name ?? g.offer_id.slice(0, 8)}</b> <span style={{ color: 'var(--text-muted)' }}>· {dateFr(g.granted_at, true)}</span></li>
            ))}
          </ul>
        ) : <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 12 }}>Aucune offre reçue.</div>}
        <form onSubmit={grant} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <select value={offerId} onChange={(e) => setOfferId(e.target.value)} style={{ ...inputStyle, flex: '1 1 220px' }} aria-label="Offre">
            <option value="">Choisir une offre…</option>
            {offers.filter((o) => !granted.has(o.id)).map((o) => <option key={o.id} value={o.id}>{o.name} — {offerSummary(o)}</option>)}
          </select>
          <button type="submit" disabled={busy !== null || !offerId} style={btn('primary')}>{busy === 'grant' ? <Loader2 size={14} className="animate-spin" /> : <Gift size={14} />} Attribuer une offre</button>
        </form>
      </Card>

      <Card title="Mouvements des soldes" icon={Receipt} pad={false} hint="Les 100 derniers mouvements.">
        {b.ledger.length === 0 ? <div style={{ padding: 20, fontSize: 13, color: 'var(--text-muted)' }}>Aucun mouvement.</div> : (
          <div style={{ overflowX: 'auto', maxHeight: 420 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr><th style={th}>Date</th><th style={th}>Solde</th><th style={th}>Mouvement</th><th style={th}>Montant</th><th style={th}>Après</th></tr></thead>
              <tbody>{b.ledger.map((l) => (
                <tr key={l.id}>
                  <td style={td}>{dateFr(l.created_at, true)}</td>
                  <td style={td}>{WALLET_LABEL[l.kind]}</td>
                  <td style={{ ...td, whiteSpace: 'normal' }}>{REASON[l.reason] ?? l.reason}{typeof l.meta?.note === 'string' && <span style={{ color: 'var(--text-muted)' }}> · {l.meta.note}</span>}</td>
                  <td style={{ ...td, color: Number(l.amount) < 0 ? 'var(--destructive)' : 'var(--success)', fontWeight: 600 }}>{amountText(l.kind, l.amount)}</td>
                  <td style={td}>{balanceText(l.kind, l.balance_after)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}
