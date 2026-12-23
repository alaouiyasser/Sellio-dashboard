'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Search, AlertTriangle, ChevronLeft, ChevronRight, MessageCircle, Phone, Archive, NotebookPen } from 'lucide-react'
import { toast } from 'sonner'
import { useIsMobile } from '@/hooks/useIsMobile'
import { waLink } from '@/lib/storefront'
import { shipFailed } from '@/lib/shipping-api'
import { createClient } from '@/lib/supabase'
import PageHeader from '@/components/layout/PageHeader'
import { useLang } from '@/components/layout/LanguageProvider'
import CarrierExportImport from '@/components/orders/CarrierExportImport'
import ShipAllBar, { unsentSentence } from '@/components/orders/ShipAllBar'
import { unsentExplain, waitingToShip, type ShipPending } from '@/lib/unsent'
import StartChecklist from '@/components/onboarding/StartChecklist'
import { BulkBar, ConfirmDeleteDialog, archiveWithUndo, deleteWithUndo, type ApplyPatch } from '@/components/orders/OrderActions'
import PeriodFilter from '@/components/common/PeriodFilter'
import { usePagePeriod } from '@/hooks/usePagePeriod'
import { orderCity, orderNote, statusLabel, groupOf, customerName, productsLine, STATUS_GROUPS, byRecall } from '@/lib/order-view'
import { presetPeriod, ordersInPeriod, TEST_SOURCE, type Period } from '@/lib/period'
import { tx, intlLocale } from '@/lib/i18n'
import { fmtDate, fmtTime, fmtDateTime } from '@/lib/tz'
import { displayOrderRef, orderRefMatches } from '@/lib/order-ref'
import { MAX_BULK, archiveReady, isArchived, isDeleted, keepSelected, ordersOfView, pageSelection, patchRows, splitDeletable, type OrdersView } from '@/lib/order-archive'
import { sessionUser } from '@/lib/session-user'
import { ProductThumb } from '@/components/ui/ProductThumb'
import { useOrderImages } from '@/lib/use-order-images'

const PER_PAGE = 20
const GROUPS: { key: string; label: () => string }[] = [
  { key: 'all', label: () => tx('Toutes') },
  { key: 'to_call', label: () => tx('À appeler') },
  { key: 'pending', label: () => tx('En attente') },
  { key: 'confirmed', label: () => tx('Confirmées') },
  { key: 'shipping', label: () => tx('En livraison') },
  { key: 'delivered', label: () => tx('Livrées') },
  { key: 'returned', label: () => tx('Retournées') },
  { key: 'cancelled', label: () => tx('Annulées') },
  { key: 'blocked', label: () => tx('Bloquées') },
]

/** Search box: name, phone (3+ digits), products, city, order number. */
function matchesSearch(o: any, q: string): boolean { // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!q) return true
  const digits = q.replace(/\D/g, '')
  return customerName(o).toLowerCase().includes(q)
    || (digits.length >= 3 && String(o.customer_phone ?? '').replace(/\D/g, '').includes(digits))
    || productsLine(o).toLowerCase().includes(q)
    || orderCity(o).toLowerCase().includes(q)
    || orderRefMatches(o, q)
}

export default function OrdersPage() {
  const supabase = createClient()
  const { t, locale } = useLang()
  const isMobile = useIsMobile()
  const [orders, setOrders] = useState<any[]>([]) // eslint-disable-line @typescript-eslint/no-explicit-any
  const [alerts, setAlerts] = useState<any[]>([]) // eslint-disable-line @typescript-eslint/no-explicit-any
  // Elite tracking is webhook-only: parcels with no news for 72 h, or whose code was not read (own query: new columns).
  const [carrierWatch, setCarrierWatch] = useState<any[]>([]) // eslint-disable-line @typescript-eslint/no-explicit-any
  const [shipPending, setShipPending] = useState<ShipPending | null>(null)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  // Tableau de bord « À faire maintenant » opens /orders?group=<status group> (to_call, pending, confirmed, shipping).
  const urlGroup = useSearchParams().get('group')
  const [group, setGroup] = useState(() => (urlGroup && Object.hasOwn(STATUS_GROUPS, urlGroup) ? urlGroup : 'all'))
  const [period, setPeriod, periodReady] = usePagePeriod('orders')
  const [page, setPage] = useState(1)
  const [tenantId, setTenantId] = useState<string | null>(null)
  const [loadTick, setLoadTick] = useState(0)
  const [shipErrorOnly, setShipErrorOnly] = useState(false)
  // Archive / delete (docs/sql/2026-12-18-orders-archive.sql): « Archivées » view, selection, bulk actions with undo.
  const [view, setView] = useState<OrdersView>('active')
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [busy, setBusy] = useState<'archive' | 'delete' | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const clearSelection = () => setSelected(new Set())

  // Global search in the top bar (AppShell) lands here as ?q=: it fills the search box.
  const urlQuery = useSearchParams().get('q') ?? ''
  const [appliedQuery, setAppliedQuery] = useState('')
  if (urlQuery !== appliedQuery) { setAppliedQuery(urlQuery); setSearch(urlQuery); setPage(1); setSelected(new Set()) }

  useEffect(() => {
    if (!periodReady) return
    fetchOrders(period)
    let channel: any = null // eslint-disable-line @typescript-eslint/no-explicit-any
    sessionUser(supabase).then(({ data: { user } }) => {
      if (!user) return
      channel = supabase.channel('orders-realtime')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `tenant_id=eq.${user.id}` }, () => { fetchOrders(period, true) })
        .subscribe()
    })
    return () => { if (channel) supabase.removeChannel(channel) }
  }, [period, periodReady])

  async function fetchOrders(p: Period, silent = false) {
    if (!silent) setLoading(true)
    const { data: { user } } = await sessionUser(supabase)
    if (!user) return
    setTenantId(user.id)
    // Orders to act on are shown whatever the period.
    const [rows, { data: todo }] = await Promise.all([
      ordersInPeriod(supabase, user.id, p, '*', { withTest: true }).catch(() => []),
      // '*': the manual confirmation columns (recall_at, call_attempts) exist only with the modular billing.
      supabase.from('orders').select('*')
        .eq('tenant_id', user.id).neq('source', TEST_SOURCE).in('status', ['needs_merchant_confirm', 'confirmed', 'awaiting_merchant_change', ...STATUS_GROUPS.to_call!]).order('created_at', { ascending: false }).limit(200),
    ])
    setOrders(rows)
    setAlerts(todo ?? [])
    supabase.from('orders').select('id, external_id, customer_name, customer_phone, delivery_provider, delivery_tracking_code, carrier_code_pending, carrier_silent_flagged_at')
      .eq('tenant_id', user.id).eq('delivery_provider', 'elite').in('status', ['confirmed', 'in_delivery'])
      .or('carrier_code_pending.eq.true,carrier_silent_flagged_at.not.is.null').limit(50)
      .then(({ data, error }) => setCarrierWatch(error ? [] : (data ?? [])))
    setLoadTick((n) => n + 1)
    setLoading(false)
  }

  // The SQL ran: rows carry archived_at / deleted_at. Before it, no new action shows and the list reads as before.
  const ready = useMemo(() => orders.some(archiveReady), [orders])
  // Deleted orders never show; archived ones only under « Archivées » (and in the « non envoyées » filter).
  const active = useMemo(() => ordersOfView(orders, 'active'), [orders])
  const archived = useMemo(() => ordersOfView(orders, 'archived'), [orders])
  const notDeleted = useMemo(() => orders.filter((o) => !isDeleted(o)), [orders])

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: active.length }
    for (const o of active) { const g = groupOf(o.status); c[g] = (c[g] ?? 0) + 1 }
    return c
  }, [active])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const base = shipErrorOnly ? notDeleted : view === 'archived' ? archived : active
    return base.filter((o) => {
      if (shipErrorOnly) { if (!shipFailed(o)) return false }
      else if (view === 'active' && group !== 'all' && !(STATUS_GROUPS[group] ?? []).includes(o.status)) return false
      return matchesSearch(o, q)
    })
  }, [active, archived, notDeleted, view, group, search, shipErrorOnly])

  // A search in the main list also tells how many archived orders match (the top bar search lands here).
  const archivedMatches = useMemo(() => {
    const q = search.trim().toLowerCase()
    return q && view === 'active' && !shipErrorOnly ? archived.filter((o) => matchesSearch(o, q)).length : 0
  }, [archived, search, view, shipErrorOnly])

  const paginated = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE)
  // Product photos of the orders on this page (one small request per page).
  const images = useOrderImages(paginated.map((o) => String(o.id)))
  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE))
  // After an archive or a delete the last page may be gone: show the last one left.
  if (page > totalPages) setPage(totalPages)

  // Selection: only ids of the current list count (a refresh or an action may have taken some out).
  const sel = useMemo(() => keepSelected(selected, filtered), [selected, filtered])
  const selectedRows = useMemo(() => filtered.filter((o) => sel.has(o.id)), [filtered, sel])
  const del = useMemo(() => splitDeletable(selectedRows), [selectedRows])
  const pageIds = paginated.map((o) => o.id as string)
  const pageSel = pageSelection(sel, pageIds)

  const tooMany = () => toast.info(tx('{0} commandes maximum par action', [MAX_BULK]))
  const toggle = (orderId: string) => {
    const next = new Set(sel)
    if (next.has(orderId)) next.delete(orderId)
    else if (next.size >= MAX_BULK) return tooMany()
    else next.add(orderId)
    setSelected(next)
  }
  const togglePage = () => {
    const next = new Set(sel)
    if (pageSel === 'all') for (const i of pageIds) next.delete(i)
    else for (const i of pageIds) { if (next.size >= MAX_BULK) { tooMany(); break } next.add(i) }
    setSelected(next)
  }
  const selectAll = () => setSelected(new Set(filtered.slice(0, MAX_BULK).map((o) => o.id as string)))

  const applyPatch: ApplyPatch = (ids, patch) => {
    setOrders((rows) => patchRows(rows, ids, patch))
    setAlerts((rows) => patchRows(rows, ids, patch))
  }
  async function bulkArchive() {
    setBusy('archive')
    if (await archiveWithUndo([...sel], view !== 'archived', applyPatch)) clearSelection()
    setBusy(null)
  }
  async function bulkDelete() {
    setBusy('delete')
    const done = await deleteWithUndo(del.deletable.map((o) => o.id as string), applyPatch)
    setBusy(null)
    if (done) { clearSelection(); setConfirmDelete(false) }
  }
  const showView = (v: OrdersView, g = group) => { setView(v); setGroup(g); setPage(1); clearSelection() }

  // Orders to act on stay in the banners even archived (archiving is a view); deleted ones never show.
  const todo = alerts.filter((o) => !isDeleted(o))
  const notShipped = todo.filter((o) => shipFailed(o))
  // Confirmed, still no parcel, and the merchant has to act (no carrier, manual mode for a day, late run): one by one.
  const why = unsentExplain(shipPending)
  const waiting = why && why.tone !== 'info' ? todo.filter(waitingToShip).sort((a, b) => String(a.confirmed_at ?? a.created_at).localeCompare(String(b.confirmed_at ?? b.created_at))) : []
  const needsConfirm = todo.filter((o) => o.status === 'needs_merchant_confirm')
  const toChange = todo.filter((o) => o.status === 'awaiting_merchant_change')
  const toCall = byRecall(todo.filter((o) => STATUS_GROUPS.to_call!.includes(o.status)))
  const th: React.CSSProperties = { padding: '11px 16px', textAlign: 'start', fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', whiteSpace: 'nowrap' }
  const td: React.CSSProperties = { padding: '12px 16px', fontSize: 13, color: 'var(--text)' }

  const banner = (tone: string, title: string, sub: string, list: any[], cta: string, extra: (o: any) => string) => ( // eslint-disable-line @typescript-eslint/no-explicit-any
    <div style={{ marginBottom: 16, background: `color-mix(in srgb, ${tone} 8%, transparent)`, border: `1px solid color-mix(in srgb, ${tone} 30%, transparent)`, borderRadius: 14, padding: 16 }}>
      <div style={{ fontSize: 14, fontWeight: 700, color: tone, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}><AlertTriangle size={16} strokeWidth={1.8} />{title}</div>
      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10 }}>{sub}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {list.slice(0, 8).map((o) => (
          <div key={o.id} onClick={() => window.location.href = `/orders/${o.id}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '9px 12px', background: 'var(--card)', borderRadius: 10, cursor: 'pointer', border: '1px solid var(--border)' }}>
            <div style={{ minWidth: 0, fontSize: 12.5 }}>
              <b style={{ color: 'var(--brand)' }}>#{displayOrderRef(o.external_id, o.id)}</b>
              <span style={{ color: 'var(--text)', marginInlineStart: 8 }}>{customerName(o) || o.customer_phone}</span>
              <span style={{ color: 'var(--text-muted)', marginInlineStart: 8 }}>{extra(o)}</span>
            </div>
            <span style={{ fontSize: 12, fontWeight: 600, color: tone, whiteSpace: 'nowrap' }}>{cta}</span>
          </div>
        ))}
      </div>
    </div>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <PageHeader title={t('orders.title')} subtitle={tx('{0} commandes sur la période', [notDeleted.length])} />
      <div style={{ flex: 1, overflow: 'auto', padding: isMobile ? 12 : 24 }}>
        <StartChecklist where="orders" />

        {tenantId && (
          <ShipAllBar tenantId={tenantId} refreshKey={loadTick} errorFilterOn={shipErrorOnly}
            onToggleErrorFilter={() => { setShipErrorOnly((v) => !v); setPage(1); clearSelection() }} onSent={() => fetchOrders(period, true)}
            onPending={setShipPending} />
        )}

        {toChange.length > 0 && banner('var(--warning)',
          toChange.length === 1 ? tx("1 modification demandée à valider") : tx("{0} modifications demandées à valider", [toChange.length]),
          tx("La commande attend votre décision : elle n'est ni confirmée ni expédiée."),
          toChange, tx("Traiter →"), () => '')}
        {notShipped.length > 0 && banner('var(--destructive)',
          notShipped.length === 1 ? tx("1 commande confirmée non envoyée au transporteur") : tx("{0} commandes confirmées non envoyées au transporteur", [notShipped.length]),
          tx("L'envoi automatique a échoué (ville, numéro…). Ouvrez la commande, corrigez puis « Renvoyer »."),
          notShipped, tx("Ouvrir →"), (o) => String(o.delivery_status ?? '').replace(/^Erreur envoi\s*/, ''))}
        {why && waiting.length > 0 && banner(why.tone === 'danger' ? 'var(--destructive)' : 'var(--warning)',
          waiting.length === 1 ? tx("1 commande confirmée pas encore envoyée") : tx("{0} commandes confirmées pas encore envoyées", [waiting.length]),
          unsentSentence(why),
          waiting, why.reason === 'no_carrier' ? tx("Voir →") : tx("Envoyer →"),
          (o) => tx('confirmée le {0}', [fmtDate(o.confirmed_at ?? o.created_at, { day: '2-digit', month: '2-digit' })]))}
        {carrierWatch.length > 0 && banner('var(--warning)',
          carrierWatch.length === 1 ? tx("1 colis Elite à vérifier") : tx("{0} colis Elite à vérifier", [carrierWatch.length]),
          tx("Elite n’a envoyé aucune nouvelle depuis 72 h, ou le code du colis n’a pas été reçu. Vérifiez dans votre espace Elite et que votre adresse de suivi y est bien collée (Livraison)."),
          carrierWatch, tx("Ouvrir →"), (o) => o.carrier_code_pending ? tx("Code du colis en attente") : tx("Sans nouvelles depuis 72 h"))}
        {toCall.length > 0 && banner('var(--warning)',
          toCall.length === 1 ? tx("1 commande à appeler") : tx("{0} commandes à appeler", [toCall.length]),
          tx("Sellio ne leur écrit pas : appelez le client, puis « Confirmer », « Annuler », « Injoignable » ou « Reporter » dans la commande."),
          toCall, tx("Appeler →"), (o) => [statusLabel(o.status, locale).label,
            o.recall_at ? tx('rappel {0}', [fmtDateTime(o.recall_at)]) : '',
            Number(o.call_attempts) > 0 ? tx('{0} appel(s)', [o.call_attempts]) : ''].filter(Boolean).join(' · '))}
        {needsConfirm.length > 0 && banner('var(--warning)',
          needsConfirm.length === 1 ? tx("1 commande à confirmer") : tx("{0} commandes à confirmer", [needsConfirm.length]),
          tx("Le client n'a pas répondu. Confirmez le statut de livraison (Livré / Retourné / Refusé)."),
          needsConfirm, tx("Confirmer →"), () => '')}

        <div style={{ marginBottom: 14 }}><PeriodFilter value={period} onChange={(p) => { setPeriod(p); setPage(1); clearSelection() }} /></div>

        <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ position: 'relative', minWidth: isMobile ? 0 : 260, flex: isMobile ? '1 1 100%' : '0 1 340px' }}>
            <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', insetInlineStart: 12, top: '50%', transform: 'translateY(-50%)' }} />
            <input placeholder={tx('Nom, téléphone, produit, ville, n° de commande')} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); clearSelection() }}
              style={{ padding: '9px 14px', paddingInlineStart: 36, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', fontSize: 13, outline: 'none', width: '100%' }} />
          </div>
          <div className="filters-row" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {GROUPS.map((g) => {
              const on = view === 'active' && group === g.key
              return (
                <button key={g.key} onClick={() => showView('active', g.key)} aria-pressed={on} style={{
                  padding: '7px 12px', borderRadius: 8, border: `1px solid ${on ? 'var(--brand)' : 'var(--border)'}`,
                  background: on ? 'var(--brand)' : 'var(--card)', color: on ? '#fff' : 'var(--text-muted)', fontSize: 12, fontWeight: 600, cursor: 'pointer',
                }}>{g.label()} <span style={{ opacity: 0.75, fontWeight: 500 }}>{counts[g.key] ?? 0}</span></button>
              )
            })}
            {ready && (() => {
              const on = view === 'archived'
              return (
                <button onClick={() => showView('archived')} aria-pressed={on} style={{
                  display: 'inline-flex', alignItems: 'center', gap: 5, padding: '7px 12px', borderRadius: 8, marginInlineStart: 4,
                  border: `1px dashed ${on ? 'var(--brand)' : 'var(--border)'}`, background: on ? 'var(--brand)' : 'var(--card)',
                  color: on ? '#fff' : 'var(--text-muted)', fontSize: 12, fontWeight: 600, cursor: 'pointer',
                }}><Archive size={13} />{tx('Archivées')} <span style={{ opacity: 0.75, fontWeight: 500 }}>{archived.length}</span></button>
              )
            })()}
          </div>
        </div>

        {view === 'archived' && !shipErrorOnly && (
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 12 }}>
            {tx('Les commandes archivées sont seulement rangées : elles comptent toujours dans vos statistiques, encaissements et factures, et Sellio continue de les suivre.')}
          </div>
        )}
        {archivedMatches > 0 && (
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <Archive size={13} />
            {archivedMatches === 1 ? tx('1 commande archivée correspond aussi à la recherche.') : tx('{0} commandes archivées correspondent aussi à la recherche.', [archivedMatches])}
            <button type="button" onClick={() => showView('archived')} style={{ background: 'none', border: 'none', padding: 0, color: 'var(--brand)', fontWeight: 600, cursor: 'pointer', fontSize: 12.5 }}>{tx('Voir les archives')}</button>
          </div>
        )}

        {ready && sel.size > 0 && (
          <BulkBar count={sel.size} total={Math.min(filtered.length, MAX_BULK)} view={shipErrorOnly ? 'active' : view} busy={busy}
            deletableCount={del.deletable.length} deleteReason={del.reason}
            onArchive={bulkArchive} onDelete={() => setConfirmDelete(true)} onSelectAll={selectAll} onClear={clearSelection} compact={isMobile} />
        )}
        {confirmDelete && del.deletable.length > 0 && (
          <ConfirmDeleteDialog count={del.deletable.length} keptCount={del.kept.length} keptReason={del.reason} busy={busy === 'delete'}
            onConfirm={bulkDelete} onClose={() => setConfirmDelete(false)} />
        )}

        <CarrierExportImport />

        <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 16, overflow: 'hidden' }}>
          {isMobile ? (
            // Phone: one card per order (no sideways scrolling), call and WhatsApp the client in one tap.
            <>
            {ready && !loading && paginated.length > 0 && (
              <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 10 }}>
                <SelectBox state={pageSel} onChange={togglePage} label={tx('Sélectionner les commandes de cette page')} />
                <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{tx('Sélectionner la page')}</span>
              </div>
            )}
            <div role="list">
              {loading ? (
                <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>{tx("Chargement...")}</div>
              ) : paginated.length === 0 ? (
                <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>{view === 'archived' && !shipErrorOnly ? tx('Aucune commande archivée sur cette période.') : tx("Aucune commande sur cette période.")}</div>
              ) : paginated.map((o, i) => <OrderCard key={o.id} o={o} image={images[o.id]?.image} locale={locale} first={i === 0}
                  selectable={ready} checked={sel.has(o.id)} onToggle={() => toggle(o.id)} />)}
            </div>
            </>
          ) : (
          <div className="table-scroll"><table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 760 }}>
            <thead>
              <tr style={{ background: 'var(--sidebar)' }}>
                {ready && <th style={{ ...th, width: 44, paddingInlineEnd: 0 }}><SelectBox state={pageSel} onChange={togglePage} label={tx('Sélectionner les commandes de cette page')} /></th>}
                <th style={th}>{tx('Commande')}</th><th style={th}>{tx('Client')}</th><th style={th}>{tx('Produit')}</th>
                <th style={th} className="hide-on-mobile">{t('table.city')}</th><th style={th}>{t('table.amount')}</th><th style={th}>{t('table.status')}</th>
                <th style={th} className="hide-on-mobile">{tx('Date')}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={ready ? 8 : 7} style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>{tx("Chargement...")}</td></tr>
              ) : paginated.length === 0 ? (
                <tr><td colSpan={ready ? 8 : 7} style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>{view === 'archived' && !shipErrorOnly ? tx('Aucune commande archivée sur cette période.') : tx("Aucune commande sur cette période.")}</td></tr>
              ) : paginated.map((o) => {
                const s = statusLabel(o.status, locale)
                const name = customerName(o)
                const checked = sel.has(o.id)
                return (
                  <tr key={o.id} style={{ borderTop: '1px solid var(--border)', cursor: 'pointer', background: checked ? 'color-mix(in srgb, var(--brand) 6%, transparent)' : undefined }} onClick={() => window.location.href = `/orders/${o.id}`}>
                    {ready && (
                      <td style={{ ...td, paddingInlineEnd: 0, width: 44 }} onClick={(e) => e.stopPropagation()}>
                        <SelectBox state={checked ? 'all' : 'none'} onChange={() => toggle(o.id)} label={tx('Sélectionner la commande {0}', [displayOrderRef(o.external_id, o.id)])} />
                      </td>
                    )}
                    <td style={{ ...td, fontSize: 12, color: 'var(--brand)', fontWeight: 600, whiteSpace: 'nowrap' }}>#{displayOrderRef(o.external_id, o.id)}{o.source === TEST_SOURCE && <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 6, background: 'var(--border)', color: 'var(--text-muted)' }}>{tx("Test")}</span>}{isArchived(o) && <ArchivedTag />}</td>
                    <td style={td}>
                      <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>{name || o.customer_phone || '—'}<NoteMark note={orderNote(o)} /></div>
                      {name && <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{o.customer_phone}</div>}
                    </td>
                    <td style={{ ...td, maxWidth: 280 }} title={productsLine(o)}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <ProductThumb src={images[o.id]?.image} size="sm" alt={productsLine(o)} />
                        <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{productsLine(o) || '—'}</span>
                      </div>
                    </td>
                    <td className="hide-on-mobile" style={{ ...td, color: 'var(--text-muted)' }}>{orderCity(o) || '—'}</td>
                    <td style={{ ...td, fontWeight: 600, whiteSpace: 'nowrap' }}>{o.total_price ? tx("{0} MAD", [o.total_price]) : '—'}</td>
                    <td style={td}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 6, background: s.bg, color: s.color, fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}>
                        <span style={{ width: 5, height: 5, borderRadius: '50%', background: s.color }} />{tx(s.label)}
                      </span>
                    </td>
                    <td className="hide-on-mobile" style={{ ...td, fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {fmtDate(o.created_at, { day: '2-digit', month: '2-digit' })} {fmtTime(o.created_at)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table></div>
          )}
          {totalPages > 1 && (
            <div style={{ padding: isMobile ? '12px 14px' : '14px 20px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx("Page")} {page} / {totalPages} · {tx('{0} commandes', [filtered.length])}</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} style={{ padding: '6px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', cursor: 'pointer', opacity: page === 1 ? 0.4 : 1, display: 'grid', placeItems: 'center' }} aria-label={tx('Page précédente')}><ChevronLeft size={16} strokeWidth={1.8} /></button>
                <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages} style={{ padding: '6px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', cursor: 'pointer', opacity: page === totalPages ? 0.4 : 1, display: 'grid', placeItems: 'center' }} aria-label={tx('Page suivante')}><ChevronRight size={16} strokeWidth={1.8} /></button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/** Phone layout of one order: ref, status, client, product, city · amount · date, call / WhatsApp buttons. */
function OrderCard({ o, image, locale, first, selectable, checked, onToggle }: { o: any; image?: string | null; locale: string; first: boolean; selectable: boolean; checked: boolean; onToggle: () => void }) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const s = statusLabel(o.status, locale)
  const name = customerName(o)
  const phone = String(o.customer_phone ?? '').trim()
  const wa = waLink(phone)
  const open = () => { window.location.href = `/orders/${o.id}` }
  const action: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, flex: 1, padding: '9px 10px', borderRadius: 10,
    border: '1px solid var(--border)', color: 'var(--text)', fontSize: 13, fontWeight: 600, textDecoration: 'none', background: 'var(--bg)',
  }
  return (
    <div role="listitem" style={{ padding: 14, borderTop: first ? 'none' : '1px solid var(--border)', display: 'flex', gap: 10, alignItems: 'flex-start',
      background: checked ? 'color-mix(in srgb, var(--brand) 6%, transparent)' : undefined }}>
      {selectable && (
        <div style={{ paddingTop: 1 }}>
          <SelectBox state={checked ? 'all' : 'none'} onChange={onToggle} label={tx('Sélectionner la commande {0}', [displayOrderRef(o.external_id, o.id)])} />
        </div>
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
      <div role="link" tabIndex={0} onClick={open} onKeyDown={(e) => { if (e.key === 'Enter') open() }} style={{ cursor: 'pointer' }}
        aria-label={tx('Ouvrir la commande {0}', [displayOrderRef(o.external_id, o.id)])}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <span style={{ fontSize: 12, color: 'var(--brand)', fontWeight: 700, whiteSpace: 'nowrap' }}>
            #{displayOrderRef(o.external_id, o.id)}
            {o.source === TEST_SOURCE && <span style={{ marginInlineStart: 6, fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 6, background: 'var(--border)', color: 'var(--text-muted)' }}>{tx("Test")}</span>}
            {isArchived(o) && <ArchivedTag />}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 9px', borderRadius: 6, background: s.bg, color: s.color, fontSize: 11.5, fontWeight: 600, whiteSpace: 'nowrap' }}>
            <span style={{ width: 5, height: 5, borderRadius: '50%', background: s.color }} />{tx(s.label)}
          </span>
        </div>
        <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text)', marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>{name || phone || '—'}<NoteMark note={orderNote(o)} /></div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6, minWidth: 0 }}>
          <ProductThumb src={image} size="sm" alt={productsLine(o)} />
          <span style={{ fontSize: 13, color: 'var(--text)', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{productsLine(o) || '—'}</span>
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4, display: 'flex', flexWrap: 'wrap', gap: '2px 10px' }}>
          {orderCity(o) && <span>{orderCity(o)}</span>}
          {o.total_price ? <strong style={{ color: 'var(--text)' }}>{tx("{0} MAD", [o.total_price])}</strong> : null}
          <span>{fmtDate(o.created_at, { day: '2-digit', month: '2-digit' })} {fmtTime(o.created_at)}</span>
        </div>
      </div>
      {phone && (
        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
          <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} style={action}><Phone size={14} /> {tx('Appeler')}</a>
          {wa && <a href={wa} target="_blank" rel="noopener noreferrer" style={action}><MessageCircle size={14} /> {tx('WhatsApp')}</a>}
        </div>
      )}
      </div>
    </div>
  )
}

/** Checkbox of a row or of a page ('some' shows the dash). 44 px tap area for phones. */
function SelectBox({ state, onChange, label }: { state: 'all' | 'some' | 'none'; onChange: () => void; label: string }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { if (ref.current) ref.current.indeterminate = state === 'some' }, [state])
  return (
    <label style={{ display: 'inline-grid', placeItems: 'center', width: 44, height: 44, margin: -13, cursor: 'pointer' }} onClick={(e) => e.stopPropagation()}>
      <input ref={ref} type="checkbox" checked={state === 'all'} onChange={onChange} aria-label={label}
        style={{ width: 18, height: 18, accentColor: 'var(--brand)', cursor: 'pointer' }} />
    </label>
  )
}

function ArchivedTag() {
  return (
    <span style={{ marginInlineStart: 6, display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 6, background: 'var(--border)', color: 'var(--text-muted)', verticalAlign: 'middle' }}>
      <Archive size={10} />{tx('Archivée')}
    </span>
  )
}

/** Small mark beside the customer when they left a « Note pour le livreur » (full text on hover / long press). */
function NoteMark({ note }: { note: string }) {
  if (!note) return null
  return (
    <span title={`${tx('Note pour le livreur')} : ${note}`} aria-label={tx('Note pour le livreur')} role="img"
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 20, height: 20, borderRadius: 6, background: 'rgba(245,158,11,0.15)', flexShrink: 0 }}>
      <NotebookPen size={12} color="#D97706" strokeWidth={2.4} />
    </span>
  )
}
