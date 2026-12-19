'use client'
// « Analyse clients »: every customer of the merchant (grouped by phone number, all time) with what they ordered,
// received, sent back and paid; filters by segment, search, sort. A row opens the customer's page (/clients/[key]).
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { ChevronRight, Loader2, Search, Users } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import CountUp from '@/components/common/CountUp'
import { Figure, SegmentBadge, card, grid } from '@/components/clients/ui'
import { useIsMobile } from '@/hooks/useIsMobile'
import { fetchCustomers } from '@/lib/customers-api'
import { SEGMENTS, filterCustomers, segmentCounts, type CustomerFilter, type CustomerRow, type CustomerSort, type CustomerTotals } from '@/lib/customers'
import { tx, intlLocale } from '@/lib/i18n'

const PAGE = 50
const th: React.CSSProperties = { padding: '11px 14px', textAlign: 'start', fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', whiteSpace: 'nowrap' }
const td: React.CSSProperties = { padding: '12px 14px', fontSize: 13, color: 'var(--text)', whiteSpace: 'nowrap' }
const num = (n: number) => new Intl.NumberFormat(intlLocale()).format(n)
const dh = (n: number) => `${num(Math.round(n))} DH`
const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(intlLocale(), { day: '2-digit', month: 'short', year: 'numeric' }) : '-')
const rate = (r: number | null) => (r == null ? '-' : `${new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: 1 }).format(r)} %`)

const FILTERS: CustomerFilter[] = ['all', 'loyal', 'new', 'regular', 'risky', 'blocked']
const SORTS: { key: CustomerSort; label: string }[] = [
  { key: 'recent', label: 'Commande la plus récente' },
  { key: 'orders', label: 'Plus de commandes' },
  { key: 'spent', label: 'Plus dépensé' },
  { key: 'returns', label: 'Plus de retours' },
]

export default function ClientsPage() {
  const isMobile = useIsMobile()
  const [rows, setRows] = useState<CustomerRow[] | null>(null)
  const [totals, setTotals] = useState<CustomerTotals | null>(null)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<CustomerFilter>('all')
  const [sort, setSort] = useState<CustomerSort>('recent')
  const [shown, setShown] = useState(PAGE)

  useEffect(() => {
    let alive = true
    fetchCustomers()
      .then((d) => { if (alive) { setRows(d.customers ?? []); setTotals(d.totals ?? null) } })
      .catch((e) => { if (alive) { setRows([]); toast.error((e as Error).message) } })
    return () => { alive = false }
  }, [])

  const counts = useMemo(() => segmentCounts(rows ?? []), [rows])
  const list = useMemo(() => filterCustomers(rows ?? [], q, filter, sort), [rows, q, filter, sort])
  // A new search, filter or sort starts again from the first 50.
  const search = (v: string) => { setQ(v); setShown(PAGE) }
  const pick = (f: CustomerFilter) => { setFilter(f); setShown(PAGE) }
  const order = (o: CustomerSort) => { setSort(o); setShown(PAGE) }

  const input: React.CSSProperties = { height: 38, padding: '0 12px 0 34px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', fontSize: 13.5, outline: 'none', width: '100%' }

  return (
    <div>
      <PageHeader title={tx('Analyse clients')} subtitle={tx('Chaque client avec ses commandes, ses livraisons, ses retours et ce qu’il a payé.')} />
      <div style={{ padding: isMobile ? 16 : '16px 24px 64px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {rows === null ? (
          <div style={{ minHeight: '40vh', display: 'grid', placeItems: 'center' }}><Loader2 className="h-5 w-5 animate-spin" style={{ color: 'var(--text-muted)' }} /></div>
        ) : rows.length === 0 ? (
          <div style={{ ...card, padding: 32, textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>
            <Users size={28} strokeWidth={1.6} style={{ margin: '0 auto 10px' }} />
            {tx('Vos clients apparaîtront ici dès votre première commande.')}
          </div>
        ) : (
          <>
            <div style={grid(170)}>
              <Figure label={tx('Clients')} value={<CountUp value={totals?.customers ?? rows.length} format={num} />}
                hint={tx('{0} ont commandé plus d’une fois', [num(totals?.repeat ?? 0)])} />
              <Figure label={tx('Clients fidèles')} tone="positive" value={<CountUp value={totals?.loyal ?? counts.loyal} format={num} />}
                hint={tx('Au moins 2 commandes livrées')} />
              <Figure label={tx('Clients à risque')} tone={(totals?.risky ?? counts.risky) > 0 ? 'negative' : undefined} value={<CountUp value={totals?.risky ?? counts.risky} format={num} />}
                hint={tx('Plusieurs colis retournés')} />
              <Figure label={tx('Payé par vos clients')} value={<CountUp value={totals?.spent ?? 0} format={dh} />} hint={tx('Commandes livrées')} />
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: 420 }}>
                <Search size={15} style={{ position: 'absolute', insetInlineStart: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input value={q} onChange={(e) => search(e.target.value)} placeholder={tx('Nom, téléphone ou ville')} aria-label={tx('Rechercher un client')} style={input} />
              </div>
              <select value={sort} onChange={(e) => order(e.target.value as CustomerSort)} aria-label={tx('Trier')}
                style={{ height: 38, padding: '0 10px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', fontSize: 13 }}>
                {SORTS.map((s) => <option key={s.key} value={s.key}>{tx(s.label)}</option>)}
              </select>
            </div>

            <div role="tablist" aria-label={tx('Type de client')} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {FILTERS.map((f) => {
                const on = filter === f
                return (
                  <button key={f} role="tab" aria-selected={on} onClick={() => pick(f)} style={{
                    height: 32, padding: '0 12px', borderRadius: 999, fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
                    border: `1px solid ${on ? 'var(--brand)' : 'var(--border)'}`, background: on ? 'var(--brand)' : 'var(--card)', color: on ? '#fff' : 'var(--text)',
                  }}>
                    {f === 'all' ? tx('Tous') : tx(SEGMENTS[f].label)} <span style={{ opacity: 0.7, fontWeight: 500 }}>{num(counts[f])}</span>
                  </button>
                )
              })}
            </div>

            {list.length === 0 ? (
              <div style={{ ...card, padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13.5 }}>{tx('Aucun client ne correspond.')}</div>
            ) : isMobile ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {list.slice(0, shown).map((r) => (
                  <Link key={r.key} href={`/clients/${encodeURIComponent(r.key)}`} data-press style={{ ...card, padding: 14, textDecoration: 'none', color: 'var(--text)', display: 'block' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 650, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name || r.phone}</div>
                        <div dir="ltr" style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'start' }}>{r.phone}{r.city ? ` · ${r.city}` : ''}</div>
                      </div>
                      <SegmentBadge segment={r.segment} />
                    </div>
                    <div style={{ display: 'flex', gap: 14, marginTop: 10, fontSize: 12.5, color: 'var(--text-muted)', flexWrap: 'wrap' }}>
                      <span>{tx('{0} commandes', [num(r.orders)])}</span>
                      <span>{tx('{0} livrées', [num(r.delivered)])}</span>
                      <span style={{ color: r.returned ? '#DC2626' : undefined }}>{tx('{0} retours', [num(r.returned)])}</span>
                      <span style={{ color: 'var(--text)', fontWeight: 600 }}>{dh(r.spent)}</span>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div style={{ ...card, overflow: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead><tr style={{ borderBottom: '1px solid var(--border)' }}>
                    <th style={th}>{tx('Client')}</th><th style={th}>{tx('Ville')}</th>
                    <th style={{ ...th, textAlign: 'end' }}>{tx('Commandes')}</th><th style={{ ...th, textAlign: 'end' }}>{tx('Livrées')}</th>
                    <th style={{ ...th, textAlign: 'end' }}>{tx('Retours')}</th><th style={{ ...th, textAlign: 'end' }}>{tx('Taux de livraison')}</th>
                    <th style={{ ...th, textAlign: 'end' }}>{tx('Payé')}</th><th style={th}>{tx('Dernière commande')}</th><th style={th}>{tx('Type')}</th><th style={th} />
                  </tr></thead>
                  <tbody>
                    {list.slice(0, shown).map((r) => (
                      <tr key={r.key} className="admin-row" style={{ borderBottom: '1px solid var(--separator)' }}>
                        <td style={td}>
                          <Link href={`/clients/${encodeURIComponent(r.key)}`} style={{ color: 'var(--text)', textDecoration: 'none', display: 'block' }}>
                            <div style={{ fontWeight: 650 }}>{r.name || '-'}</div>
                            <div dir="ltr" style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'start' }}>{r.phone}</div>
                          </Link>
                        </td>
                        <td style={td}>{r.city || '-'}</td>
                        <td style={{ ...td, textAlign: 'end' }}>{num(r.orders)}</td>
                        <td style={{ ...td, textAlign: 'end' }}>{num(r.delivered)}</td>
                        <td style={{ ...td, textAlign: 'end', color: r.returned ? '#DC2626' : undefined }}>{num(r.returned)}</td>
                        <td style={{ ...td, textAlign: 'end' }}>{rate(r.deliveryRate)}</td>
                        <td style={{ ...td, textAlign: 'end', fontWeight: 600 }}>{dh(r.spent)}</td>
                        <td style={td}>{date(r.lastOrderAt)}</td>
                        <td style={td}><SegmentBadge segment={r.segment} /></td>
                        <td style={{ ...td, width: 32 }}>
                          <Link href={`/clients/${encodeURIComponent(r.key)}`} aria-label={tx('Voir le client')} data-press style={{ color: 'var(--text-tertiary)', display: 'inline-flex' }}>
                            <ChevronRight size={16} className="rtl:rotate-180" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {list.length > shown && (
              <button onClick={() => setShown((n) => n + PAGE)} style={{ alignSelf: 'center', height: 38, padding: '0 18px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                {tx('Voir {0} clients de plus', [num(Math.min(PAGE, list.length - shown))])}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
