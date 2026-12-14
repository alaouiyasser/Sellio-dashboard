'use client'

// Encaissements (COD cash): the cash each carrier collected from the merchant's customers on delivered orders and
// still owes, late after 14 days, and the payments (« versements ») the merchant records: amount received, day,
// reference, and the parcels it covers (ticked in the list or found from the codes pasted from the carrier's
// statement). The difference shows the fees the carrier kept. A payment recorded by mistake can be cancelled.
// API: /api/cod-cash (sellio/apps/api/src/modules/cod-cash/cod-cash.service.ts). Rules: lib/cash.ts.
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  AlertTriangle, Banknote, CheckCircle2, Clock, History, Info, Loader2, ListChecks, Pencil, RotateCw, Search, Undo2, X,
} from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import BrandLogo from '@/components/common/BrandLogo'
import { cashApi, CashApiError } from '@/lib/cash-api'
import {
  EMPTY_TEXT, MAX_ORDERS, NOTE_MAX, NO_CARRIER, REFERENCE_MAX, STATE_LABEL, carrierName as rawCarrierName, mergeRows, newPaymentId,
  parseAmount, parseLateDays, paymentMath, selectionState, type CarrierCash, type CashPage, type CashRow, type CashState, type MatchResult, type Settlement,
} from '@/lib/cash'
import { fmtDh } from '@/lib/storefront'
import { dayOnly, fmtDate, maDay } from '@/lib/tz'
import { tx, intlLocale } from '@/lib/i18n'
import { useIsMobile } from '@/hooks/useIsMobile'

const card: React.CSSProperties = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 14 }
const input: React.CSSProperties = { height: 36, padding: '0 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 13, outline: 'none' }
const btn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, height: 34, padding: '0 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }
const primary: React.CSSProperties = { ...btn, background: 'var(--brand)', borderColor: 'var(--brand)', color: '#fff' }
const danger: React.CSSProperties = { ...btn, background: 'var(--destructive)', borderColor: 'var(--destructive)', color: '#fff' }
const muted: React.CSSProperties = { fontSize: 12, color: 'var(--text-muted)' }
const label: React.CSSProperties = { fontSize: 12, fontWeight: 600, color: 'var(--text)' }
const mono: React.CSSProperties = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }
const nf = (n: number) => new Intl.NumberFormat(intlLocale()).format(n)
const TABS: CashState[] = ['unpaid', 'paid', 'all']
const cName = (k: string | null | undefined) => (!k || k === NO_CARRIER ? tx('Sans transporteur') : rawCarrierName(k))
const today = () => maDay(new Date())

type Query = { state: CashState; carrier: string; q: string }
type Load = { state: 'loading' } | { state: 'error'; message: string; key: string } | { state: 'ready'; page: CashPage; key: string }
const keyOf = (q: Query) => JSON.stringify(q)
const errText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback)
const stale = (e: unknown) => e instanceof CashApiError && (e.status === 404 || e.status === 409)

async function fetchPage(q: Query): Promise<Load> {
  const key = keyOf(q)
  try {
    return { state: 'ready', key, page: await cashApi.list({ state: q.state, carrier: q.carrier || undefined, q: q.q }) }
  } catch (e) {
    return { state: 'error', key, message: errText(e, tx('Échec du chargement')) }
  }
}

function ageText(days: number | null) {
  if (days === null) return ''
  if (days === 0) return tx('aujourd’hui')
  if (days === 1) return tx('il y a 1 jour')
  return tx('il y a {0} jours', [days])
}

export default function CashPageView() {
  const isMobile = useIsMobile()
  const [tab, setTab] = useState<CashState>('unpaid')
  const [carrier, setCarrier] = useState('')
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [selected, setSelected] = useState<Map<string, CashRow>>(new Map())
  const [recording, setRecording] = useState<{ carrier: string; rows: CashRow[] } | null>(null)
  const [opening, setOpening] = useState(false)
  const [canceling, setCanceling] = useState<Settlement | null>(null)
  const [delayFor, setDelayFor] = useState<CarrierCash | null>(null)
  const query = useMemo<Query>(() => ({ state: tab, carrier, q }), [tab, carrier, q])
  const busy = load.state === 'loading' || load.key !== keyOf(query)

  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 300)
    return () => clearTimeout(t)
  }, [search])

  useEffect(() => {
    let off = false
    fetchPage(query).then((l) => { if (!off) setLoad(l) })
    return () => { off = true }
  }, [query])

  const refresh = useCallback(() => fetchPage(query).then((l) => {
    if (l.state === 'error') toast.error(l.message)
    else setLoad(l)
  }), [query])

  const page = load.state === 'ready' ? load.page : null
  const picked = [...selected.values()]
  const sel = selectionState(picked)

  function toggle(r: CashRow) {
    setSelected((m) => { const n = new Map(m); if (n.has(r.id)) n.delete(r.id); else n.set(r.id, r); return n })
  }
  function toggleAll(rows: CashRow[], on: boolean) {
    setSelected((m) => { const n = new Map(m); for (const r of rows) { if (on) n.set(r.id, r); else n.delete(r.id) } return n })
  }
  function openRecord(forCarrier: string, rows: CashRow[] = []) {
    setRecording({ carrier: forCarrier, rows: rows.filter((r) => !r.paid && r.carrier === forCarrier) })
  }
  function done() { setSelected(new Map()); refresh() }

  const selectable = page?.ready ? page.items.filter((r) => !r.paid) : []
  const allOn = selectable.length > 0 && selectable.every((r) => selected.has(r.id))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <PageHeader title={tx('Encaissements')} subtitle={tx('L’argent encaissé par vos transporteurs à la livraison, et ce qu’ils vous doivent encore.')} />
      <div style={{ flex: 1, overflow: 'auto', padding: isMobile ? 16 : 24, display: 'flex', flexDirection: 'column', gap: 20, paddingBottom: picked.length ? 96 : undefined }}>
        {load.state === 'loading' && <Spinner />}

        {load.state === 'error' && !page && (
          <div role="alert" style={{ ...card, padding: 24, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, textAlign: 'center' }}>
            <AlertTriangle size={22} strokeWidth={1.8} color="var(--destructive)" />
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>{tx('Les encaissements n’ont pas pu être chargés')}</div>
            <div style={muted}>{load.message}</div>
            <button type="button" onClick={() => { setLoad({ state: 'loading' }); fetchPage(query).then(setLoad) }} style={btn}><RotateCw size={14} strokeWidth={1.8} />{tx('Réessayer')}</button>
          </div>
        )}

        {page && (
          <>
            {!page.ready && (
              <Note tone="var(--brand)" icon={<Info size={16} strokeWidth={1.8} color="var(--brand)" />}>
                {tx('Le suivi des versements arrive très bientôt. Vous voyez déjà ce que chaque transporteur vous doit ; l’enregistrement des versements s’activera dans quelques minutes.')}
              </Note>
            )}
            {page.ready && page.settlements.length === 0 && page.totals.unpaidCount > 0 && (
              <Note tone="var(--warning)" icon={<Info size={16} strokeWidth={1.8} color="var(--warning)" />}
                action={<button type="button" onClick={() => setOpening(true)} style={btn}><History size={14} strokeWidth={1.8} />{tx('Déjà encaissé avant Sellio')}</button>}>
                {tx('Première utilisation : vos transporteurs vous ont sûrement déjà payé vos anciennes livraisons. Marquez-les comme encaissées pour ne voir que ce qu’ils vous doivent vraiment.')}
              </Note>
            )}

            <Summary page={page} onLate={() => setTab('unpaid')} />

            {page.carriers.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
                {page.carriers.map((c) => (
                  <CarrierCard key={c.carrier} c={c} active={carrier === c.carrier} ready={page.ready}
                    onFilter={() => { setCarrier(carrier === c.carrier ? '' : c.carrier); setTab('unpaid') }}
                    onRecord={() => openRecord(c.carrier, picked)} onDelay={() => setDelayFor(c)} />
                ))}
              </div>
            )}

            <div role="tablist" aria-label={tx('Encaissements')} style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--border)', overflowX: 'auto' }}>
              {TABS.map((id) => {
                const n = id === 'unpaid' ? page.totals.unpaidCount : id === 'paid' ? page.totals.paidCount : page.totals.unpaidCount + page.totals.paidCount
                return (
                  <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                    style={{ ...btn, border: 'none', borderRadius: 0, height: 38, flexShrink: 0, borderBottom: `2px solid ${tab === id ? 'var(--brand)' : 'transparent'}`, color: tab === id ? 'var(--brand)' : 'var(--text-muted)' }}>
                    {tx(STATE_LABEL[id])} <span style={{ opacity: 0.75 }}>{nf(n)}</span>
                  </button>
                )
              })}
            </div>

            <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 380 }}>
                  <Search size={14} strokeWidth={1.8} color="var(--text-muted)" style={{ position: 'absolute', insetInlineStart: 11, top: 11 }} />
                  <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tx('N° de commande, client, ville, code colis')} aria-label={tx('Rechercher')}
                    style={{ ...input, width: '100%', paddingInlineStart: 32 }} />
                </div>
                {page.carriers.length > 0 && (
                  <select value={carrier} onChange={(e) => setCarrier(e.target.value)} aria-label={tx('Transporteur')} style={{ ...input, minWidth: 180 }}>
                    <option value="">{tx('Tous les transporteurs')}</option>
                    {page.carriers.map((c) => <option key={c.carrier} value={c.carrier}>{cName(c.carrier)}</option>)}
                  </select>
                )}
                {busy && <Loader2 size={16} strokeWidth={1.8} className="animate-spin" color="var(--text-muted)" aria-label={tx('Chargement')} />}
                {page.total > 0 && (
                  <span style={{ ...muted, marginInlineStart: 'auto' }}>{tx('{0} colis · {1}', [nf(page.total), fmtDh(page.amount)])}</span>
                )}
              </div>

              <div style={{ ...card, overflow: 'hidden', opacity: busy ? 0.6 : 1, transition: 'opacity .15s' }}>
                {page.items.length === 0 ? (
                  <Empty tab={tab} filtered={!!q || !!carrier} />
                ) : (
                  <>
                    {selectable.length > 0 && (
                      <label style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', borderBottom: '1px solid var(--border)', background: 'var(--bg)', cursor: 'pointer', ...muted }}>
                        <input type="checkbox" checked={allOn} onChange={(e) => toggleAll(selectable, e.target.checked)} />
                        {tx('Tout sélectionner ({0})', [nf(selectable.length)])}
                      </label>
                    )}
                    {page.items.map((r) => (
                      <CashLine key={r.id} r={r} isMobile={isMobile} checkable={page.ready && !r.paid} checked={selected.has(r.id)} onToggle={() => toggle(r)} />
                    ))}
                  </>
                )}
              </div>
              {page.total > page.items.length && (
                <div style={{ ...muted, textAlign: 'center' }}>{tx('{0} colis affichés sur {1} : affinez avec la recherche ou le transporteur.', [nf(page.items.length), nf(page.total)])}</div>
              )}
            </section>

            <PaymentHistory settlements={page.settlements} isMobile={isMobile} canCancel={page.ready} onCancel={setCanceling} />
          </>
        )}
      </div>

      {picked.length > 0 && (
        <div role="region" aria-label={tx('Sélection')} style={{ position: 'sticky', bottom: 0, zIndex: 20, borderTop: '1px solid var(--border)', background: 'var(--card)', padding: isMobile ? '10px 16px' : '12px 24px', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <ListChecks size={17} strokeWidth={1.8} color="var(--brand)" />
          <div style={{ flex: 1, minWidth: 160 }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text)' }}>{tx('{0} colis · {1}', [nf(picked.length), fmtDh(paymentMath(picked, null).cod)])}</div>
            {!sel.ok && sel.reason === 'mixed' && <div style={{ ...muted, color: 'var(--warning)' }}>{tx('Un versement couvre un seul transporteur : filtrez par transporteur.')}</div>}
            {!sel.ok && sel.reason === 'too_many' && <div style={{ ...muted, color: 'var(--warning)' }}>{tx('{0} colis au plus par versement.', [nf(MAX_ORDERS)])}</div>}
          </div>
          <button type="button" onClick={() => setSelected(new Map())} style={btn}>{tx('Désélectionner')}</button>
          <button type="button" disabled={!sel.ok} onClick={() => sel.ok && openRecord(sel.carrier, picked)} style={{ ...primary, opacity: sel.ok ? 1 : 0.5 }}>
            <Banknote size={15} strokeWidth={1.8} />{tx('Enregistrer le versement')}
          </button>
        </div>
      )}

      {recording && <RecordDialog carrier={recording.carrier} initial={recording.rows} onClose={() => setRecording(null)}
        onDone={(r) => {
          toast.success(r.unchanged ? tx('Ce versement était déjà enregistré') : tx('Versement enregistré : {0} colis marqués payés', [nf(r.orders)]))
          setRecording(null); done()
        }} onStale={() => { setRecording(null); done() }} />}
      {opening && page && <OpeningDialog carriers={page.carriers.filter((c) => c.unpaidCount > 0)} onClose={() => setOpening(false)}
        onDone={() => { setOpening(false); done() }} />}
      {delayFor && page && <LateDaysDialog c={delayFor} min={page.lateDaysMin} max={page.lateDaysMax} onClose={() => setDelayFor(null)}
        onDone={(days) => { toast.success(tx('{0} : en retard après {1} jours', [cName(delayFor.carrier), days])); setDelayFor(null); refresh() }} />}
      {canceling && <CancelDialog s={canceling} onClose={() => setCanceling(null)}
        onDone={(n) => { toast.success(tx('Versement annulé : {0} colis repassent à encaisser', [nf(n)])); setCanceling(null); done() }}
        onStale={() => { setCanceling(null); done() }} />}
    </div>
  )
}

function Spinner() {
  return <div style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}><Loader2 size={20} className="animate-spin" style={{ display: 'inline' }} aria-label={tx('Chargement')} /></div>
}

function Note({ tone, icon, action, children }: { tone: string; icon: React.ReactNode; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div role="status" style={{ ...card, padding: '12px 14px', display: 'flex', gap: 10, alignItems: 'flex-start', flexWrap: 'wrap', borderColor: `color-mix(in srgb, ${tone} 35%, var(--border))` }}>
      <span style={{ flexShrink: 0, marginTop: 1 }}>{icon}</span>
      <span style={{ flex: '1 1 260px', fontSize: 13, color: 'var(--text)', lineHeight: 1.5 }}>{children}</span>
      {action}
    </div>
  )
}

function Empty({ tab, filtered }: { tab: CashState; filtered: boolean }) {
  return (
    <div style={{ padding: 32, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, textAlign: 'center' }}>
      <span style={{ color: tab === 'unpaid' && !filtered ? 'var(--success)' : 'var(--text-muted)' }}>
        {tab === 'unpaid' && !filtered ? <CheckCircle2 size={22} strokeWidth={1.8} /> : <Banknote size={22} strokeWidth={1.8} />}
      </span>
      <div style={{ ...muted, fontSize: 13, maxWidth: 460, lineHeight: 1.5 }}>
        {filtered ? tx('Aucun colis ne correspond à votre recherche.') : tx(EMPTY_TEXT[tab])}
      </div>
    </div>
  )
}

function Summary({ page, onLate }: { page: CashPage; onLate: () => void }) {
  const t = page.totals
  const tiles: Array<{ label: string; value: string; color?: string; hint?: string; onClick?: () => void }> = [
    { label: tx('À encaisser'), value: fmtDh(t.unpaidAmount), hint: tx('{0} colis livrés, pas encore payés', [nf(t.unpaidCount)]) },
    { label: tx('En retard'), value: fmtDh(t.lateAmount), color: t.lateCount > 0 ? 'var(--warning)' : undefined,
      hint: t.lateCount > 0 ? tx('{0} colis pas payés dans le délai du transporteur', [nf(t.lateCount)]) : tx('Rien en retard'),
      onClick: t.lateCount > 0 ? onLate : undefined },
    { label: tx('Plus ancien colis à encaisser'), value: t.oldestDays === null ? '—' : t.oldestDays === 1 ? tx('1 jour') : tx('{0} jours', [nf(t.oldestDays)]),
      hint: tx('depuis la livraison') },
    { label: tx('Encaissé'), value: fmtDh(t.paidAmount), hint: tx('{0} colis payés par les transporteurs', [nf(t.paidCount)]) },
  ]
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
      {tiles.map((x) => {
        const body = (
          <>
            <div style={muted}>{x.label}</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: x.color ?? 'var(--text)', marginTop: 4 }} dir="ltr">{x.value}</div>
            {x.hint && <div style={{ ...muted, fontSize: 11.5, marginTop: 2, color: x.color ?? 'var(--text-muted)' }}>{x.hint}</div>}
          </>
        )
        return x.onClick ? (
          <button key={x.label} type="button" onClick={x.onClick} style={{ ...card, padding: 14, textAlign: 'start', cursor: 'pointer' }}>{body}</button>
        ) : <div key={x.label} style={{ ...card, padding: 14 }}>{body}</div>
      })}
    </div>
  )
}

function CarrierCard({ c, active, ready, onFilter, onRecord, onDelay }: { c: CarrierCash; active: boolean; ready: boolean; onFilter: () => void; onRecord: () => void; onDelay: () => void }) {
  return (
    <div style={{ ...card, padding: 14, display: 'flex', flexDirection: 'column', gap: 10, borderColor: active ? 'var(--brand)' : 'var(--border)' }}>
      <button type="button" onClick={onFilter} aria-pressed={active} style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'start', color: 'var(--text)' }}>
        {c.carrier === NO_CARRIER
          ? <span style={{ width: 28, height: 28, borderRadius: 8, background: 'var(--bg)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Banknote size={16} strokeWidth={1.8} color="var(--text-muted)" /></span>
          : <BrandLogo id={c.carrier} name={cName(c.carrier)} kind="carrier" size={28} />}
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 14, fontWeight: 700 }}>{cName(c.carrier)}</span>
          <span style={{ display: 'block', ...muted }}>{c.unpaidCount > 0 ? tx('{0} colis à encaisser', [nf(c.unpaidCount)]) : tx('Tout est payé')}</span>
        </span>
        <span style={{ fontSize: 17, fontWeight: 700, color: c.unpaidAmount > 0 ? 'var(--text)' : 'var(--success)' }} dir="ltr">{fmtDh(c.unpaidAmount)}</span>
      </button>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', ...muted }}>
        {c.lateCount > 0 && <Badge text={tx('{0} en retard · {1}', [nf(c.lateCount), fmtDh(c.lateAmount)])} tone="var(--warning)" icon={<Clock size={11} strokeWidth={2} />} />}
        {c.oldestDays !== null && <span>{tx('Plus ancien : {0}', [ageText(c.oldestDays)])}</span>}
        {c.paidCount > 0 && <span>{tx('Payé : {0}', [fmtDh(c.paidAmount)])}</span>}
      </div>
      <button type="button" onClick={onDelay} disabled={!ready} title={ready ? tx('Modifier le délai') : undefined}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, alignSelf: 'flex-start', background: 'none', border: 'none', padding: 0, cursor: ready ? 'pointer' : 'default', ...muted }}>
        <Clock size={12} strokeWidth={1.8} />{tx('En retard après {0} jours', [c.lateDays])}{ready && <Pencil size={11} strokeWidth={1.8} />}
      </button>
      {ready && c.unpaidCount > 0 && (
        <button type="button" onClick={onRecord} style={{ ...btn, alignSelf: 'flex-start' }}><Banknote size={14} strokeWidth={1.8} />{tx('Enregistrer un versement')}</button>
      )}
    </div>
  )
}

function CashLine({ r, isMobile, checkable, checked, onToggle }: { r: CashRow; isMobile: boolean; checkable: boolean; checked: boolean; onToggle: () => void }) {
  return (
    <div style={{ display: 'flex', gap: 12, padding: '12px 16px', borderBottom: '1px solid var(--border)', alignItems: 'center', background: checked ? 'color-mix(in srgb, var(--brand) 6%, transparent)' : undefined }}>
      {checkable
        ? <input type="checkbox" checked={checked} onChange={onToggle} aria-label={tx('Sélectionner {0}', [`#${r.ref}`])} style={{ flexShrink: 0 }} />
        : <span style={{ width: 13, flexShrink: 0 }} />}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <Link href={`/orders/${r.id}`} style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)', textDecoration: 'none' }} dir="ltr">#{r.ref}</Link>
          {r.paid && <Badge text={r.paidAt ? tx('Payé le {0}', [fmtDate(r.paidAt)]) : tx('Payé')} tone="var(--success)" />}
          {r.late && <Badge text={tx('En retard')} tone="var(--warning)" icon={<Clock size={11} strokeWidth={2} />} />}
          <span style={{ fontSize: 13, color: 'var(--text)' }} dir="auto">{[r.customerName, r.city].filter(Boolean).join(' · ')}</span>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', ...muted }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {r.carrier !== NO_CARRIER && <BrandLogo id={r.carrier} name={cName(r.carrier)} kind="carrier" size={18} />}{cName(r.carrier)}
          </span>
          {r.trackingCode && <span dir="ltr" style={mono}>{r.trackingCode}</span>}
          {r.deliveredAt && <span>{tx('Livré {0}', [ageText(r.days)])}</span>}
        </div>
      </div>
      <div style={{ fontSize: isMobile ? 14 : 15, fontWeight: 700, color: 'var(--text)', flexShrink: 0 }} dir="ltr">{fmtDh(r.amount)}</div>
    </div>
  )
}

function PaymentHistory({ settlements, isMobile, canCancel, onCancel }: { settlements: Settlement[]; isMobile: boolean; canCancel: boolean; onCancel: (s: Settlement) => void }) {
  if (!settlements.length) return null
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <History size={17} strokeWidth={1.8} color="var(--text-muted)" />
        <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)', margin: 0 }}>{tx('Versements enregistrés')}</h2>
      </div>
      <div style={{ ...card, overflow: 'hidden' }}>
        {settlements.map((s) => {
          const off = !!s.canceledAt
          return (
            <div key={s.id} style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 8 : 16, padding: '12px 16px', borderBottom: '1px solid var(--border)', alignItems: isMobile ? 'stretch' : 'center', opacity: off ? 0.6 : 1 }}>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)', textDecoration: off ? 'line-through' : undefined }}>{cName(s.carrier)}</span>
                  <span style={muted}>{fmtDate(dayOnly(s.receivedOn))}</span>
                  {s.kind === 'opening' && <Badge text={tx('Déjà encaissé avant Sellio')} tone="var(--text-muted)" />}
                  {off && <Badge text={tx('Annulé')} tone="var(--destructive)" />}
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', ...muted }}>
                  <span>{s.ordersCount === 1 ? tx('1 colis') : tx('{0} colis', [nf(s.ordersCount)])}</span>
                  {s.kind === 'payment' && <span>{tx('Encaissé par le transporteur : {0}', [fmtDh(s.codTotal)])}</span>}
                  {s.kind === 'payment' && s.fees !== 0 && <span style={{ color: s.fees > 0 ? 'var(--text)' : 'var(--success)' }}>{s.fees > 0 ? tx('Frais retenus : {0}', [fmtDh(s.fees)]) : tx('Reçu en plus : {0}', [fmtDh(-s.fees)])}</span>}
                  {s.reference && <span dir="ltr" style={mono}>{s.reference}</span>}
                  {s.note && s.kind === 'payment' && <span dir="auto">{s.note}</span>}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, justifyContent: isMobile ? 'space-between' : 'flex-end' }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }} dir="ltr">{fmtDh(s.amount)}</div>
                {canCancel && !off && (
                  <button type="button" onClick={() => onCancel(s)} aria-label={tx('Annuler ce versement')} title={tx('Annuler ce versement')} style={{ ...btn, width: 34, padding: 0 }}>
                    <Undo2 size={15} strokeWidth={1.8} />
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function Badge({ text, tone, icon }: { text: string; tone: string; icon?: React.ReactNode }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 9px', borderRadius: 999, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap',
      background: `color-mix(in srgb, ${tone} 14%, transparent)`, color: tone }}>{icon}{text}</span>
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
      <div onClick={(e) => e.stopPropagation()} style={{ ...card, maxWidth: wide ? 560 : 440, width: '100%', padding: 20, display: 'flex', flexDirection: 'column', gap: 14, maxHeight: '90vh', overflow: 'auto' }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <div style={{ flex: 1, fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>{title}</div>
          <button type="button" onClick={onClose} disabled={saving} aria-label={tx('Fermer')} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 2 }}><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

function RecordDialog({ carrier, initial, onClose, onDone, onStale }: {
  carrier: string; initial: CashRow[]; onClose: () => void
  onDone: (r: { orders: number; unchanged: boolean }) => void; onStale: () => void
}) {
  // One idempotency key per dialog: a double click or a retry after a network error records the payment once.
  const [id] = useState(newPaymentId)
  const [rows, setRows] = useState<CashRow[]>(initial)
  const [amount, setAmount] = useState(initial.length ? String(paymentMath(initial, null).cod) : '')
  const [day, setDay] = useState(today)
  const [reference, setReference] = useState('')
  const [note, setNote] = useState('')
  const [codes, setCodes] = useState('')
  const [matching, setMatching] = useState(false)
  const [match, setMatch] = useState<MatchResult | null>(null)
  const [saving, setSaving] = useState(false)
  const received = parseAmount(amount)
  const m = paymentMath(rows, received)
  const dayOk = /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= '2020-01-01' && day <= today()
  const canSave = rows.length > 0 && rows.length <= MAX_ORDERS && received !== null && dayOk && !saving

  async function findCodes() {
    if (!codes.trim()) return
    setMatching(true)
    try {
      const r = await cashApi.match(carrier, codes)
      setMatch(r)
      setRows((prev) => {
        const next = mergeRows(prev, r.items)
        // The amount follows the parcels until the merchant types their own.
        if (!amount || parseAmount(amount) === paymentMath(prev, null).cod) setAmount(String(paymentMath(next, null).cod))
        return next
      })
      if (r.items.length) setCodes('')
    } catch (e) { toast.error(errText(e, tx('Échec de la recherche'))) }
    finally { setMatching(false) }
  }

  async function save() {
    if (!canSave || received === null) return
    setSaving(true)
    try {
      const r = await cashApi.record({
        id, carrier, receivedOn: day, amount: received, orders: rows.map((x) => x.id),
        reference: reference.trim() || null, note: note.replace(/\s+/g, ' ').trim() || null,
      })
      onDone(r)
    } catch (e) {
      toast.error(errText(e, tx('Échec de l’enregistrement')))
      if (stale(e)) onStale(); else setSaving(false)
    }
  }

  return (
    <Dialog title={tx('Versement de {0}', [cName(carrier)])} onClose={onClose} saving={saving} wide>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={label}>{tx('Montant reçu (DH)')}</span>
          <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" dir="ltr" placeholder="0" aria-invalid={!!amount && received === null}
            style={{ ...input, borderColor: amount && received === null ? 'var(--destructive)' : 'var(--border)' }} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={label}>{tx('Date du versement')}</span>
          <input type="date" value={day} max={today()} min="2020-01-01" onChange={(e) => setDay(e.target.value)} style={input} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={label}>{tx('Référence (optionnel)')}</span>
          <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={REFERENCE_MAX} dir="ltr" placeholder={tx('N° de virement ou de relevé')} style={input} />
        </label>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={label}>{tx('Colis couverts par ce versement')}</span>
        {rows.length === 0 ? (
          <div style={{ ...muted, lineHeight: 1.5 }}>{tx('Aucun colis choisi. Collez les codes du relevé du transporteur ci-dessous, ou fermez et cochez les colis dans la liste.')}</div>
        ) : (
          <div style={{ border: '1px solid var(--border)', borderRadius: 10, maxHeight: 180, overflow: 'auto' }}>
            {rows.map((r) => (
              <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', borderBottom: '1px solid var(--border)', fontSize: 12.5 }}>
                <span style={{ fontWeight: 600, color: 'var(--text)' }} dir="ltr">#{r.ref}</span>
                <span style={{ ...muted, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} dir="auto">{[r.customerName, r.trackingCode].filter(Boolean).join(' · ')}</span>
                <span style={{ fontWeight: 600, color: 'var(--text)' }} dir="ltr">{fmtDh(r.amount)}</span>
                <button type="button" onClick={() => setRows((p) => p.filter((x) => x.id !== r.id))} aria-label={tx('Retirer {0}', [`#${r.ref}`])} disabled={saving}
                  style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 2 }}><X size={14} /></button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={label}>{tx('Ajouter depuis le relevé du transporteur')}</span>
        <textarea value={codes} onChange={(e) => setCodes(e.target.value)} rows={3} dir="ltr" spellCheck={false}
          placeholder={tx('Collez les codes de suivi (ou n° de commande), un par ligne ou copiés depuis Excel')}
          style={{ ...input, ...mono, height: 'auto', padding: '8px 12px', resize: 'vertical' }} />
        <button type="button" onClick={findCodes} disabled={matching || !codes.trim() || saving} style={{ ...btn, alignSelf: 'flex-start', opacity: matching || !codes.trim() ? 0.6 : 1 }}>
          {matching ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} strokeWidth={1.8} />}{tx('Trouver les colis')}
        </button>
        {match && <MatchFeedback m={match} />}
      </div>

      <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 12, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
        <Line k={tx('Encaissé par le transporteur ({0} colis)', [nf(rows.length)])} v={fmtDh(m.cod)} />
        <Line k={tx('Montant reçu')} v={received === null ? '—' : fmtDh(received)} />
        {m.fees !== null && m.fees !== 0 && (
          <Line strong k={m.fees > 0 ? tx('Frais retenus par le transporteur') : tx('Reçu en plus')}
            v={`${fmtDh(Math.abs(m.fees))}${m.fees > 0 && m.feesPct !== null ? ` (${m.feesPct} %)` : ''}`}
            color={m.fees > 0 && (m.feesPct ?? 0) > 30 ? 'var(--warning)' : undefined} />
        )}
        {m.fees !== null && m.fees > 0 && (m.feesPct ?? 0) > 30 && (
          <div style={{ ...muted, color: 'var(--warning)' }}>{tx('Plus de 30 % retenus : vérifiez le montant et les colis avant d’enregistrer.')}</div>
        )}
      </div>

      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={label}>{tx('Note (optionnel)')}</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={NOTE_MAX} placeholder={tx('Ex. : virement du lundi, frais de retour déduits')} style={input} />
      </label>

      <div style={{ ...muted, lineHeight: 1.5 }}>{tx('Ces colis passent en « payé ». En cas d’erreur, vous pourrez annuler ce versement.')}</div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" onClick={onClose} disabled={saving} style={btn}>{tx('Annuler')}</button>
        <button type="button" onClick={save} disabled={!canSave} style={{ ...primary, opacity: canSave ? 1 : 0.5 }}>
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Banknote size={15} strokeWidth={1.8} />}{tx('Enregistrer le versement')}
        </button>
      </div>
    </Dialog>
  )
}

function Line({ k, v, strong, color }: { k: string; v: string; strong?: boolean; color?: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, color: color ?? 'var(--text)', fontWeight: strong ? 700 : 400 }}>
      <span>{k}</span><span dir="ltr">{v}</span>
    </div>
  )
}

function MatchFeedback({ m }: { m: MatchResult }) {
  const lines: Array<{ text: string; tone: string }> = []
  lines.push({ text: m.items.length ? tx('{0} colis ajoutés ({1})', [nf(m.items.length), fmtDh(m.amount)]) : tx('Aucun nouveau colis trouvé'), tone: m.items.length ? 'var(--success)' : 'var(--text-muted)' })
  const list = (codes: string[]) => (codes.length > 6 ? `${codes.slice(0, 6).join(', ')}… (+${codes.length - 6})` : codes.join(', '))
  if (m.alreadyPaid.length) lines.push({ text: tx('Déjà payés : {0}', [list(m.alreadyPaid.map((x) => `#${x.ref}`))]), tone: 'var(--text-muted)' })
  if (m.otherCarrier.length) lines.push({ text: tx('Autre transporteur : {0}', [list(m.otherCarrier.map((x) => `${x.code} (${cName(x.carrier)})`))]), tone: 'var(--warning)' })
  if (m.notDelivered.length) lines.push({ text: tx('Pas encore livrés dans Sellio : {0}', [list(m.notDelivered)]), tone: 'var(--warning)' })
  if (m.ambiguous.length) lines.push({ text: tx('Plusieurs commandes avec ce code, cochez la bonne dans la liste : {0}', [list(m.ambiguous)]), tone: 'var(--warning)' })
  if (m.unknown.length) lines.push({ text: tx('Introuvables : {0}', [list(m.unknown)]), tone: 'var(--destructive)' })
  return (
    <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 12.5, lineHeight: 1.45 }}>
      {lines.map((l) => <div key={l.text} style={{ color: l.tone }} dir="auto">{l.text}</div>)}
    </div>
  )
}

function OpeningDialog({ carriers, onClose, onDone }: { carriers: CarrierCash[]; onClose: () => void; onDone: () => void }) {
  const [carrier, setCarrier] = useState(carriers[0]?.carrier ?? '')
  const [before, setBefore] = useState(today)
  const [saving, setSaving] = useState(false)
  const ok = !!carrier && /^\d{4}-\d{2}-\d{2}$/.test(before) && before <= today() && !saving

  async function go() {
    if (!ok) return
    setSaving(true)
    try {
      const r = await cashApi.opening(carrier, before)
      toast.success(tx('{0} colis de {1} marqués déjà encaissés ({2})', [nf(r.orders), cName(carrier), fmtDh(r.codTotal)]))
      if (r.remaining > 0) toast.warning(tx('{0} colis restent : relancez pour les marquer aussi.', [nf(r.remaining)]))
      onDone()
    } catch (e) { toast.error(errText(e, tx('Échec de l’enregistrement'))); setSaving(false) }
  }

  return (
    <Dialog title={tx('Déjà encaissé avant Sellio')} onClose={onClose} saving={saving}>
      <div style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.6 }}>
        {tx('Marque comme payés tous les colis de ce transporteur livrés avant la date choisie. Le montant reçu est compté égal à l’argent encaissé, sans frais. À faire une fois, au départ.')}
      </div>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={label}>{tx('Transporteur')}</span>
        <select value={carrier} onChange={(e) => setCarrier(e.target.value)} style={input}>
          {carriers.map((c) => <option key={c.carrier} value={c.carrier}>{tx('{0} : {1} colis à encaisser', [cName(c.carrier), nf(c.unpaidCount)])}</option>)}
        </select>
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={label}>{tx('Livrés avant le')}</span>
        <input type="date" value={before} max={today()} min="2020-01-02" onChange={(e) => setBefore(e.target.value)} style={input} />
        <span style={muted}>{tx('Choisissez le jour du dernier versement reçu de ce transporteur.')}</span>
      </label>
      <div style={{ ...muted, lineHeight: 1.5 }}>{tx('Vous pourrez annuler cette opération dans l’historique des versements.')}</div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" onClick={onClose} disabled={saving} style={btn}>{tx('Annuler')}</button>
        <button type="button" onClick={go} disabled={!ok} style={{ ...primary, opacity: ok ? 1 : 0.5 }}>
          {saving && <Loader2 size={14} className="animate-spin" />}{tx('Marquer comme encaissés')}
        </button>
      </div>
    </Dialog>
  )
}

function LateDaysDialog({ c, min, max, onClose, onDone }: { c: CarrierCash; min: number; max: number; onClose: () => void; onDone: (days: number) => void }) {
  const [value, setValue] = useState(String(c.lateDays))
  const [saving, setSaving] = useState(false)
  const days = parseLateDays(value, min, max)
  async function go() {
    if (days === null) return
    setSaving(true)
    try { onDone((await cashApi.lateDays(c.carrier, days)).lateDays) }
    catch (e) { toast.error(errText(e, tx('Échec de l’enregistrement'))); setSaving(false) }
  }
  return (
    <Dialog title={tx('Délai de paiement : {0}', [cName(c.carrier)])} onClose={onClose} saving={saving}>
      <div style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.6 }}>
        {tx('Chaque transporteur paie à son rythme. Un colis livré et pas encore payé passe « en retard » après ce nombre de jours.')}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); go() }} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={label}>{tx('En retard après (jours)')}</span>
          <input value={value} onChange={(e) => setValue(e.target.value)} inputMode="numeric" type="number" min={min} max={max} step={1} autoFocus dir="ltr"
            aria-invalid={days === null} style={{ ...input, maxWidth: 140, borderColor: days === null ? 'var(--destructive)' : 'var(--border)' }} />
        </label>
        <span style={{ ...muted, color: days === null ? 'var(--destructive)' : 'var(--text-muted)' }}>{tx('Entre {0} et {1} jours. Par défaut : 7.', [min, max])}</span>
      </form>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" onClick={onClose} disabled={saving} style={btn}>{tx('Annuler')}</button>
        <button type="button" onClick={go} disabled={saving || days === null} style={{ ...primary, opacity: saving || days === null ? 0.5 : 1 }}>
          {saving && <Loader2 size={14} className="animate-spin" />}{tx('Enregistrer')}
        </button>
      </div>
    </Dialog>
  )
}

function CancelDialog({ s, onClose, onDone, onStale }: { s: Settlement; onClose: () => void; onDone: (orders: number) => void; onStale: () => void }) {
  const [saving, setSaving] = useState(false)
  async function go() {
    setSaving(true)
    try { onDone((await cashApi.cancel(s.id)).orders) }
    catch (e) { toast.error(errText(e, tx('Échec de l’annulation'))); if (stale(e)) onStale(); else setSaving(false) }
  }
  return (
    <Dialog title={tx('Annuler ce versement ?')} onClose={onClose} saving={saving}>
      <div style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.6 }}>
        <div style={{ fontWeight: 600 }}>{tx('{0} · {1} · {2}', [cName(s.carrier), fmtDate(dayOnly(s.receivedOn)), fmtDh(s.amount)])}</div>
        <div>{s.ordersCount === 1 ? tx('Le colis repasse « à encaisser ».') : tx('Les {0} colis repassent « à encaisser ».', [nf(s.ordersCount)])}</div>
        <div style={muted}>{tx('Le versement reste dans l’historique, marqué annulé.')}</div>
      </div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" onClick={onClose} disabled={saving} style={btn}>{tx('Garder')}</button>
        <button type="button" onClick={go} disabled={saving} style={{ ...danger, opacity: saving ? 0.6 : 1 }}>
          {saving && <Loader2 size={14} className="animate-spin" />}{tx('Annuler le versement')}
        </button>
      </div>
    </Dialog>
  )
}
