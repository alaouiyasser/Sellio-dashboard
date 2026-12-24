'use client'
// « Payant » on the merchant's page: his state, the amount sent to Meta, where the Purchase is, and what the founder can do.
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { BadgeCheck, FlaskConical, Loader2, RefreshCw, RotateCcw } from 'lucide-react'
import { Badge, Card, ErrorBox, btn, dateFr, mad } from '@/components/admin/ui'
import PayingDialog from './PayingDialog'
import { AdminBillingError, adminBillingApi } from '@/lib/admin-billing-api'
import { PAYMENT_LABEL, statusText, type PayingState } from '@/lib/paying'

export default function MerchantPaying({ tenantId, name }: { tenantId: string; name: string }) {
  const [s, setS] = useState<PayingState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [hidden, setHidden] = useState(false)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    adminBillingApi.paying(tenantId).then((r) => { setS(r); setError(null) })
      // 404: the API of this screen is not deployed yet.
      .catch((e) => { if (e instanceof AdminBillingError && e.status === 404) setHidden(true); else setError((e as Error).message) })
  }, [tenantId])
  useEffect(load, [load])
  if (hidden) return null

  async function run(send: () => Promise<PayingState>, done: string) {
    setBusy(true)
    try { setS(await send()); toast.success(done) } catch (e) { toast.error((e as Error).message); load() } finally { setBusy(false) }
  }
  const unmark = () => {
    const sent = s?.record?.status === 'sent'
    if (!confirm(`« ${name} » n’est plus Payant ?\n\n${sent ? 'Le Purchase est déjà parti : Meta le garde. S’il redevient Payant, rien ne repartira.' : 'Le Purchase en attente ne partira pas.'}`)) return
    void run(() => adminBillingApi.unmarkPaying(tenantId), `« ${name} » n’est plus Payant`)
  }
  const retry = () => {
    if (!confirm('Avez-vous vérifié dans Meta Events Manager que ce Purchase n’y est pas ?\n\nIl repartira avec le même identifiant à la prochaine visite du marchand.')) return
    void run(() => adminBillingApi.retryPurchase(tenantId), 'Le Purchase repartira à sa prochaine visite')
  }

  const st = s?.record ? statusText(s.record, s.paying) : null
  const small = { fontSize: 12.5, color: 'var(--text-muted)', margin: 0, lineHeight: 1.55 } as const
  return (
    <Card title="Client payant (Meta)" icon={BadgeCheck} hint="« Payant » envoie un seul Purchase sur le pixel de Sellio, avec le montant payé. Les comptes de test n’envoient jamais rien."
      right={s && (s.test ? <Badge tone="muted">Compte de test</Badge> : s.paying ? <Badge tone="success">Payant</Badge> : <Badge tone="muted">Pas payant</Badge>)}>
      {error ? <ErrorBox message={error} onRetry={load} /> : !s ? <div className="admin-skel" style={{ height: 44, borderRadius: 10 }} /> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {!s.ready ? <p style={small}>Lancez d’abord le SQL <code>2026-12-24-merchant-paying.sql</code> dans Supabase pour activer « Payant ».</p>
          : s.founder ? <p style={small}>C’est votre propre compte : il n’envoie jamais de Purchase.</p>
          : s.test ? <p style={small}>Hors des chiffres et de Meta.{s.test.undoable ? '' : ' Exclu directement dans la base (liste des comptes exclus).'}</p>
          : st && s.record ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <b style={{ fontSize: 18, color: 'var(--text)' }}>{mad(s.record.amountDh, true)}</b>
                <Badge tone={st.tone}>{st.label}</Badge>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {PAYMENT_LABEL[s.record.source] ?? s.record.source} · Payant depuis le {dateFr(s.record.markedAt, true)}{s.record.sentAt ? ` · envoyé le ${dateFr(s.record.sentAt, true)}` : ''}
                </span>
              </div>
              <p style={small}>{st.help}</p>
            </>
          ) : <p style={small}>{s.payment ? `Premier paiement validé : ${mad(s.payment.amountDh, true)} (${dateFr(s.payment.at)}).` : 'Aucun paiement validé dans Facturation pour ce marchand.'} Rien n’est envoyé à Meta tant qu’il n’est pas « Payant ».</p>}

          {s.ready && !s.founder && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {!s.test && !s.paying && <button type="button" disabled={busy} onClick={() => setOpen(true)} style={btn('primary')}><BadgeCheck size={14} /> Marquer Payant</button>}
              {!s.test && s.paying && st?.retry && <button type="button" disabled={busy} onClick={retry} style={btn('primary')}>{busy ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />} Réessayer</button>}
              {!s.test && s.paying && <button type="button" disabled={busy} onClick={unmark} style={btn('danger')}>Plus Payant</button>}
              {!s.test && !s.record && <button type="button" disabled={busy} onClick={() => { if (confirm(`« ${name} » est un compte de test ? Il sort des chiffres et n’enverra jamais rien à Meta.`)) void run(() => adminBillingApi.setTestAccount(tenantId, true), 'Compte de test enregistré') }} style={btn('ghost')}><FlaskConical size={14} /> Compte de test</button>}
              {s.test?.undoable && <button type="button" disabled={busy} onClick={() => run(() => adminBillingApi.setTestAccount(tenantId, false), 'Ce n’est plus un compte de test')} style={btn('ghost')}>Ce n’est pas un test</button>}
              {s.paying && !s.test && s.record?.status !== 'sent' && <button type="button" disabled={busy} onClick={load} style={btn('ghost')}><RefreshCw size={14} /> Actualiser</button>}
            </div>
          )}
        </div>
      )}
      {open && s && <PayingDialog tenantId={tenantId} name={name} state={s} onClose={() => setOpen(false)} onDone={(r) => { setS(r); setOpen(false) }} />}
    </Card>
  )
}
