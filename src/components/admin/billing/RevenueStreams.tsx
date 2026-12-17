'use client'
// Revenue by stream from /admin/billing/overview (technical spec « AI and KPI »): subscriptions, store
// commission, AI confirmation, actions and the old 5 DH billing, plus the money received. Computed by the
// API from the ledger and the validated payments, test accounts left out. Hidden until the route exists.
import { useEffect, useState } from 'react'
import { Layers } from 'lucide-react'
import { Card, mad, int } from '@/components/admin/ui'
import { adminBillingApi } from '@/lib/admin-billing-api'
import { STREAM_LABEL, rangeFor, type BillingOverview } from '@/lib/admin-billing'

const STREAMS = ['subscriptions', 'commission', 'ai', 'actions', 'legacy'] as const

export default function RevenueStreams({ days }: { days: number }) {
  const [o, setO] = useState<BillingOverview | null>(null)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    const { from, to } = rangeFor(days)
    let alive = true
    adminBillingApi.overview(from, to).then((r) => { if (alive) { setO(r); setMissing(false) } }).catch(() => { if (alive) setMissing(true) })
    return () => { alive = false }
  }, [days])

  if (missing || !o) return null
  const max = Math.max(1, ...STREAMS.map((s) => Math.abs(o[s])))
  return (
    <Card title="Revenu par source" icon={Layers} hint="Pris sur les soldes et les abonnements validés (comptes de test exclus). Actions : actions utilisées × prix payé par le marchand.">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {STREAMS.filter((s) => s !== 'legacy' || o.legacy !== 0).map((s) => (
          <div key={s}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--text)' }}>
              <span>{STREAM_LABEL[s]}</span><b>{mad(o[s], true)}</b>
            </div>
            <div style={{ height: 6, borderRadius: 3, background: 'var(--border)', marginTop: 4 }}>
              <div style={{ width: `${(Math.abs(o[s]) / max) * 100}%`, height: '100%', borderRadius: 3, background: 'var(--brand)' }} />
            </div>
          </div>
        ))}
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 700, color: 'var(--text)', borderTop: '1px solid var(--border)', paddingTop: 10 }}>
          <span>Total</span><span>{mad(o.total, true)}</span>
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          Encaissé : {mad(o.cashIn, true)} (dont recharges des soldes {mad(o.walletRecharges, true)}) · {int(o.actionsUsed)} actions utilisées
        </div>
      </div>
    </Card>
  )
}
