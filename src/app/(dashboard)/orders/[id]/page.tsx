'use client'
import { displayOrderRef } from '@/lib/order-ref'
import { orderNote } from '@/lib/order-view'

import { authFetch } from '@/lib/api-fetch'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import PageHeader from '@/components/layout/PageHeader'
import { useParams, useRouter } from 'next/navigation'
import { useIsMobile } from '@/hooks/useIsMobile'
import { API_BASE } from '@/lib/auth-client'
import ShipPanel from '@/components/orders/ShipPanel'
import ManualConfirm from '@/components/billing/ManualConfirm'
import TrackingShare from '@/components/billing/TrackingShare'
import OrderBillingLog from '@/components/billing/OrderBillingLog'
import { useBilling } from '@/components/billing/useBilling'
import { canDecide } from '@/lib/billing'
import CarrierInfo from '@/components/orders/CarrierInfo'
import ChangeRequestPanel from '@/components/orders/ChangeRequestPanel'
import { OrderArchivePanel, type ApplyPatch } from '@/components/orders/OrderActions'
import { archiveReady } from '@/lib/order-archive'
import { AWAITING_MERCHANT_CHANGE, SOURCE_LABEL } from '@/lib/order-change-api'
import { shipFailed, SHIPPABLE_STATUSES, carrierName, carrierTracked } from '@/lib/shipping-api'
import {
  Layers, ArrowLeft, User, Phone, Package, PackageCheck, Truck, Store, ShoppingBag,
  ExternalLink, Route, Inbox, MessageCircle, CheckCircle2, Bike, Warehouse,
  Home, XCircle, RotateCcw, Clock, AlertTriangle, Flag, NotebookPen,
} from 'lucide-react'

import { tx } from '@/lib/i18n'
import { couponsApi } from '@/lib/coupons-api'
import type { OrderCoupon } from '@/lib/coupons'
import { fmtDateTime } from '@/lib/tz'
import { sessionUser } from '@/lib/session-user'
import { ProductThumb } from '@/components/ui/ProductThumb'
import { useOrderImages } from '@/lib/use-order-images'
import { groupByPack, itemPack } from '@/lib/store-packs'
const OLIVE = 'var(--brand)'
/** Confirmed and later: the customer can follow the parcel. */
const TRACKING_SHARE_STATUSES = ['confirmed', 'in_delivery', 'awaiting_delivery_check', 'needs_merchant_confirm', 'delivery_issue', 'delivered']

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  confirmed: { label: 'Confirmée',   color: 'var(--success)',     bg: 'color-mix(in srgb, var(--success) 15%, transparent)' },
  pending:   { label: 'En attente',  color: 'var(--warning)',     bg: 'color-mix(in srgb, var(--warning) 15%, transparent)' },
  awaiting_manual_confirm: { label: 'À confirmer', color: 'var(--warning)', bg: 'color-mix(in srgb, var(--warning) 15%, transparent)' },
  unreachable: { label: 'Injoignable', color: 'var(--destructive)', bg: 'color-mix(in srgb, var(--destructive) 12%, transparent)' },
  postponed: { label: 'Reporté', color: '#6366F1', bg: 'rgba(99,102,241,0.12)' },
  awaiting_ai_balance: { label: 'En attente — solde IA', color: 'var(--warning)', bg: 'color-mix(in srgb, var(--warning) 15%, transparent)' },
  canceled:  { label: 'Annulée',     color: 'var(--destructive)', bg: 'color-mix(in srgb, var(--destructive) 15%, transparent)' },
  cancelled: { label: 'Annulée',     color: 'var(--destructive)', bg: 'color-mix(in srgb, var(--destructive) 15%, transparent)' },
  delivered: { label: 'Livrée',      color: 'var(--brand)',       bg: 'color-mix(in srgb, var(--brand) 15%, transparent)' },
  returned:  { label: 'Retournée',   color: 'var(--chart-2)',     bg: 'color-mix(in srgb, var(--chart-2) 15%, transparent)' },
  needs_merchant_confirm: { label: 'À confirmer', color: 'var(--warning)', bg: 'color-mix(in srgb, var(--warning) 15%, transparent)' },
  // Customer said yes; Sellio is confirming the exact city/address with them on WhatsApp.
  awaiting_upsell: { label: 'Offre proposée', color: '#8B5CF6', bg: 'rgba(139,92,246,0.12)' },
  awaiting_shipping_info: { label: 'Adresse en vérification', color: '#3B82F6', bg: 'rgba(59,130,246,0.12)' },
  [AWAITING_MERCHANT_CHANGE]: { label: 'Modification à valider', color: 'var(--warning)', bg: 'color-mix(in srgb, var(--warning) 20%, transparent)' },
}

function deliveryStatusToStep(ds: string | null): number {
  if (!ds) return -1
  const s = ds.toLowerCase()
  if (/waiting|en attente|nouveau|pending/.test(s))           return 2
  if (/taken|pris en charge|pickup|collecté|ramassé/.test(s)) return 3
  if (/hub|transit|entrepôt|centre/.test(s))                  return 4
  if (/out.for|sortie|en livraison|en cours/.test(s))         return 5
  if (/delivered|livré(?!e\s+retour)|remis/.test(s))          return 6
  if (/failed|echec|tentative/.test(s))                       return 5
  if (/return|retour|renvoi/.test(s))                         return 7
  return -1
}

function buildTimeline(order: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const isCanceled = order.status === 'canceled' || order.status === 'cancelled'
  const isReturned = !!order.returned_at
  const deliveryStep = deliveryStatusToStep(order.delivery_status)

  const steps = [
    { id: 'received',  Icon: Inbox,         label: tx("Commande reçue"), sublabel: tx("Nouvelle commande enregistrée"), date: order.created_at, done: true, active: false },
    { id: 'whatsapp',  Icon: MessageCircle, label: tx("Message WhatsApp envoyé"), sublabel: tx("En attente de confirmation client"), date: null, done: order.status !== 'pending', active: order.status === 'pending' },
    { id: 'confirmed', Icon: CheckCircle2,  label: tx("Confirmée par le client"), sublabel: tx("Client a confirmé la commande"), date: order.confirmed_at, done: !!order.confirmed_at || order.status === 'delivered', active: false },
    { id: 'pickup',    Icon: PackageCheck,  label: tx("Prise en charge par le livreur"), sublabel: tx("Remise à {0}", [order.delivery_provider ?? 'transporteur']), date: null, done: deliveryStep >= 3 || order.status === 'delivered', active: deliveryStep === 2 },
    { id: 'hub',       Icon: Warehouse,     label: tx("Arrivée en hub / en transit"), sublabel: tx("Traitement dans l'entrepôt du transporteur"), date: null, done: deliveryStep >= 4 || order.status === 'delivered', active: deliveryStep === 3 },
    { id: 'outfordelivery', Icon: Bike,     label: tx("En cours de livraison"), sublabel: tx("Livreur en route vers le client"), date: order.out_for_delivery_at, done: !!order.out_for_delivery_at || order.status === 'delivered', active: deliveryStep === 5 && order.status !== 'delivered' },
    { id: 'delivered', Icon: Home,          label: tx("Livrée au client"), sublabel: tx("Commande remise avec succès"), date: order.delivered_at, done: order.status === 'delivered', active: false },
  ]

  if (isCanceled) {
    const cancelIdx = steps.findIndex(s => s.id === 'confirmed')
    steps.splice(cancelIdx, steps.length - cancelIdx, {
      id: 'canceled', Icon: XCircle, label: tx("Annulée"),
      sublabel: tx("Commande annulée"),
      date: order.cancelled_at ?? order.canceled_at, done: true, active: false,
    })
  }

  if (isReturned) {
    steps.push({
      id: 'returned', Icon: RotateCcw, label: tx("Retournée"),
      sublabel: order.returned_reason ?? 'Retour au vendeur',
      date: order.returned_at, done: true, active: false,
    })
  }

  return steps
}

function parseItems(items: any): any[] { // eslint-disable-line @typescript-eslint/no-explicit-any
  if (Array.isArray(items)) return items
  if (typeof items === 'string') { try { return JSON.parse(items) } catch { return [] } }
  return []
}

function fmtDate(d: string | null) {
  if (!d) return null
  return fmtDateTime(d, {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

export default function OrderDetailPage() {
  const { id } = useParams()
  const isMobile = useIsMobile()
  const router  = useRouter()
  const supabase = createClient()
  const [order,   setOrder]   = useState<any>(null) // eslint-disable-line @typescript-eslint/no-explicit-any
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [tenantId, setTenantId] = useState<string | null>(null)
  // The product photo of each line (store photo; none for Shopify orders).
  const photos = useOrderImages(order?.id ? [String(order.id)] : [])
  const { modular } = useBilling()

  // Only for « À valider » (J+7, customer never answered the J+4 question): the merchant settles it,
  // which charges (Livré) or refunds (Retourné). Every other status is driven by the carrier API or the J+4 flow.
  async function deliveryAction(action: 'delivered' | 'returned' | 'refused') {
    const labels: Record<string, string> = { delivered: 'Livré', returned: 'Retourné', refused: 'Refusé' }
    if (!confirm(tx("Confirmer: {0} ?", [labels[action]]))) return
    setActionLoading(action)
    try {
      const { data: { user } } = await sessionUser(supabase)
      if (!user) return
      const res = await authFetch(`${API_BASE}/api/orders/${user.id}/${id}/delivery-action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action }),
      })
      const json = await res.json()
      if (json.success) { await fetchOrder() }
      else { alert('Erreur: ' + (json.error?.message ?? 'inconnue')) }
    } catch (e) {
      alert(tx("Erreur réseau"))
    } finally {
      setActionLoading(null)
    }
  }

  useEffect(() => { fetchOrder() }, [id])

  async function fetchOrder() {
    const { data: { user } } = await sessionUser(supabase)
    if (!user) return
    setTenantId(user.id)
    const { data: o } = await supabase
      .from('orders').select('*')
      .eq('id', id).eq('tenant_id', user.id).single()
    // A deleted order (orders.deleted_at) is gone for the merchant: « Introuvable », like any unknown id.
    setOrder(o && !o.deleted_at ? o : null)
    setLoading(false)
  }

  if (loading) return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <PageHeader title={tx("Détail commande")} />
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>{tx("Chargement...")}</div>
    </div>
  )

  if (!order) return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <PageHeader title={tx("Introuvable")} />
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <button onClick={() => router.push('/orders')} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 20px', borderRadius: 10, background: OLIVE, color: '#fff', border: 'none', cursor: 'pointer' }}><ArrowLeft size={15} /> {tx("Retour")}</button>
      </div>
    </div>
  )

  const applyPatch: ApplyPatch = (ids, patch) => setOrder((o: any) => (o && ids.includes(o.id) ? { ...o, ...patch } : o)) // eslint-disable-line @typescript-eslint/no-explicit-any
  const s        = STATUS_CONFIG[order.status] ?? STATUS_CONFIG['pending']
  // An order created under the modular billing keeps its buttons even if the flag is turned off again (rollback).
  const billedModular = !!modular || order.billing_model === 'modular'
  const timeline = buildTimeline(order)
  const items    = parseItems(order.items)
  // Delivery fee frozen on a Sellio store order (API: orders.shipping_fee / shipping_quote); other sources have none.
  const quote = (() => { try { const q = typeof order.shipping_quote === 'string' ? JSON.parse(order.shipping_quote) : order.shipping_quote; return q && typeof q === 'object' ? q : null } catch { return null } })()
  const fee: number | null = order.source === 'sellio_store' && order.shipping_fee != null && Number.isFinite(Number(order.shipping_fee)) ? Number(order.shipping_fee) : null
  const feeFree = fee === 0 && quote?.configured === true
  // A number the customer asked to be called on (their WhatsApp number stays the same).
  const deliveryPhone = (() => { try { const a = typeof order.shipping_address === 'string' ? JSON.parse(order.shipping_address) : order.shipping_address; return a?.delivery_phone ?? null } catch { return null } })()

  const addr = (() => { try { const a = typeof order.shipping_address === 'string' ? JSON.parse(order.shipping_address) : order.shipping_address; return a && typeof a === 'object' ? a : null } catch { return null } })()
  const city: string = addr?.city_canonical ?? addr?.city ?? ''
  const address: string = addr?.address ?? addr?.address1 ?? (typeof order.shipping_address === 'string' && !addr ? order.shipping_address : '')
  // The buyer's « Note pour le livreur » (Sellio store form); it also goes to the carrier with the parcel.
  const note = orderNote(order)
  const phone: string = order.customer_phone ?? ''
  const telHref = (p: string) => `tel:${p.replace(/[^\d+]/g, '')}`
  const waHref = (p: string) => `https://wa.me/${p.replace(/\D/g, '').replace(/^0/, '212')}`
  const linkBtn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, height: 32, padding: '0 12px', borderRadius: 9, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', fontSize: 12.5, fontWeight: 600, textDecoration: 'none', whiteSpace: 'nowrap' }
  const cardBox: React.CSSProperties = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 16, padding: isMobile ? 16 : 20 }
  const fieldLabel: React.CSSProperties = { fontSize: 11, color: 'var(--text-muted)', marginBottom: 3, textTransform: 'uppercase', letterSpacing: '0.05em' }
  const sectionTitle = (Icon: typeof User, text: string) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, fontWeight: 700, color: 'var(--text)', marginBottom: 14 }}><Icon size={15} strokeWidth={2.2} color="var(--brand)" /> {text}</div>
  )
  const hasDeliveryInfo = !!(order.tracking_url || order.livreur_phone || order.delivery_provider || order.delivery_conflict
    || ['confirmed','awaiting_delivery_check','delivery_issue','pending','sent','in_delivery','needs_merchant_confirm'].includes(order.status))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <PageHeader
        title={tx("Commande #{0}", [displayOrderRef(order.external_id, order.id)])}
        subtitle={[fmtDate(order.created_at), order.source ? tx(SOURCE_LABEL[order.source] ?? order.source) : null].filter(Boolean).join(' · ')}
        end={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ padding: '6px 14px', borderRadius: 8, fontSize: 13, fontWeight: 700, background: s.bg, color: s.color }}>{tx(s.label)}</span>
            <button onClick={() => router.push('/orders')} style={{ ...linkBtn, height: 34, color: 'var(--text-muted)', cursor: 'pointer' }}>
              <ArrowLeft size={14} className="rtl:rotate-180" /> {tx("Retour aux commandes")}
            </button>
          </div>
        }
      />
      <div style={{ flex: 1, overflow: 'auto', padding: isMobile ? 12 : '16px 24px 32px' }}>
        {/* Desktop: customer + order on the left, actions on the right, the rest under them.
            Phone: customer, then actions, then the rest. */}
        <div style={{
          display: 'grid', gap: 16, alignItems: 'start',
          gridTemplateColumns: isMobile ? '1fr' : 'minmax(0, 1fr) 360px',
          gridTemplateAreas: isMobile ? '"client" "side" "rest"' : '"client side" "rest side"',
          gridTemplateRows: isMobile ? undefined : 'auto 1fr',
        }}>

          {/* ── Who ordered what ── */}
          <section style={{ ...cardBox, gridArea: 'client' }} aria-label={tx("Client et commande")}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 19, fontWeight: 750, color: 'var(--text)' }}>
                  <User size={18} strokeWidth={2.2} color="var(--brand)" /> {order.customer_name || tx("Client")}
                </div>
                {phone && <div dir="ltr" style={{ fontSize: 14, color: 'var(--text)', marginTop: 4, fontWeight: 600, textAlign: 'start' }}>{phone}</div>}
                {deliveryPhone && <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>{tx("Téléphone de livraison")} : <span dir="ltr">{deliveryPhone}</span></div>}
              </div>
              {phone && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <a href={telHref(deliveryPhone || phone)} style={linkBtn} data-press><Phone size={14} /> {tx("Appeler")}</a>
                  <a href={waHref(phone)} target="_blank" rel="noopener noreferrer" style={linkBtn} data-press><MessageCircle size={14} /> {tx("WhatsApp")}</a>
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'minmax(120px, 1fr) minmax(0, 2fr)', gap: 10, marginTop: 14 }}>
              <div style={{ padding: '10px 12px', background: 'var(--bg)', borderRadius: 10 }}>
                <div style={fieldLabel}>{tx("Ville")}</div>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>{city || '—'}</div>
              </div>
              <div style={{ padding: '10px 12px', background: 'var(--bg)', borderRadius: 10 }}>
                <div style={fieldLabel}>{tx("Adresse")}</div>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>{address || '—'}</div>
              </div>
              {note && (
                <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 9, alignItems: 'flex-start', padding: '10px 12px', borderRadius: 10,
                  background: 'rgba(245,158,11,0.10)', border: '1px solid rgba(245,158,11,0.35)' }}>
                  <NotebookPen size={16} strokeWidth={2.2} color="#D97706" style={{ flexShrink: 0, marginTop: 2 }} aria-hidden />
                  <div style={{ minWidth: 0 }}>
                    <div style={fieldLabel}>{tx("Note pour le livreur")}</div>
                    <div dir="auto" style={{ fontSize: 13.5, fontWeight: 600, overflowWrap: 'anywhere' }}>{note}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3 }}>{tx("Transmise au transporteur quand Sellio lui envoie la commande")}</div>
                  </div>
                </div>
              )}
            </div>

            <div style={{ marginTop: 18 }}>
              {sectionTitle(Package, tx("Produits commandés"))}
              {items.length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>—</div>
              ) : (
              <div>
                {groupByPack(items, (x) => itemPack(x)?.ref).map((g, k) => {
                  const pack = g.pack ? itemPack(g.items[0].item) : null
                  return (
                    <div key={k} style={pack ? { margin: '10px 0', padding: '0 12px', border: '1px solid var(--border)', borderRadius: 12 } : undefined}>
                      {pack && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 0', borderBottom: '1px solid var(--border)', fontSize: 13, fontWeight: 700 }}>
                          <Layers size={15} style={{ color: 'var(--brand)', flexShrink: 0 }} />
                          <span style={{ flex: 1, minWidth: 0 }}>{pack.name}</span>
                          <span>x{pack.quantity}</span>
                          <span style={{ color: OLIVE }}>{pack.price} {tx("MAD")}</span>
                        </div>
                      )}
                      {g.items.map(({ item, index: i }, at) => (
                        <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: (pack ? at < g.items.length - 1 : i < items.length - 1) ? '1px solid var(--border)' : 'none' }}>
                          <ProductThumb src={photos[String(order.id)]?.items[i]} size="lg" alt={item.productName ?? item.title ?? item.name ?? ''} />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 13, fontWeight: 600 }}>{item.productName ?? item.title ?? item.name ?? '—'}</div>
                            {(item.variantName ?? item.variant) && <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{tx("Variante:")} {item.variantName ?? item.variant}</div>}
                          </div>
                          <div style={{ textAlign: 'end', flexShrink: 0 }}>
                            <div style={{ fontSize: 13, color: 'var(--text)', fontWeight: 700 }}>x{item.quantity ?? 1}</div>
                            {pack ? <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{tx('Inclus dans le pack')}</div>
                              : <div style={{ fontSize: 13, color: OLIVE, fontWeight: 700 }}>{item.unitPrice ?? item.price} {tx("MAD")}</div>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                })}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
                  {fee !== null && (
                    <>
                      <OrderCouponLine orderId={order.id} />
                      <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>{tx("Sous-total")} : {(Number(order.total_price) - fee).toLocaleString()} {tx("MAD")}</div>
                      <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>{tx("Livraison")} : {fee > 0 ? `${fee.toLocaleString()} ${tx("MAD")}` : feeFree ? tx("Gratuite") : '—'}</div>
                    </>
                  )}
                  <div style={{ fontSize: 15, fontWeight: 800, color: OLIVE }}>{tx("Total:")} {Number(order.total_price).toLocaleString()} {tx("MAD")}</div>
                </div>
              </div>
              )}
              {items.length === 0 && order.total_price != null && (
                <div style={{ fontSize: 15, fontWeight: 800, color: OLIVE, textAlign: 'end', marginTop: 8 }}>{tx("Total:")} {Number(order.total_price).toLocaleString()} {tx("MAD")}</div>
              )}
            </div>
          </section>

          {/* ── What to do now ── */}
          <aside style={{ gridArea: 'side', display: 'flex', flexDirection: 'column', gap: 16, position: isMobile ? undefined : 'sticky', top: 0 }}>
            {shipFailed(order) && (
              <div style={{ padding: '10px 14px', borderRadius: 12, fontSize: 13, fontWeight: 700, background: 'color-mix(in srgb, var(--destructive) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--destructive) 30%, transparent)', color: 'var(--destructive)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <AlertTriangle size={15} strokeWidth={1.8} />{tx("Non envoyée au transporteur")}
              </div>
            )}
            {tenantId && billedModular && canDecide(order.status) && order.source !== 'test' && (
              <ManualConfirm tenantId={tenantId} order={order} onDone={fetchOrder} />
            )}
            {tenantId && SHIPPABLE_STATUSES.includes(order.status) && !order.delivery_tracking_code && !order.carrier_code_pending && (
              <div style={cardBox}><ShipPanel tenantId={tenantId} order={order} onShipped={fetchOrder} /></div>
            )}
            {/* Modular billing: Sellio's number writes only to AI-confirmed orders' customers; the merchant sends the others the link. */}
            {tenantId && billedModular && order.confirm_channel !== 'ai' && TRACKING_SHARE_STATUSES.includes(order.status) && (
              <div style={cardBox}>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>{tx('Lien de suivi pour le client')}</div>
                <TrackingShare tenantId={tenantId} orderId={order.id} />
              </div>
            )}
            {hasDeliveryInfo && (
              <div style={cardBox}>
                {order.delivery_conflict && (
                  <div style={{ marginBottom: 16, padding: 14, borderRadius: 12, background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)' }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--destructive)', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}><Flag size={15} strokeWidth={1.8} />{tx("Conflit détecté")}</div>
                    <div style={{ fontSize: 12, color: 'var(--destructive)' }}>
                      {tx("Le client a confirmé la réception, mais un statut \"retourné/refusé\" avait été déclaré. Vérifiez cette commande.")}
                    </div>
                  </div>
                )}
            {['confirmed','awaiting_delivery_check','delivery_issue','pending','sent','in_delivery','needs_merchant_confirm'].includes(order.status) && (
              <div style={{ marginBottom: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text)', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}><Package size={15} strokeWidth={1.8} />{tx("Statut de livraison")}</div>
                {order.out_for_delivery_at && order.status === 'in_delivery' && (() => {
                  const days = Math.floor((Date.now() - new Date(order.out_for_delivery_at).getTime()) / 86400000)
                  const late = days >= 5
                  return (
                    <div style={{ marginBottom: 10, padding: '8px 12px', borderRadius: 8, fontSize: 12, fontWeight: 600,
                      background: late ? 'rgba(239,68,68,0.12)' : 'rgba(59,130,246,0.1)',
                      color: late ? 'var(--destructive)' : '#3B82F6' }}>
                      <Truck size={14} strokeWidth={1.8} style={{ verticalAlign: -2, marginInlineEnd: 6 }} />{tx("Chez le courrier depuis")} {days === 0 ? tx("aujourd'hui") : tx("{0} jour{1}", [days, days > 1 ? 's' : ''])}{late ? <><AlertTriangle size={13} strokeWidth={1.8} style={{ verticalAlign: -2, marginInlineStart: 6 }} />{tx(" en retard")}</> : ''}
                    </div>
                  )
                })()}
                {carrierTracked(order) ? (
                  <div style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--bg)', border: '1px solid var(--border)', fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    {order.delivery_status && <div style={{ fontWeight: 700, color: 'var(--text)', marginBottom: 2 }}>{order.delivery_status}</div>}
                    {tx("Mis à jour automatiquement depuis")} {carrierName(order.delivery_provider)}.
                  </div>
                ) : order.status !== 'needs_merchant_confirm' ? (
                  <div style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--bg)', border: '1px solid var(--border)', fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    {tx("Statut mis à jour automatiquement : 4 jours après la confirmation (ou la remise au transporteur en envoi programmé/manuel), Sellio demande au client sur WhatsApp s'il a reçu sa commande. Sans réponse après 7 jours, la commande passe « À valider ».")}
                  </div>
                ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    {tx("Le client n'a pas répondu. Confirmez le statut de livraison.")}
                  </div>
                  <button onClick={() => deliveryAction('delivered')} disabled={actionLoading !== null}
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '11px 14px', borderRadius: 10, border: 'none', cursor: actionLoading ? 'wait' : 'pointer', background: 'var(--brand)', color: '#fff', fontSize: 13, fontWeight: 700, opacity: actionLoading && actionLoading !== 'delivered' ? 0.5 : 1 }}>
                    <Home size={15} strokeWidth={2.4} /> {actionLoading === 'delivered' ? '...' : tx("Livré")}
                  </button>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button onClick={() => deliveryAction('returned')} disabled={actionLoading !== null}
                      style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border)', cursor: actionLoading ? 'wait' : 'pointer', background: 'var(--card)', color: 'var(--chart-2)', fontSize: 12, fontWeight: 700, opacity: actionLoading && actionLoading !== 'returned' ? 0.5 : 1 }}>
                      <RotateCcw size={14} strokeWidth={2.4} /> {actionLoading === 'returned' ? '...' : tx("Retourné")}
                    </button>
                    <button onClick={() => deliveryAction('refused')} disabled={actionLoading !== null}
                      style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border)', cursor: actionLoading ? 'wait' : 'pointer', background: 'var(--card)', color: 'var(--destructive)', fontSize: 12, fontWeight: 700, opacity: actionLoading && actionLoading !== 'refused' ? 0.5 : 1 }}>
                      <XCircle size={14} strokeWidth={2.4} /> {actionLoading === 'refused' ? '...' : tx("Refusé")}
                    </button>
                  </div>
                </div>
                )}
              </div>
            )}
                {order.tracking_url && (
                  <a href={order.tracking_url} target="_blank" rel="noopener noreferrer" style={{
                    display: 'flex', alignItems: 'center', gap: 8, marginTop: 12,
                    padding: '10px 14px', borderRadius: 10,
                    background: 'color-mix(in srgb, var(--brand) 8%, transparent)', border: '1px solid color-mix(in srgb, var(--brand) 30%, transparent)',
                    color: OLIVE, textDecoration: 'none', fontSize: 13, fontWeight: 600,
                  }}>
                    <ExternalLink size={15} strokeWidth={2.2} /> {tx("Suivre la livraison")}
                  </a>
                )}
                <CarrierInfo order={order} />
                {order.livreur_phone && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 10, padding: '10px 14px', borderRadius: 10, background: 'color-mix(in srgb, var(--chart-2) 8%, transparent)', border: '1px solid color-mix(in srgb, var(--chart-2) 20%, transparent)', fontSize: 13, color: 'var(--chart-2)', fontWeight: 600 }}>
                    <Phone size={14} strokeWidth={2.2} /> {tx("Livreur:")} <span dir="ltr">{order.livreur_phone}</span>
                  </div>
                )}
              </div>
            )}
          </aside>

          {/* ── History, then the details nobody needs first ── */}
          <div style={{ gridArea: 'rest', display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
            {tenantId && order.status === AWAITING_MERCHANT_CHANGE && (
              <ChangeRequestPanel key={order.pending_modification?.requestedAt ?? order.id} tenantId={tenantId} order={order} items={items} onDecided={fetchOrder} />
            )}
            {billedModular && <OrderBillingLog orderId={order.id} part="calls" refreshKey={`${order.status}:${order.call_attempts ?? 0}`} />}

            <section style={cardBox}>
              {sectionTitle(Route, tx("Suivi de commande"))}
            <div style={{ position: 'relative' }}>
              <div style={{ position: 'absolute', left: 18, top: 0, bottom: 0, width: 2, background: 'var(--border)', zIndex: 0 }} />

              {timeline.map((step, i) => {
                const StepIcon = step.Icon
                return (
                  <div key={step.id} style={{ display: 'flex', gap: 16, marginBottom: i < timeline.length - 1 ? 24 : 0, position: 'relative', zIndex: 1 }}>
                    <div style={{
                      width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      background: step.done ? 'color-mix(in srgb, var(--brand) 15%, transparent)' : step.active ? 'color-mix(in srgb, var(--warning) 15%, transparent)' : 'var(--bg)',
                      border: step.done ? '2px solid color-mix(in srgb, var(--brand) 50%, transparent)' : step.active ? '2px solid color-mix(in srgb, var(--warning) 50%, transparent)' : '2px solid var(--border)',
                      color: step.done ? 'var(--brand)' : step.active ? 'var(--warning)' : 'var(--text-muted)',
                      opacity: !step.done && !step.active ? 0.5 : 1,
                    }}>
                      {step.active ? <Clock size={16} strokeWidth={2.2} /> : <StepIcon size={16} strokeWidth={2.2} />}
                    </div>

                    <div style={{ paddingTop: 4, opacity: !step.done && !step.active ? 0.45 : 1 }}>
                      <div style={{ fontSize: 13, fontWeight: step.done || step.active ? 600 : 400, color: step.done ? 'var(--text)' : step.active ? 'var(--warning)' : 'var(--text-muted)' }}>
                        {step.label}
                        {step.active && (
                          <span style={{ marginLeft: 8, fontSize: 10, padding: '2px 6px', borderRadius: 4, background: 'color-mix(in srgb, var(--warning) 15%, transparent)', color: 'var(--warning)', fontWeight: 700 }}>{tx("EN COURS")}</span>
                        )}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{step.sublabel}</div>
                      {step.date && <div style={{ fontSize: 10, color: OLIVE, marginTop: 3, fontWeight: 600 }}>{fmtDate(step.date)}</div>}
                    </div>
                  </div>
                )
              })}
            </div>
            </section>

            {billedModular && <OrderBillingLog orderId={order.id} part="fees" refreshKey={`${order.status}:${order.call_attempts ?? 0}`} />}

            <section style={cardBox} aria-label={tx("Détails de la commande")}>
              {sectionTitle(Inbox, tx("Détails de la commande"))}
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 16, fontWeight: 800, color: OLIVE }}>#{displayOrderRef(order.external_id, order.id)}</span>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{fmtDate(order.created_at)}</span>
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
                {order.source && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 10px', borderRadius: 5, fontSize: 11, fontWeight: 600, background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}>
                    {order.source === 'shopify' ? <ShoppingBag size={12} strokeWidth={2.2} /> : <Store size={12} strokeWidth={2.2} />} {tx(SOURCE_LABEL[order.source] ?? order.source)}
                  </span>
                )}
                {order.delivery_provider && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 10px', borderRadius: 5, fontSize: 11, fontWeight: 600, background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}>
                    <Truck size={12} strokeWidth={2.2} /> {carrierName(order.delivery_provider)}
                  </span>
                )}
                {order.delivery_tracking_code && (
                  <span title={tx("Numéro de suivi")} style={{ padding: '3px 10px', borderRadius: 5, fontSize: 11, fontWeight: 700, fontFamily: 'ui-monospace, monospace', background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }}>
                    {order.delivery_tracking_code}
                  </span>
                )}
                {order.delivery_status && !shipFailed(order) && (
                  <span style={{ padding: '3px 10px', borderRadius: 5, fontSize: 11, fontWeight: 600, background: 'color-mix(in srgb, var(--brand) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--brand) 30%, transparent)', color: OLIVE }}>
                    {order.delivery_status}
                  </span>
                )}
                {shipFailed(order) && (
                  <span style={{ padding: '3px 10px', borderRadius: 5, fontSize: 11, fontWeight: 700, background: 'color-mix(in srgb, var(--destructive) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--destructive) 30%, transparent)', color: 'var(--destructive)' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><AlertTriangle size={13} strokeWidth={1.8} />{tx("Non envoyée au transporteur")}</span>
                  </span>
                )}
              </div>

              {/* Archive / delete with undo, once docs/sql/2026-12-18-orders-archive.sql has run. */}
              {archiveReady(order) && (
                <OrderArchivePanel order={order} apply={applyPatch} onDeleted={() => router.push('/orders')} />
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Promo code of a Sellio store order (GET /api/coupons/order/:id): nothing shown without one or if it can't be read. */
function OrderCouponLine({ orderId }: { orderId: string }) {
  const [c, setC] = useState<OrderCoupon | null>(null)
  useEffect(() => {
    let off = false
    couponsApi.ofOrder(orderId).then((r) => { if (!off) setC(r.coupon) }, () => { /* no line */ })
    return () => { off = true }
  }, [orderId])
  if (!c) return null
  const what = c.discount > 0
    ? tx("Code promo {0} : -{1} MAD (déjà déduit)", [c.code, c.discount.toLocaleString()])
    : c.freeShipping ? tx("Code promo {0} : livraison offerte", [c.code]) : tx("Code promo {0}", [c.code])
  return (
    <div style={{ fontSize: 13, color: 'var(--success)', fontWeight: 600 }}>
      {what}{c.givenBack ? ` · ${tx("utilisation rendue au code")}` : ''}
    </div>
  )
}
