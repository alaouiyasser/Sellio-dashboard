'use client'
// One customer (« Analyse clients » → a row): figures, every order with its status, what they wrote, and the
// block / unblock button (same list as « Clients bloqués »).
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { toast } from 'sonner'
import { ArrowLeft, Loader2, MessageCircle, ShieldOff, Star, UserX } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { Figure, SegmentBadge, card, grid } from '@/components/clients/ui'
import { useIsMobile } from '@/hooks/useIsMobile'
import { fetchCustomer } from '@/lib/customers-api'
import type { CustomerFeedback, CustomerOrder, CustomerRow } from '@/lib/customers'
import { addToBlacklist, removeFromBlacklist } from '@/lib/blacklist-api'
import { statusLabel } from '@/lib/order-view'
import { createClient } from '@/lib/supabase'
import { sessionUser } from '@/lib/session-user'
import { tx, intlLocale } from '@/lib/i18n'

const num = (n: number) => new Intl.NumberFormat(intlLocale()).format(n)
const dh = (n: number | null) => (n == null ? '-' : `${num(Math.round(n))} DH`)
const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(intlLocale(), { day: '2-digit', month: 'short', year: 'numeric' }) : '-')
const rate = (r: number | null) => (r == null ? '-' : `${new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: 1 }).format(r)} %`)
const th: React.CSSProperties = { padding: '10px 14px', textAlign: 'start', fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', whiteSpace: 'nowrap' }
const td: React.CSSProperties = { padding: '11px 14px', fontSize: 13, color: 'var(--text)', whiteSpace: 'nowrap' }
const btn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, height: 36, padding: '0 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', fontSize: 13, fontWeight: 600, cursor: 'pointer', textDecoration: 'none' }

/** wa.me wants the number with country code and digits only. */
const waLink = (phone: string) => `https://wa.me/${phone.replace(/\D/g, '').replace(/^0/, '212')}`

export default function ClientPage() {
  const { key } = useParams<{ key: string }>()
  const isMobile = useIsMobile()
  const [data, setData] = useState<{ customer: CustomerRow | null; orders: CustomerOrder[]; feedback: CustomerFeedback[] } | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  // Blocking asks once more (its next orders get no message and no shipping); unblocking is immediate.
  const [sure, setSure] = useState(false)

  const load = useCallback(() => {
    fetchCustomer(decodeURIComponent(String(key)))
      .then(setData)
      .catch(() => setFailed(true))
  }, [key])
  useEffect(() => { load() }, [load])

  async function toggleBlock(c: CustomerRow) {
    if (!c.blocked && !sure) { setSure(true); return }
    setSure(false)
    setBusy(true)
    try {
      const { data: u } = await sessionUser(createClient())
      if (!u.user) throw new Error(tx('Session expirée, reconnectez-vous.'))
      if (c.blocked) {
        const r = await removeFromBlacklist(u.user.id, c.phone)
        toast.success(r.releasedOrders > 0 ? tx('Client débloqué : {0} commande(s) reprise(s).', [String(r.releasedOrders)]) : tx('Client débloqué'))
      } else {
        await addToBlacklist(u.user.id, c.phone)
        toast.success(tx('Client bloqué : ses prochaines commandes seront mises de côté.'))
      }
      load()
    } catch (e) { toast.error((e as Error).message) }
    finally { setBusy(false) }
  }

  const back = (
    <Link href="/clients" style={{ ...btn, height: 32, padding: '0 10px', alignSelf: 'flex-start' }} data-press>
      <ArrowLeft size={15} className="rtl:rotate-180" /> {tx('Tous les clients')}
    </Link>
  )

  if (failed || (data && !data.customer)) return (
    <div>
      <PageHeader title={tx('Client')} />
      <div style={{ padding: isMobile ? 16 : '16px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {back}
        <div style={{ ...card, padding: 24, color: 'var(--text-muted)', fontSize: 14 }}>{tx('Ce client est introuvable ou n’a pas encore de commande.')}</div>
      </div>
    </div>
  )
  if (!data?.customer) return <div style={{ minHeight: '50vh', display: 'grid', placeItems: 'center' }}><Loader2 className="h-5 w-5 animate-spin" style={{ color: 'var(--text-muted)' }} /></div>

  const c = data.customer
  return (
    <div>
      <PageHeader title={c.name || c.phone} subtitle={[c.name ? c.phone : null, c.city].filter(Boolean).join(' · ') || undefined} />
      <div style={{ padding: isMobile ? 16 : '12px 24px 64px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {back}
          <SegmentBadge segment={c.segment} />
          <span style={{ flex: 1 }} />
          <a href={waLink(c.phone)} target="_blank" rel="noopener noreferrer" style={btn} data-press><MessageCircle size={15} /> {tx('WhatsApp')}</a>
          <button onClick={() => toggleBlock(c)} disabled={busy} style={{ ...btn, color: c.blocked ? 'var(--text)' : '#DC2626', opacity: busy ? 0.6 : 1 }}>
            {busy ? <Loader2 size={15} className="animate-spin" /> : c.blocked ? <ShieldOff size={15} /> : <UserX size={15} />}
            {c.blocked ? tx('Débloquer') : sure ? tx('Confirmer le blocage') : tx('Bloquer ce client')}
          </button>
          {sure && <button onClick={() => setSure(false)} style={btn}>{tx('Annuler')}</button>}
        </div>
        {sure && (
          <div style={{ ...card, padding: '10px 14px', fontSize: 13, color: 'var(--text-muted)' }}>
            {tx('Ses prochaines commandes seront mises de côté dans « Bloquées » : pas de message WhatsApp, pas d’envoi au transporteur. Vous pourrez le débloquer ici ou dans « Clients bloqués ».')}
          </div>
        )}

        <div style={grid(150)}>
          <Figure label={tx('Commandes')} value={num(c.orders)} hint={c.open ? tx('{0} en cours', [num(c.open)]) : undefined} />
          <Figure label={tx('Livrées')} tone="positive" value={num(c.delivered)} hint={tx('Taux de livraison {0}', [rate(c.deliveryRate)])} />
          <Figure label={tx('Retours')} tone={c.returned ? 'negative' : undefined} value={num(c.returned)} hint={c.returnRate != null ? tx('{0} des colis', [rate(c.returnRate)]) : undefined} />
          <Figure label={tx('Annulées')} value={num(c.cancelled)} />
          <Figure label={tx('Payé')} value={dh(c.spent)} hint={tx('Commandes livrées')} />
          <Figure label={tx('Note moyenne')} value={c.rating == null ? '-' : <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>{String(c.rating).replace('.', ',')} <Star size={18} fill="#F59E0B" color="#F59E0B" /></span>}
            hint={tx('Client depuis le {0}', [date(c.firstOrderAt)])} />
        </div>

        <section>
          <h2 style={{ fontSize: 15, fontWeight: 700, margin: '4px 0 10px' }}>{tx('Ses commandes')}</h2>
          <div style={{ ...card, overflow: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr style={{ borderBottom: '1px solid var(--border)' }}>
                <th style={th}>{tx('Date')}</th><th style={th}>{tx('Produit')}</th><th style={th}>{tx('Statut')}</th>
                <th style={{ ...th, textAlign: 'end' }}>{tx('Montant')}</th>{!isMobile && <th style={th}>{tx('Ville')}</th>}
              </tr></thead>
              <tbody>
                {data.orders.map((o) => {
                  const s = statusLabel(o.status)
                  return (
                    <tr key={o.id} className="admin-row" style={{ borderBottom: '1px solid var(--separator)' }}>
                      <td style={td}><Link href={`/orders/${o.id}`} style={{ color: 'var(--brand)', textDecoration: 'none', fontWeight: 600 }}>{date(o.created_at)}</Link></td>
                      <td style={{ ...td, whiteSpace: 'normal', minWidth: 140 }}>{o.product || '-'}</td>
                      <td style={td}>
                        <span style={{ display: 'inline-block', padding: '3px 9px', borderRadius: 999, fontSize: 11.5, fontWeight: 650, background: s.bg, color: s.color }}>{s.label}</span>
                        {o.cancellation_reason && <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3, whiteSpace: 'normal' }}>{o.cancellation_reason}</div>}
                      </td>
                      <td style={{ ...td, textAlign: 'end' }}>{dh(o.total)}</td>
                      {!isMobile && <td style={td}>{o.city || '-'}</td>}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>

        {data.feedback.length > 0 && (
          <section>
            <h2 style={{ fontSize: 15, fontWeight: 700, margin: '4px 0 10px' }}>{tx('Ce qu’il a écrit')}</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {data.feedback.map((f, i) => (
                <div key={i} style={{ ...card, padding: '12px 14px' }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
                    {f.rating != null && <span style={{ color: '#F59E0B', fontWeight: 700 }}>{'★'.repeat(Math.max(0, Math.min(5, Math.round(f.rating))))}</span>}
                    {f.product && <span>{f.product}</span>}
                    <span style={{ marginInlineStart: 'auto' }}>{date(f.at)}</span>
                  </div>
                  {f.comment && <div style={{ fontSize: 13.5, marginTop: 6, color: 'var(--text)' }}>{f.comment}</div>}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
