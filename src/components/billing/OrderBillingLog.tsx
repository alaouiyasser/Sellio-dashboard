'use client'
// On a modular order (technical spec « Dashboard » → orders/[id]): the merchant's calls from order_calls and
// Sellio's fees taken on this order from the ledger (commission, AI confirmation, actions). Read with the
// merchant's session (RLS: his rows only). Nothing is shown when there is neither.
import { useEffect, useState } from 'react'
import { Phone, Receipt } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { fmtDh, orderNetCost, type WalletKind } from '@/lib/billing'
import { tx, intlLocale } from '@/lib/i18n'
import { fmtDateTime } from '@/lib/tz'
import { teamApi } from '@/lib/confirm-api'

type Call = { id: number; outcome: 'confirmed' | 'canceled' | 'unreachable' | 'postponed'; recall_at: string | null; note: string | null; created_at: string; member_id?: string | null }
type Fee = { id: number; kind: WalletKind; amount: number | string; reason: string; created_at: string }
const OUTCOME: Record<Call['outcome'], string> = { confirmed: 'Confirmée', canceled: 'Annulée', unreachable: 'Injoignable', postponed: 'Reportée' }

/** part: 'calls' (who called and when, near the top of the order page), 'fees' (Sellio's fees, at the bottom), or both. */
export default function OrderBillingLog({ orderId, refreshKey, part = 'all' }: { orderId: string; refreshKey?: unknown; part?: 'calls' | 'fees' | 'all' }) {
  const [calls, setCalls] = useState<Call[]>([])
  const [fees, setFees] = useState<Fee[]>([])
  const [names, setNames] = useState<Map<string, string>>(() => new Map())
  useEffect(() => {
    const db = createClient()
    let alive = true
    // member_id (who called: a confirmatrice of « Équipe ») exists once docs/sql/2026-12-20-team-confirm.sql ran.
    const callsOf = async () => {
      const withMember = await db.from('order_calls').select('id, outcome, recall_at, note, created_at, member_id').eq('order_id', orderId).order('created_at', { ascending: false }).limit(50)
      if (!withMember.error) return withMember
      return db.from('order_calls').select('id, outcome, recall_at, note, created_at').eq('order_id', orderId).order('created_at', { ascending: false }).limit(50)
    }
    Promise.all([
      callsOf(),
      db.from('wallet_ledger').select('id, kind, amount, reason, created_at').eq('order_id', orderId).order('id', { ascending: true }).limit(50),
    ]).then(([c, f]) => {
      if (!alive) return
      const list = (c.data as Call[] | null) ?? []
      setCalls(list)
      setFees((f.data as Fee[] | null) ?? [])
      if (list.some((x) => x.member_id)) {
        teamApi.overview().then((t) => { if (alive) setNames(new Map(t.members.map((m) => [m.id, m.display_name]))) }).catch(() => {})
      }
    }).catch(() => {})
    return () => { alive = false }
  }, [orderId, refreshKey])

  const showCalls = part !== 'fees' && calls.length > 0
  const showFees = part !== 'calls' && fees.length > 0
  if (!showCalls && !showFees) return null
  const loc = intlLocale()
  const box: React.CSSProperties = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 16, padding: 16, textAlign: 'start' }
  const row: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13, padding: '6px 0', borderTop: '1px solid var(--border)' }
  return (
    <>
      {showCalls && (
        <div style={box}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 14, marginBottom: 6 }}><Phone size={15} /> {tx('Appels')}</div>
          {calls.map((c) => (
            <div key={c.id} style={row}>
              <span>{tx(OUTCOME[c.outcome])}{c.member_id ? ` ${tx('par {0}', [names.get(c.member_id) ?? tx('un utilisateur')])}` : ''}{c.recall_at ? ` · ${tx('rappel {0}', [fmtDateTime(c.recall_at)])}` : ''}{c.note ? <span style={{ color: 'var(--text-muted)' }}> · {c.note}</span> : null}</span>
              <span style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{fmtDateTime(c.created_at)}</span>
            </div>
          ))}
        </div>
      )}
      {showFees && (
        <div style={box}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 14, marginBottom: 6 }}><Receipt size={15} /> {tx('Frais Sellio sur cette commande')}</div>
          {/* One final cost (founder, 23 Dec 2026): refunds and holds given back cancel out; the ledger keeps every line. */}
          <div style={{ ...row, alignItems: 'baseline' }}>
            <span>{tx('Coût de ce colis')}</span>
            <span style={{ fontWeight: 700, fontSize: 15, whiteSpace: 'nowrap' }}>{costText(orderNetCost(fees), loc)}</span>
          </div>
        </div>
      )}
    </>
  )
}

/** « 7,50 DH · 1 action », « 1 action », « Aucun frais ». */
function costText(c: { dh: number; actions: number }, loc: string): string {
  const parts: string[] = []
  if (c.dh > 0) parts.push(fmtDh(c.dh, loc))
  if (c.actions > 0) parts.push(c.actions === 1 ? tx('1 action') : tx('{0} actions', [c.actions]))
  return parts.length ? parts.join(' · ') : tx('Aucun frais')
}
