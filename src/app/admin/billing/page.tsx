'use client'
// Founder billing queue (technical spec « Founder admin » → app/admin/billing/page.tsx): carts (one transfer
// paying several balances and months of the plan, validated in one click), declared transfers for one balance,
// plans to activate or to renew, and Essentiel → Site requests. Each line shows the
// transfer reference and the amount to check on the bank account before « Valider ».
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { CheckCircle2, CreditCard, Loader2, RefreshCw, Wallet, XCircle, ArrowUpCircle, ShoppingCart } from 'lucide-react'
import { Card, PageHead, Skeleton, ErrorBox, Badge, dateFr, mad, int, th, td, btn, inputStyle } from '@/components/admin/ui'
import BillingTabs from '@/components/admin/billing/BillingTabs'
import { adminBillingApi } from '@/lib/admin-billing-api'
import PayingDialog from '@/components/admin/billing/PayingDialog'
import { shouldAsk, type PayingState } from '@/lib/paying'
import {
  PLAN_LABEL, WALLET_LABEL, amountDue, duplicateText, defaultMonths, monthsError, subscriptionTask, tenantName, transferLines,
  type BillingQueue, type QueueRecharge, type QueueSubscription, type QueueTransfer,
} from '@/lib/admin-billing'

export default function AdminBillingQueuePage() {
  const [q, setQ] = useState<BillingQueue | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [months, setMonths] = useState<Record<string, string>>({})
  /** « Payant ? » after a validated payment of a merchant never decided on (one Purchase on Sellio's Meta pixel). */
  const [ask, setAsk] = useState<{ tenantId: string; name: string; state: PayingState } | null>(null)

  const load = useCallback(() => {
    adminBillingApi.queue().then((r) => { setQ(r); setError(null) }).catch((e) => setError(e.message))
  }, [])
  useEffect(load, [load])

  async function run(key: string, send: () => Promise<unknown>, done: string, paidBy?: { tenant_id: string; tenants?: QueueRecharge['tenants'] }) {
    setBusy(key)
    try { await send(); toast.success(done); if (paidBy) void askPaying(paidBy) } catch (e) { toast.error((e as Error).message) } finally { setBusy(null); load() }
  }

  /** Never in the way of the validation, already done: no question when it cannot be asked. */
  async function askPaying(t: { tenant_id: string; tenants?: QueueRecharge['tenants'] }) {
    const state = await adminBillingApi.paying(t.tenant_id).catch(() => null)
    if (state && shouldAsk(state)) setAsk({ tenantId: t.tenant_id, name: tenantName(t), state })
  }

  const monthsOf = (s: QueueSubscription) => {
    const raw = months[s.id]
    return raw === undefined ? defaultMonths(s.plan) : Number(raw)
  }

  function validateTransfer(t: QueueTransfer) {
    const dup = t.duplicateOf?.length
      ? `\n\nATTENTION : cette référence est déjà déclarée ailleurs (${t.duplicateOf.map((d) => duplicateText(d, mad)).join(' ; ')}). Un virement se déclare une seule fois.`
      : ''
    if (!confirm(`Valider le virement de « ${tenantName(t)} » : ${mad(Number(t.total_dh), true)}, référence ${t.transfer_ref} ?\n\n${transferLines(t, mad, int).join('\n')}\n\nTout est crédité en une fois. Vérifiez d’abord ce montant et cette référence sur le compte.${dup}`)) return
    run(t.id, () => adminBillingApi.validateTransfer(t.id), `Virement de « ${tenantName(t)} » validé : tout est crédité`, t)
  }
  function rejectTransfer(t: QueueTransfer) {
    if (!confirm(`Le virement de « ${tenantName(t)} » (${mad(Number(t.total_dh), true)}, référence ${t.transfer_ref}) n’est pas arrivé ? Tout le panier est refusé, rien n’est crédité.`)) return
    run(t.id, () => adminBillingApi.rejectTransfer(t.id), 'Virement refusé')
  }
  function validateRecharge(r: QueueRecharge) {
    const what = r.kind === 'actions' ? `${int(r.units ?? 0)} actions (${mad(Number(r.amount_dh), true)})` : mad(Number(r.amount_dh), true)
    const dup = r.duplicateOf?.length
      ? `\n\nATTENTION : cette référence est déjà déclarée ailleurs (${r.duplicateOf.map((d) => duplicateText(d, mad)).join(' ; ')}). Un virement paie une seule chose.`
      : ''
    if (!confirm(`Valider le virement de « ${tenantName(r)} » ? Référence ${r.transfer_ref ?? '—'}. Son solde ${WALLET_LABEL[r.kind]} reçoit ${what}. Vérifiez d’abord le virement sur le compte.${dup}`)) return
    run(r.id, () => adminBillingApi.validateRecharge(r.id), `Recharge de « ${tenantName(r)} » validée`, r)
  }
  function rejectRecharge(r: QueueRecharge) {
    if (!confirm(`Refuser le virement déclaré par « ${tenantName(r)} » (référence ${r.transfer_ref ?? '—'}) ? Rien n’est crédité.`)) return
    run(r.id, () => adminBillingApi.rejectRecharge(r.id), 'Virement refusé')
  }
  function activate(s: QueueSubscription) {
    const m = monthsOf(s)
    // Essentiel may be activated with 0 months paid when a welcome offer gives free months: the API checks it.
    const err = monthsError(s.plan, m, s.plan === 'essentiel' ? 1 : 0)
    if (err) { toast.error(err); return }
    const paid = s.plan === 'site_pct' ? 'sans abonnement à payer'
      : m === 0 ? 'avec les seuls mois offerts par son offre de bienvenue (refusé s’il n’en a pas)'
      : `${m} mois payé(s), soit ${mad(amountDue(s, m), true)} (plus les mois offerts, s’il en a)`
    const task = subscriptionTask(s)
    const dup = task === 'payment' && s.duplicateOf?.length
      ? `\n\nATTENTION : la référence ${s.payment_ref} est déjà déclarée ailleurs (${s.duplicateOf.map((d) => duplicateText(d, mad)).join(' ; ')}). Un virement paie une seule chose.`
      : ''
    if (!confirm(`${task === 'payment' ? 'Valider le paiement' : 'Activer la formule'} ${PLAN_LABEL[s.plan]} de « ${tenantName(s)} » : ${paid} ?${dup}`)) return
    run(s.id, () => adminBillingApi.activate(s.id, m), task === 'payment' ? 'Paiement validé' : 'Formule activée', s)
  }
  function rejectPayment(s: QueueSubscription) {
    if (!confirm(`Le virement de « ${tenantName(s)} » (référence ${s.payment_ref}) n’est pas arrivé ? La déclaration est effacée, la formule ne change pas.`)) return
    run(s.id, () => adminBillingApi.rejectPayment(s.id), 'Déclaration effacée')
  }
  function cancelChoice(s: QueueSubscription) {
    if (!confirm(`Annuler le choix ${PLAN_LABEL[s.plan]} de « ${tenantName(s)} » ? Rien n’a été payé : il choisit à nouveau sa formule dans « Facturation » (il reçoit une notification).`)) return
    run(s.id, () => adminBillingApi.cancelChoice(s.id), `Choix de « ${tenantName(s)} » annulé`)
  }
  function approveUpgrade(s: QueueSubscription) {
    const target = s.pending_plan
    if (!target) return
    const m = target === 'site_flat' ? Number(months[s.id] ?? '0') : 0
    if (!Number.isInteger(m) || m < 0 || m > 24) { toast.error('Nombre de mois invalide (0 à 24).'); return }
    const detail = target === 'site_flat' ? (m > 0 ? `${m} mois payé(s)` : 'sans paiement : délai de grâce, puis blocage') : 'commission sur chaque commande de sa boutique'
    if (!confirm(`Passer « ${tenantName(s)} » d’Essentiel à ${PLAN_LABEL[target]} dès aujourd’hui (${detail}) ? Les jours d’Essentiel payés ne sont pas remboursés.`)) return
    run(s.id, () => adminBillingApi.approveUpgrade(s.id, m), `« ${tenantName(s)} » passe en ${PLAN_LABEL[target]}`, s)
  }
  function rejectUpgrade(s: QueueSubscription) {
    if (!confirm(`Refuser la demande de « ${tenantName(s)} » ? Il reste en Essentiel.`)) return
    run(s.id, () => adminBillingApi.rejectUpgrade(s.id), 'Demande refusée')
  }

  const Btns = ({ k, ok, no, okLabel, noLabel }: { k: string; ok: () => void; no?: () => void; okLabel: string; noLabel?: string }) => (
    <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
      <button type="button" disabled={busy !== null} onClick={ok} style={btn('primary')}>{busy === k ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} {okLabel}</button>
      {no && <button type="button" disabled={busy !== null} onClick={no} style={btn('danger')}><XCircle size={14} /> {noLabel ?? 'Refuser'}</button>}
    </div>
  )
  const monthsInput = (s: QueueSubscription, fallback: number) => (
    <input type="number" min={0} max={24} step={1} value={months[s.id] ?? String(fallback)} aria-label="Mois payés"
      onChange={(e) => setMonths((x) => ({ ...x, [s.id]: e.target.value }))} style={{ ...inputStyle, width: 70 }} />
  )
  const who = (t: { tenant_id: string; tenants?: QueueRecharge['tenants'] }) => (
    <Link href={`/admin/merchants/${t.tenant_id}`} style={{ color: 'var(--text)', fontWeight: 600, textDecoration: 'none' }}>{tenantName(t)}</Link>
  )

  const transfers = q?.transfers ?? []
  const total = q ? transfers.length + q.recharges.length + q.subscriptions.filter((s) => subscriptionTask(s)).length + q.upgrades.length : 0

  return (
    <div className="admin-page" style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 1400 }}>
      <PageHead title="Facturation" subtitle="Virements déclarés et formules à activer. Vérifiez chaque virement sur le compte avant « Valider » : la validation crédite le solde tout de suite."
        right={<button type="button" onClick={load} style={btn('ghost')}><RefreshCw size={14} /> Actualiser</button>} />
      <BillingTabs />
      {error && <ErrorBox message={error} onRetry={load} />}
      {!q && !error && <Skeleton h={220} />}
      {ask && <PayingDialog key={ask.tenantId} tenantId={ask.tenantId} name={ask.name} state={ask.state} onClose={() => setAsk(null)} onDone={() => setAsk(null)} />}
      {q && total === 0 && <Card><div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Rien à valider pour le moment.</div></Card>}

      {q && transfers.length > 0 && (
        <Card title="Virements à vérifier" icon={ShoppingCart} hint="Un virement = un panier. Vérifiez sur le compte le montant total et la référence, puis « Valider » crédite chaque solde et prolonge la formule en une fois."
          right={<Badge tone="warning">{transfers.length}</Badge>}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
            {transfers.map((t) => (
              <div key={t.id} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                  <div style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{who(t)}</div>
                  <div style={{ fontSize: 18, fontWeight: 800, whiteSpace: 'nowrap' }}>{mad(Number(t.total_dh), true)}</div>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Référence <span style={{ fontFamily: 'ui-monospace, monospace', color: 'var(--text)', fontWeight: 600 }}>{t.transfer_ref}</span> · {dateFr(t.requested_at, true)}
                  {!!t.duplicateOf?.length && (
                    <div style={{ marginTop: 4 }} title={t.duplicateOf.map((d) => duplicateText(d, mad)).join(' ; ')}>
                      <Badge tone="destructive">{t.duplicateOf.some((d) => d.status === 'validated' || d.source === 'plan_paid') ? 'Référence déjà utilisée' : 'Référence en double'}</Badge>
                    </div>
                  )}
                </div>
                <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
                  {transferLines(t, mad, int).map((l) => <li key={l}>• {l}</li>)}
                </ul>
                <Btns k={t.id} ok={() => validateTransfer(t)} no={() => rejectTransfer(t)} okLabel="Valider tout" noLabel="Non reçu" />
              </div>
            ))}
          </div>
        </Card>
      )}

      {q && q.recharges.length > 0 && (
        <Card title="Recharges déclarées" icon={Wallet} right={<Badge tone="warning">{q.recharges.length}</Badge>} pad={false}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr><th style={th}>Marchand</th><th style={th}>Solde</th><th style={th}>Montant</th><th style={th}>Référence</th><th style={th}>Déclaré</th><th style={th} /></tr></thead>
              <tbody>{q.recharges.map((r) => (
                <tr key={r.id}>
                  <td style={td}>{who(r)}</td>
                  <td style={td}>{WALLET_LABEL[r.kind]}</td>
                  <td style={td}><b>{mad(Number(r.amount_dh), true)}</b>{r.kind === 'actions' && <span style={{ color: 'var(--text-muted)' }}> · {int(r.units ?? 0)} actions</span>}</td>
                  <td style={{ ...td, fontFamily: 'ui-monospace, monospace' }}>
                    {r.transfer_ref ?? '—'}
                    {!!r.duplicateOf?.length && (
                      <div style={{ marginTop: 4, fontFamily: 'inherit' }} title={r.duplicateOf.map((d) => duplicateText(d, mad)).join(' ; ')}>
                        <Badge tone="destructive">{r.duplicateOf.some((d) => d.status === 'validated' || d.source === 'plan_paid') ? 'Référence déjà utilisée' : 'Référence en double'}</Badge>
                      </div>
                    )}
                  </td>
                  <td style={td}>{dateFr(r.requested_at, true)}</td>
                  <td style={td}><Btns k={r.id} ok={() => validateRecharge(r)} no={() => rejectRecharge(r)} okLabel="Valider" /></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </Card>
      )}

      {q && q.subscriptions.some((s) => subscriptionTask(s)) && (
        <Card title="Formules et abonnements" icon={CreditCard} hint="Mois payés : le nombre de mois que le virement couvre. Site au pourcentage n’a pas d’abonnement (0). Les mois offerts par l’offre de bienvenue s’ajoutent pour Essentiel."
          right={<Badge tone="warning">{q.subscriptions.filter((s) => subscriptionTask(s)).length}</Badge>} pad={false}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr><th style={th}>Marchand</th><th style={th}>Formule</th><th style={th}>À faire</th><th style={th}>Référence</th><th style={th}>Fin actuelle</th><th style={th}>Mois payés</th><th style={th}>À recevoir</th><th style={th} /></tr></thead>
              <tbody>{q.subscriptions.filter((s) => subscriptionTask(s)).map((s) => {
                const task = subscriptionTask(s)
                return (
                  <tr key={s.id}>
                    <td style={td}>{who(s)}</td>
                    <td style={td}>{PLAN_LABEL[s.plan]} <span style={{ color: 'var(--text-muted)' }}>· {s.plan === 'site_pct' ? '—' : `${mad(Number(s.price_dh), true)} / mois`}</span></td>
                    <td style={td}><Badge tone={task === 'payment' ? 'brand' : 'warning'}>{task === 'payment' ? 'Paiement déclaré' : 'À activer'}</Badge></td>
                    <td style={{ ...td, fontFamily: 'ui-monospace, monospace' }}>
                      {s.payment_ref ?? '—'}
                      {!!s.duplicateOf?.length && (
                        <div style={{ marginTop: 4, fontFamily: 'inherit' }} title={s.duplicateOf.map((d) => duplicateText(d, mad)).join(' ; ')}>
                          <Badge tone="destructive">Référence déjà déclarée</Badge>
                        </div>
                      )}
                    </td>
                    <td style={td}>{s.plan === 'site_pct' ? 'Sans fin' : dateFr(s.period_end)}</td>
                    <td style={td}>{s.plan === 'site_pct' ? '0' : monthsInput(s, 1)}</td>
                    <td style={td}>{mad(amountDue(s, monthsOf(s)), true)}</td>
                    <td style={td}><Btns k={s.id} ok={() => activate(s)}
                      no={task === 'payment' ? () => rejectPayment(s) : !s.payment_ref ? () => cancelChoice(s) : undefined}
                      okLabel={task === 'payment' ? 'Valider' : 'Activer'} noLabel={task === 'payment' ? 'Non reçu' : 'Annuler le choix'} /></td>
                  </tr>
                )
              })}</tbody>
            </table>
          </div>
        </Card>
      )}

      {q && q.upgrades.length > 0 && (
        <Card title="Demandes Essentiel → Site" icon={ArrowUpCircle} hint="Le marchand veut Site forfait (Site au pourcentage s’applique seul, sans validation). Validez après l’appel : la formule Site commence aujourd’hui. Indiquez les mois payés (0 : il déclarera le virement ensuite)."
          right={<Badge tone="warning">{q.upgrades.length}</Badge>} pad={false}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr><th style={th}>Marchand</th><th style={th}>Demande</th><th style={th}>Essentiel jusqu’au</th><th style={th}>Mois payés</th><th style={th} /></tr></thead>
              <tbody>{q.upgrades.map((s) => (
                <tr key={s.id}>
                  <td style={td}>{who(s)}</td>
                  <td style={td}>{s.pending_plan ? PLAN_LABEL[s.pending_plan] : '—'}</td>
                  <td style={td}>{dateFr(s.period_end)}</td>
                  <td style={td}>{s.pending_plan === 'site_flat' ? monthsInput(s, 0) : '—'}</td>
                  <td style={td}><Btns k={s.id} ok={() => approveUpgrade(s)} no={() => rejectUpgrade(s)} okLabel="Approuver" /></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}
