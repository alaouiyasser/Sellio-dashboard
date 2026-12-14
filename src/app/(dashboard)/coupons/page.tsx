'use client'

// Codes promo: the promo codes of the merchant's Sellio store (-20 %, -50 DH or free delivery), with their
// conditions (minimum, products, dates, total uses, uses per customer) and their results (orders, discount given,
// sales, delivered). A code is shared as text or as a store link (?code=) that fills the order form by itself.
// API: /api/coupons (sellio/apps/api/src/modules/coupons/coupons.service.ts). Rules: lib/coupons.ts.
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  AlertTriangle, Calendar, Check, Copy, Info, Link2, Loader2, Package, Pause, Pencil, Play, Plus, Receipt, RotateCw, Search,
  Sparkles, TicketPercent, Trash2, Users, X,
} from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { couponsApi, CouponsApiError } from '@/lib/coupons-api'
import {
  COUPON_LIMITS, KIND_LABEL, STATE_LABEL, bodyOf, conditionsText, deliveredRate, emptyForm, formOf, shareLink, sortCoupons,
  suggestCode, typedCode, valueText, parseNumber,
  type Coupon, type CouponField, type CouponForm, type CouponKind, type CouponList, type CouponOrder, type CouponState,
} from '@/lib/coupons'
import { storeApi, type Product } from '@/lib/store-api'
import { fmtDh } from '@/lib/storefront'
import { statusLabel } from '@/lib/order-view'
import { tx, intlLocale } from '@/lib/i18n'
import { useIsMobile } from '@/hooks/useIsMobile'

const card: React.CSSProperties = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 14 }
const input: React.CSSProperties = { height: 36, padding: '0 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 13, outline: 'none', width: '100%', minWidth: 0 }
const btn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, height: 34, padding: '0 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }
const small: React.CSSProperties = { ...btn, height: 30, padding: '0 10px', fontSize: 12 }
const primary: React.CSSProperties = { ...btn, background: 'var(--brand)', borderColor: 'var(--brand)', color: '#fff' }
const danger: React.CSSProperties = { ...btn, background: 'var(--destructive)', borderColor: 'var(--destructive)', color: '#fff' }
const muted: React.CSSProperties = { fontSize: 12, color: 'var(--text-muted)' }
const label: React.CSSProperties = { fontSize: 12, fontWeight: 600, color: 'var(--text)' }
const mono: React.CSSProperties = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }
const errStyle: React.CSSProperties = { fontSize: 12, color: 'var(--destructive)', fontWeight: 500 }
const nf = (n: number) => new Intl.NumberFormat(intlLocale()).format(n)
const fmtDate = (iso: string | null) => (iso ? new Intl.DateTimeFormat(intlLocale(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '')
// The API answers in French: its messages are translated like the page's own (unknown ones stay in French).
const errText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? tx(e.message) : fallback)

const STATE_TONE: Record<CouponState, string> = {
  active: 'var(--success)', paused: 'var(--text-muted)', scheduled: 'var(--brand)', ended: 'var(--text-muted)', exhausted: 'var(--warning)',
}
const KINDS: CouponKind[] = ['percent', 'amount', 'free_shipping']

/** Ideas that prefill the form on an empty page. */
const IDEAS: Array<{ title: string; code: string; patch: Partial<CouponForm> }> = [
  { title: '-10 % pour une story Instagram', code: 'STORY10', patch: { kind: 'percent', value: '10' } },
  { title: 'Livraison offerte dès 300 DH', code: 'LIVRAISON', patch: { kind: 'free_shipping', minSubtotal: '300' } },
  { title: '-50 DH pour un influenceur', code: 'INFLU50', patch: { kind: 'amount', value: '50', minSubtotal: '200' } },
]

type Load = { state: 'loading' } | { state: 'error'; message: string; noStore: boolean } | { state: 'ready'; page: CouponList }

async function fetchList(): Promise<Load> {
  try { return { state: 'ready', page: await couponsApi.list() } } catch (e) {
    return { state: 'error', message: errText(e, tx('Échec du chargement')), noStore: e instanceof CouponsApiError && e.status === 404 }
  }
}

async function copy(text: string, done: string) {
  try { await navigator.clipboard.writeText(text); toast.success(done) } catch { toast.error(tx('Copie impossible : sélectionnez le texte et copiez-le')) }
}

export default function CouponsPage() {
  const isMobile = useIsMobile()
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<{ coupon: Coupon | null; form: CouponForm } | null>(null)
  const [deleting, setDeleting] = useState<Coupon | null>(null)
  const [ordersOf, setOrdersOf] = useState<Coupon | null>(null)
  const [toggling, setToggling] = useState<string | null>(null)

  useEffect(() => {
    let off = false
    fetchList().then((l) => { if (!off) setLoad(l) })
    return () => { off = true }
  }, [])
  const refresh = useCallback(() => fetchList().then((l) => {
    if (l.state === 'error') toast.error(l.message)
    else setLoad(l)
  }), [])

  const page = load.state === 'ready' ? load.page : null
  const list = useMemo(() => {
    const all = sortCoupons(page?.coupons ?? [])
    const q = search.trim().toUpperCase()
    return q ? all.filter((c) => c.code.includes(q) || (c.note ?? '').toUpperCase().includes(q)) : all
  }, [page, search])
  const full = !!page && page.coupons.length >= page.max
  const canCreate = !!page?.ready && !full

  function openNew(patch: Partial<CouponForm> = {}, code = suggestCode()) {
    const taken = new Set(page?.coupons.map((c) => c.code))
    setEditing({ coupon: null, form: { ...emptyForm(taken.has(code) ? suggestCode() : code), ...patch } })
  }

  async function toggle(c: Coupon) {
    setToggling(c.id)
    try {
      await couponsApi.update(c.id, { active: !c.active })
      toast.success(c.active ? tx('Code {0} mis en pause', [c.code]) : tx('Code {0} réactivé', [c.code]))
      await refresh()
    } catch (e) { toast.error(errText(e, tx('Erreur'))) } finally { setToggling(null) }
  }

  const totals = useMemo(() => {
    const cs = page?.coupons ?? []
    return {
      active: cs.filter((c) => c.state === 'active').length,
      uses: cs.reduce((n, c) => n + c.stats.uses, 0),
      discount: cs.reduce((n, c) => n + c.stats.discount, 0),
      revenue: cs.reduce((n, c) => n + c.stats.revenue, 0),
      delivered: cs.reduce((n, c) => n + c.stats.delivered, 0),
    }
  }, [page])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <PageHeader title={tx('Codes promo')} subtitle={tx('Des réductions à partager en story, avec un influenceur ou sur WhatsApp. Le client tape le code dans le formulaire de commande de votre boutique.')} />
      <div style={{ flex: 1, overflow: 'auto', padding: isMobile ? 16 : 24, display: 'flex', flexDirection: 'column', gap: 18 }}>
        {load.state === 'loading' && <div style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}><Loader2 size={20} className="animate-spin" style={{ display: 'inline' }} aria-label={tx('Chargement')} /></div>}

        {load.state === 'error' && load.noStore && (
          <div style={{ ...card, padding: 28, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, textAlign: 'center' }}>
            <TicketPercent size={26} strokeWidth={1.6} color="var(--brand)" />
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>{tx('Les codes promo fonctionnent avec votre boutique Sellio')}</div>
            <div style={{ ...muted, maxWidth: 420 }}>{tx('Créez d’abord votre boutique : vos clients pourront ensuite taper un code au moment de commander.')}</div>
            <Link href="/store" style={{ ...primary, textDecoration: 'none' }}>{tx('Créer ma boutique')}</Link>
          </div>
        )}

        {load.state === 'error' && !load.noStore && (
          <div role="alert" style={{ ...card, padding: 24, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, textAlign: 'center' }}>
            <AlertTriangle size={22} strokeWidth={1.8} color="var(--destructive)" />
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>{tx('Les codes promo n’ont pas pu être chargés')}</div>
            <div style={muted}>{load.message}</div>
            <button type="button" onClick={() => { setLoad({ state: 'loading' }); fetchList().then(setLoad) }} style={btn}><RotateCw size={14} strokeWidth={1.8} />{tx('Réessayer')}</button>
          </div>
        )}

        {page && (
          <>
            {!page.ready && (
              <Note tone="var(--brand)">{tx('Les codes promo arrivent dans quelques minutes : la page s’activera toute seule à votre prochaine visite.')}</Note>
            )}
            {full && <Note tone="var(--warning)">{tx('{0} codes au maximum : supprimez ceux qui ne servent plus pour en créer un nouveau.', [page.max])}</Note>}

            {page.coupons.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)', gap: 12 }}>
                <Tile label={tx('Codes actifs')} value={nf(totals.active)} hint={tx('{0} codes au total', [nf(page.coupons.length)])} />
                <Tile label={tx('Commandes avec un code')} value={nf(totals.uses)} hint={totals.uses ? tx('{0} livrées', [nf(totals.delivered)]) : tx('Pas encore de commande')} />
                <Tile label={tx('Réductions accordées')} value={fmtDh(totals.discount)} hint={tx('sur les produits')} />
                <Tile label={tx('Ventes avec un code')} value={fmtDh(totals.revenue)} hint={tx('livraison comprise')} />
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              {page.coupons.length > 6 && (
                <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 340 }}>
                  <Search size={14} strokeWidth={1.8} color="var(--text-muted)" style={{ position: 'absolute', insetInlineStart: 11, top: 11 }} />
                  <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tx('Rechercher un code')} aria-label={tx('Rechercher un code')}
                    style={{ ...input, paddingInlineStart: 32 }} />
                </div>
              )}
              <div style={{ flex: 1 }} />
              {page.coupons.length > 0 && (
                <button type="button" onClick={() => openNew()} disabled={!canCreate} style={{ ...primary, opacity: canCreate ? 1 : 0.5, cursor: canCreate ? 'pointer' : 'not-allowed' }}>
                  <Plus size={15} strokeWidth={2} />{tx('Nouveau code')}
                </button>
              )}
            </div>

            {page.coupons.length === 0 && (
              <div style={{ ...card, padding: isMobile ? 20 : 32, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, textAlign: 'center' }}>
                <span style={{ width: 52, height: 52, borderRadius: 16, display: 'grid', placeItems: 'center', background: 'color-mix(in srgb, var(--brand) 12%, transparent)' }}>
                  <TicketPercent size={26} strokeWidth={1.6} color="var(--brand)" />
                </span>
                <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>{tx('Aucun code promo pour l’instant')}</div>
                <div style={{ ...muted, fontSize: 13, maxWidth: 460, lineHeight: 1.5 }}>
                  {tx('Un code donne une raison d’acheter maintenant. Vous voyez ensuite combien de commandes il a apporté et combien ont été livrées.')}
                </div>
                <button type="button" onClick={() => openNew()} disabled={!page.ready} style={{ ...primary, opacity: page.ready ? 1 : 0.5 }}><Plus size={15} strokeWidth={2} />{tx('Créer mon premier code')}</button>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 4 }}>
                  {IDEAS.map((i) => (
                    <button key={i.code} type="button" disabled={!page.ready} onClick={() => openNew(i.patch, i.code)} style={{ ...small, borderStyle: 'dashed' }}>
                      <Sparkles size={13} strokeWidth={1.8} color="var(--brand)" />{tx(i.title)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {page.coupons.length > 0 && list.length === 0 && (
              <div style={{ ...muted, padding: 24, textAlign: 'center' }}>{tx('Aucun code ne correspond à « {0} »', [search.trim()])}</div>
            )}

            {list.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 330px), 1fr))', gap: 12 }}>
                {list.map((c) => (
                  <CouponCard key={c.id} c={c} slug={page.storeSlug} busy={toggling === c.id}
                    onEdit={() => setEditing({ coupon: c, form: formOf(c) })} onToggle={() => toggle(c)}
                    onDelete={() => setDeleting(c)} onOrders={() => setOrdersOf(c)} />
                ))}
              </div>
            )}

            {page.coupons.length > 0 && (
              <div style={{ ...muted, display: 'flex', gap: 6, alignItems: 'flex-start', lineHeight: 1.5 }}>
                <Info size={13} strokeWidth={1.8} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{tx('Une commande annulée ou bloquée rend son utilisation au code. Un code qui a déjà servi ne peut pas être renommé : sa suppression le met en pause pour garder ses résultats.')}</span>
              </div>
            )}
          </>
        )}
      </div>

      {editing && page && (
        <CouponDialog initial={editing.form} coupon={editing.coupon} slug={page.storeSlug}
          onClose={() => setEditing(null)}
          onSaved={(code, created) => { setEditing(null); toast.success(created ? tx('Code {0} créé', [code]) : tx('Code {0} enregistré', [code])); refresh() }} />
      )}
      {deleting && (
        <DeleteDialog c={deleting} onClose={() => setDeleting(null)} onDone={(paused) => {
          setDeleting(null)
          toast.success(paused ? tx('Code {0} mis en pause : il a déjà servi, ses résultats restent visibles', [deleting.code]) : tx('Code {0} supprimé', [deleting.code]))
          refresh()
        }} />
      )}
      {ordersOf && <OrdersDialog c={ordersOf} onClose={() => setOrdersOf(null)} />}
    </div>
  )
}

function Note({ tone, children }: { tone: string; children: React.ReactNode }) {
  return (
    <div role="status" style={{ ...card, padding: '12px 14px', display: 'flex', gap: 10, alignItems: 'flex-start', borderColor: `color-mix(in srgb, ${tone} 35%, var(--border))` }}>
      <Info size={16} strokeWidth={1.8} color={tone} style={{ flexShrink: 0, marginTop: 1 }} />
      <span style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.5 }}>{children}</span>
    </div>
  )
}

function Tile({ label: l, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div style={{ ...card, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
      <span style={muted}>{l}</span>
      <span style={{ fontSize: 20, fontWeight: 700, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</span>
      <span style={{ ...muted, fontSize: 11.5 }}>{hint}</span>
    </div>
  )
}

function Badge({ text, tone }: { text: string; tone: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', padding: '2px 9px', borderRadius: 999, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap',
      background: `color-mix(in srgb, ${tone} 14%, transparent)`, color: tone }}>{text}</span>
  )
}

function CouponCard({ c, slug, busy, onEdit, onToggle, onDelete, onOrders }: {
  c: Coupon; slug: string | null; busy: boolean; onEdit: () => void; onToggle: () => void; onDelete: () => void; onOrders: () => void
}) {
  const cond = conditionsText(c)
  const rate = deliveredRate(c.stats)
  const lines: Array<{ icon: React.ReactNode; text: string }> = []
  if (cond.min) lines.push({ icon: <Receipt size={13} strokeWidth={1.8} />, text: tx('Dès {0} de produits', [fmtDh(cond.min)]) })
  lines.push({ icon: <Package size={13} strokeWidth={1.8} />, text: cond.products ? (cond.products === 1 ? tx('1 produit') : tx('{0} produits', [nf(cond.products)])) : tx('Tous les produits') })
  if (c.startsAt || c.endsAt) {
    lines.push({ icon: <Calendar size={13} strokeWidth={1.8} />, text: c.startsAt && c.endsAt ? tx('Du {0} au {1}', [fmtDate(c.startsAt), fmtDate(c.endsAt)]) : c.endsAt ? tx('Jusqu’au {0}', [fmtDate(c.endsAt)]) : tx('À partir du {0}', [fmtDate(c.startsAt)]) })
  }
  const usesText = c.maxUses != null ? tx('{0} / {1} utilisations', [nf(c.stats.uses), nf(c.maxUses)]) : tx('Utilisations illimitées')
  const perCustomer = c.usesPerCustomer == null ? tx('sans limite par client') : c.usesPerCustomer === 1 ? tx('1 fois par client') : tx('{0} fois par client', [c.usesPerCustomer])
  lines.push({ icon: <Users size={13} strokeWidth={1.8} />, text: `${usesText} · ${perCustomer}` })
  const dim = c.state === 'ended' || c.state === 'paused'
  return (
    <article style={{ ...card, padding: 16, display: 'flex', flexDirection: 'column', gap: 12, opacity: dim ? 0.82 : 1 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" onClick={() => copy(c.code, tx('Code {0} copié', [c.code]))} title={tx('Copier le code')}
              style={{ ...mono, fontSize: 16, fontWeight: 800, letterSpacing: '0.04em', color: 'var(--text)', background: 'none', border: '1px dashed var(--border)', borderRadius: 8, padding: '3px 8px', cursor: 'copy', display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: '100%' }}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.code}</span><Copy size={12} strokeWidth={1.8} color="var(--text-muted)" />
            </button>
            <Badge text={tx(STATE_LABEL[c.state])} tone={STATE_TONE[c.state]} />
          </div>
          <div style={{ marginTop: 6, fontSize: 14, fontWeight: 700, color: 'var(--brand)' }}>{tx(valueText(c))}</div>
          {c.note && <div style={{ ...muted, marginTop: 2 }}>{c.note}</div>}
        </div>
      </div>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 5 }}>
        {lines.map((x, i) => <li key={i} style={{ ...muted, display: 'flex', gap: 7, alignItems: 'center' }}>{x.icon}<span>{x.text}</span></li>)}
      </ul>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, padding: '10px 0', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
        <Stat label={tx('Commandes')} value={nf(c.stats.uses)} />
        <Stat label={tx('Réductions')} value={fmtDh(c.stats.discount)} />
        <Stat label={tx('Livrées')} value={rate === null ? '—' : `${nf(c.stats.delivered)} (${rate} %)`} />
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {slug && (
          <button type="button" onClick={() => copy(shareLink(slug, c.code), tx('Lien copié : la boutique s’ouvre avec le code déjà appliqué'))} style={small}>
            <Link2 size={13} strokeWidth={1.8} />{tx('Copier le lien')}
          </button>
        )}
        <button type="button" onClick={onOrders} disabled={c.stats.uses + c.stats.canceled === 0} style={{ ...small, opacity: c.stats.uses + c.stats.canceled === 0 ? 0.5 : 1 }}>
          <Receipt size={13} strokeWidth={1.8} />{tx('Commandes')}
        </button>
        <span style={{ flex: 1 }} />
        <button type="button" onClick={onToggle} disabled={busy} style={small} aria-label={c.active ? tx('Mettre en pause') : tx('Réactiver')} title={c.active ? tx('Mettre en pause') : tx('Réactiver')}>
          {busy ? <Loader2 size={13} className="animate-spin" /> : c.active ? <Pause size={13} strokeWidth={1.8} /> : <Play size={13} strokeWidth={1.8} />}
        </button>
        <button type="button" onClick={onEdit} style={small} aria-label={tx('Modifier')} title={tx('Modifier')}><Pencil size={13} strokeWidth={1.8} /></button>
        <button type="button" onClick={onDelete} style={{ ...small, color: 'var(--destructive)' }} aria-label={tx('Supprimer')} title={tx('Supprimer')}><Trash2 size={13} strokeWidth={1.8} /></button>
      </div>
    </article>
  )
}

function Stat({ label: l, value }: { label: string; value: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ ...muted, fontSize: 11 }}>{l}</div>
      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</div>
    </div>
  )
}

function Dialog({ title, onClose, saving, wide, children }: { title: string; onClose: () => void; saving: boolean; wide?: boolean; children: React.ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !saving) onClose() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onClose, saving])
  return (
    <div role="dialog" aria-modal="true" aria-label={title} onClick={() => { if (!saving) onClose() }}
      style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ ...card, maxWidth: wide ? 580 : 440, width: '100%', padding: 20, display: 'flex', flexDirection: 'column', gap: 14, maxHeight: '90vh', overflow: 'auto' }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <div style={{ flex: 1, fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>{title}</div>
          <button type="button" onClick={onClose} disabled={saving} aria-label={tx('Fermer')} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 2 }}><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

function Field({ title, hint, error, children }: { title: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
      <span style={label}>{title}</span>
      {children}
      {error ? <span role="alert" style={errStyle}>{error}</span> : hint ? <span style={{ ...muted, fontSize: 11.5 }}>{hint}</span> : null}
    </label>
  )
}

/** « Sur 300 DH de produits, le client paie 240 DH »: what the code does, in one sentence. */
function example(f: CouponForm): string | null {
  const v = parseNumber(f.value)
  const min = parseNumber(f.minSubtotal)
  const base = min && min > 0 ? Math.max(min, 300) : 300
  if (f.kind === 'free_shipping') return min && min > 0 ? tx('Le client ne paie pas la livraison dès {0} de produits.', [fmtDh(min)]) : tx('Le client ne paie pas la livraison.')
  if (v === null || Number.isNaN(v) || v <= 0) return null
  if (f.kind === 'percent') {
    if (!Number.isInteger(v) || v > COUPON_LIMITS.percentMax) return null
    return tx('Exemple : sur {0} de produits, le client paie {1}.', [fmtDh(base), fmtDh(base - Math.floor((base * v) / 100))])
  }
  const b = Math.max(base, v)
  return tx('Exemple : sur {0} de produits, le client paie {1}.', [fmtDh(b), fmtDh(b - v)])
}

function CouponDialog({ initial, coupon, slug, onClose, onSaved }: {
  initial: CouponForm; coupon: Coupon | null; slug: string | null; onClose: () => void; onSaved: (code: string, created: boolean) => void
}) {
  const [f, setF] = useState<CouponForm>(initial)
  const [errors, setErrors] = useState<Partial<Record<CouponField | 'form', string>>>({})
  const [saving, setSaving] = useState(false)
  const [restrict, setRestrict] = useState(initial.productIds.length > 0)
  const [products, setProducts] = useState<Product[] | null>(null)
  const [productsError, setProductsError] = useState(false)
  const [productSearch, setProductSearch] = useState('')
  const usedBefore = !!coupon && coupon.stats.uses + coupon.stats.canceled > 0

  useEffect(() => {
    let off = false
    storeApi.products().then((p) => { if (!off) setProducts(p.filter((x) => x.status !== 'archived' || initial.productIds.includes(x.id))) })
      .catch(() => { if (!off) setProductsError(true) })
    return () => { off = true }
  }, [initial.productIds])

  const set = <K extends keyof CouponForm>(k: K, v: CouponForm[K], field?: CouponField) => {
    setF((x) => ({ ...x, [k]: v }))
    if (field && errors[field]) setErrors((e) => ({ ...e, [field]: undefined }))
  }
  // Products no longer in the store (deleted): not sent, the API would refuse them.
  const known = products ? new Set(products.map((p) => p.id)) : null
  const selected = known ? f.productIds.filter((id) => known.has(id)) : f.productIds
  const missing = known ? f.productIds.length - selected.length : 0
  const shown = (products ?? []).filter((p) => !productSearch.trim() || p.name.toLowerCase().includes(productSearch.trim().toLowerCase()))

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (saving) return
    if (restrict && selected.length === 0) { setErrors({ product_ids: tx('Choisissez au moins un produit, ou « Tous les produits »') }); return }
    const check = bodyOf({ ...f, productIds: restrict ? selected : [] })
    if (!check.ok) { setErrors({ [check.field]: tx(check.message) }); return }
    setErrors({})
    setSaving(true)
    try {
      const r = coupon ? await couponsApi.update(coupon.id, check.body) : await couponsApi.create(check.body)
      onSaved(r.coupon.code, !coupon)
    } catch (err) {
      const field = err instanceof CouponsApiError ? err.field : undefined
      const message = errText(err, tx('Erreur'))
      if (field && ['code', 'value', 'min_subtotal', 'max_uses', 'uses_per_customer', 'starts_at', 'ends_at', 'product_ids', 'note'].includes(field)) setErrors({ [field]: message })
      else setErrors({ form: message })
    } finally { setSaving(false) }
  }

  const ex = example(f)
  return (
    <Dialog title={coupon ? tx('Modifier le code {0}', [coupon.code]) : tx('Nouveau code promo')} onClose={onClose} saving={saving} wide>
      <form onSubmit={save} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Field title={tx('Code')} error={errors.code}
          hint={usedBefore ? tx('Ce code a déjà servi : son nom ne peut plus changer.') : tx('Lettres, chiffres, - ou _ (3 à 30). Le client peut le taper en minuscules.')}>
          <div style={{ display: 'flex', gap: 8 }}>
            <input value={f.code} onChange={(e) => set('code', typedCode(e.target.value), 'code')} disabled={usedBefore} autoFocus={!coupon}
              aria-invalid={!!errors.code} maxLength={30} placeholder="PROMO10" style={{ ...input, ...mono, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase' }} />
            {!usedBefore && <button type="button" onClick={() => set('code', suggestCode(), 'code')} style={btn}><Sparkles size={14} strokeWidth={1.8} />{tx('Générer')}</button>}
          </div>
        </Field>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={label}>{tx('Réduction')}</span>
          <div role="radiogroup" aria-label={tx('Réduction')} style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
            {KINDS.map((k) => (
              <button key={k} type="button" role="radio" aria-checked={f.kind === k} onClick={() => { set('kind', k, 'value'); if (k === 'free_shipping') set('value', '') }}
                style={{ ...btn, height: 38, whiteSpace: 'normal', lineHeight: 1.2, borderColor: f.kind === k ? 'var(--brand)' : 'var(--border)', background: f.kind === k ? 'color-mix(in srgb, var(--brand) 10%, transparent)' : 'transparent', color: f.kind === k ? 'var(--brand)' : 'var(--text)' }}>
                {f.kind === k && <Check size={13} strokeWidth={2.2} />}{tx(KIND_LABEL[k])}
              </button>
            ))}
          </div>
        </div>

        {f.kind !== 'free_shipping' && (
          <Field title={f.kind === 'percent' ? tx('Pourcentage') : tx('Montant')} error={errors.value}
            hint={f.kind === 'percent' ? tx('Entre 1 et 90 %. Arrondi au dirham inférieur.') : tx('Jamais plus que le prix des produits concernés.')}>
            <div style={{ position: 'relative' }}>
              <input value={f.value} onChange={(e) => set('value', e.target.value, 'value')} inputMode="decimal" aria-invalid={!!errors.value}
                placeholder={f.kind === 'percent' ? '10' : '50'} style={{ ...input, paddingInlineEnd: 44 }} />
              <span style={{ position: 'absolute', insetInlineEnd: 12, top: 10, ...muted }}>{f.kind === 'percent' ? '%' : 'DH'}</span>
            </div>
          </Field>
        )}
        {ex && <div style={{ ...muted, display: 'flex', gap: 6, alignItems: 'center', color: 'var(--text)' }}><Info size={13} strokeWidth={1.8} color="var(--brand)" />{ex}</div>}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 14, borderRadius: 12, background: 'color-mix(in srgb, var(--text) 3%, transparent)' }}>
          <span style={{ ...label, fontSize: 13 }}>{tx('Conditions')}</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
            <Field title={tx('Minimum de commande')} error={errors.min_subtotal} hint={tx('Prix des produits concernés, sans la livraison. Vide = aucun.')}>
              <div style={{ position: 'relative' }}>
                <input value={f.minSubtotal} onChange={(e) => set('minSubtotal', e.target.value, 'min_subtotal')} inputMode="decimal" placeholder="0" style={{ ...input, paddingInlineEnd: 44 }} />
                <span style={{ position: 'absolute', insetInlineEnd: 12, top: 10, ...muted }}>DH</span>
              </div>
            </Field>
            <Field title={tx('Utilisations au total')} error={errors.max_uses} hint={tx('Vide = illimité. Ex. 100 pour les 100 premiers clients.')}>
              <input value={f.maxUses} onChange={(e) => set('maxUses', e.target.value, 'max_uses')} inputMode="numeric" placeholder={tx('Illimité')} style={input} />
            </Field>
            <Field title={tx('Utilisations par client')} error={errors.uses_per_customer} hint={tx('Compté par numéro de téléphone. Vide = sans limite.')}>
              <input value={f.usesPerCustomer} onChange={(e) => set('usesPerCustomer', e.target.value, 'uses_per_customer')} inputMode="numeric" placeholder={tx('Illimité')} style={input} />
            </Field>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
            <Field title={tx('Début')} error={errors.starts_at} hint={tx('Vide = dès maintenant')}>
              <input type="datetime-local" value={f.startsAt} onChange={(e) => set('startsAt', e.target.value, 'starts_at')} style={input} />
            </Field>
            <Field title={tx('Fin')} error={errors.ends_at} hint={tx('Vide = sans fin')}>
              <input type="datetime-local" value={f.endsAt} onChange={(e) => set('endsAt', e.target.value, 'ends_at')} style={input} />
            </Field>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={label}>{tx('Produits concernés')}</span>
            <div role="radiogroup" aria-label={tx('Produits concernés')} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {[false, true].map((r) => (
                <button key={String(r)} type="button" role="radio" aria-checked={restrict === r} onClick={() => { setRestrict(r); setErrors((e) => ({ ...e, product_ids: undefined })) }}
                  style={{ ...small, borderColor: restrict === r ? 'var(--brand)' : 'var(--border)', color: restrict === r ? 'var(--brand)' : 'var(--text)' }}>
                  {restrict === r && <Check size={12} strokeWidth={2.2} />}{r ? tx('Certains produits') : tx('Tous les produits')}
                </button>
              ))}
            </div>
            {restrict && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {productsError && <span style={errStyle}>{tx('Vos produits n’ont pas pu être chargés. Fermez et réessayez.')}</span>}
                {!products && !productsError && <span style={muted}><Loader2 size={13} className="animate-spin" style={{ display: 'inline', verticalAlign: 'middle' }} /> {tx('Chargement')}</span>}
                {products && products.length === 0 && <span style={muted}>{tx('Votre boutique n’a pas encore de produit.')}</span>}
                {products && products.length > 8 && (
                  <input value={productSearch} onChange={(e) => setProductSearch(e.target.value)} placeholder={tx('Rechercher un produit')} aria-label={tx('Rechercher un produit')} style={input} />
                )}
                {products && products.length > 0 && (
                  <div style={{ maxHeight: 200, overflow: 'auto', border: '1px solid var(--border)', borderRadius: 10 }}>
                    {shown.map((p) => {
                      const on = f.productIds.includes(p.id)
                      return (
                        <label key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', borderBottom: '1px solid var(--border)', cursor: 'pointer', fontSize: 13, color: 'var(--text)' }}>
                          <input type="checkbox" checked={on} onChange={() => set('productIds', on ? f.productIds.filter((x) => x !== p.id) : [...f.productIds, p.id], 'product_ids')} />
                          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
                          <span style={muted}>{fmtDh(p.price)}</span>
                        </label>
                      )
                    })}
                    {shown.length === 0 && <div style={{ ...muted, padding: 12 }}>{tx('Aucun produit ne correspond')}</div>}
                  </div>
                )}
                <span style={{ ...muted, fontSize: 11.5 }}>
                  {selected.length === 1 ? tx('1 produit choisi') : tx('{0} produits choisis', [selected.length])}
                  {missing > 0 && ` · ${missing === 1 ? tx('1 produit supprimé de la boutique sera retiré') : tx('{0} produits supprimés de la boutique seront retirés', [missing])}`}
                </span>
                {errors.product_ids && <span role="alert" style={errStyle}>{errors.product_ids}</span>}
              </div>
            )}
          </div>
        </div>

        <Field title={tx('Note (pour vous)')} error={errors.note} hint={tx('Ex. « Story de Salma, décembre ». Vos clients ne la voient pas.')}>
          <input value={f.note} onChange={(e) => set('note', e.target.value, 'note')} maxLength={COUPON_LIMITS.note} style={input} />
        </Field>

        <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: 'var(--text)', cursor: 'pointer' }}>
          <input type="checkbox" checked={f.active} onChange={(e) => set('active', e.target.checked)} />
          <span><strong>{tx('Code actif')}</strong> <span style={muted}>{tx('— décochez pour le préparer sans que les clients puissent l’utiliser')}</span></span>
        </label>

        {slug && !coupon && normalizeOk(f.code) && (
          <div style={{ ...muted, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <Link2 size={13} strokeWidth={1.8} />{tx('Lien à partager après création :')} <span style={{ ...mono, color: 'var(--text)', wordBreak: 'break-all' }}>{shareLink(slug, f.code)}</span>
          </div>
        )}

        {errors.form && <div role="alert" style={{ ...errStyle, fontSize: 13 }}>{errors.form}</div>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <button type="button" onClick={onClose} disabled={saving} style={btn}>{tx('Annuler')}</button>
          <button type="submit" disabled={saving} style={{ ...primary, opacity: saving ? 0.7 : 1 }}>
            {saving && <Loader2 size={14} className="animate-spin" />}{coupon ? tx('Enregistrer') : tx('Créer le code')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

const normalizeOk = (code: string) => /^[A-Z0-9_-]{3,30}$/.test(code)

function DeleteDialog({ c, onClose, onDone }: { c: Coupon; onClose: () => void; onDone: (paused: boolean) => void }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const used = c.stats.uses + c.stats.canceled > 0
  async function go() {
    setSaving(true); setError('')
    try { const r = await couponsApi.remove(c.id); onDone(r.paused) } catch (e) { setError(errText(e, tx('Erreur'))) } finally { setSaving(false) }
  }
  return (
    <Dialog title={used ? tx('Arrêter le code {0} ?', [c.code]) : tx('Supprimer le code {0} ?', [c.code])} onClose={onClose} saving={saving}>
      <div style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.5 }}>
        {used
          ? tx('Ce code a déjà servi pour {0} commandes : il sera mis en pause et ses résultats resteront visibles. Les clients ne pourront plus l’utiliser.', [nf(c.stats.uses + c.stats.canceled)])
          : tx('Les clients ne pourront plus l’utiliser. Cette action est définitive.')}
      </div>
      {error && <div role="alert" style={errStyle}>{error}</div>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" onClick={onClose} disabled={saving} style={btn}>{tx('Annuler')}</button>
        <button type="button" onClick={go} disabled={saving} style={danger}>{saving && <Loader2 size={14} className="animate-spin" />}{used ? tx('Mettre en pause') : tx('Supprimer')}</button>
      </div>
    </Dialog>
  )
}

function OrdersDialog({ c, onClose }: { c: Coupon; onClose: () => void }) {
  const [state, setState] = useState<{ orders: CouponOrder[] } | { error: string } | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let off = false
    couponsApi.orders(c.id).then((r) => { if (!off) setState({ orders: r.orders }) }, (e) => { if (!off) setState({ error: errText(e, tx('Échec du chargement')) }) })
    return () => { off = true }
  }, [c.id, attempt])
  return (
    <Dialog title={tx('Commandes avec le code {0}', [c.code])} onClose={onClose} saving={false} wide>
      {state === null && <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}><Loader2 size={18} className="animate-spin" style={{ display: 'inline' }} aria-label={tx('Chargement')} /></div>}
      {state && 'error' in state && (
        <div role="alert" style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center', padding: 12 }}>
          <span style={errStyle}>{state.error}</span>
          <button type="button" onClick={() => { setState(null); setAttempt((n) => n + 1) }} style={btn}><RotateCw size={14} strokeWidth={1.8} />{tx('Réessayer')}</button>
        </div>
      )}
      {state && 'orders' in state && state.orders.length === 0 && <div style={{ ...muted, padding: 12, textAlign: 'center' }}>{tx('Aucune commande avec ce code pour l’instant.')}</div>}
      {state && 'orders' in state && state.orders.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {state.orders.map((o) => {
            const s = o.status === 'held' ? { label: tx('En attente'), color: 'var(--warning)', bg: 'color-mix(in srgb, var(--warning) 14%, transparent)' } : statusLabel(o.status)
            const body = (
              <>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.customerName || o.phone || '—'}</div>
                  <div style={muted}>{fmtDate(o.usedAt)}{o.givenBack ? ` · ${tx('utilisation rendue au code')}` : ''}</div>
                </div>
                <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: 11, fontWeight: 600, background: s.bg, color: s.color, whiteSpace: 'nowrap' }}>{s.label}</span>
                <div style={{ textAlign: 'end', minWidth: 84 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>{o.total == null ? '—' : fmtDh(o.total)}</div>
                  <div style={{ ...muted, fontSize: 11 }}>-{fmtDh(o.discount)}</div>
                </div>
              </>
            )
            const row: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 10, padding: '10px 4px', borderBottom: '1px solid var(--border)', textDecoration: 'none' }
            return o.orderId
              ? <Link key={o.externalId} href={`/orders/${o.orderId}`} style={row}>{body}</Link>
              : <div key={o.externalId} style={row}>{body}</div>
          })}
          {state.orders.length >= 100 && <div style={{ ...muted, paddingTop: 8 }}>{tx('Les 100 dernières commandes sont affichées.')}</div>}
        </div>
      )}
    </Dialog>
  )
}
