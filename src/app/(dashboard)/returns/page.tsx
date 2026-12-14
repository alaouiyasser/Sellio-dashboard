'use client'

// Returns: every returned order, from « retourné » at the carrier until the merchant has the parcel in hand.
// « Colis reçu » puts the Sellio store pieces back in stock (once); « Perdu / endommagé » closes it, stock unchanged.
// A carrier label can be scanned (USB / Bluetooth scanner in the field, or the phone camera where the browser can).
// API: /api/returns (sellio/apps/api/src/modules/returns/returns.service.ts). Rules: lib/returns.ts.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  AlertTriangle, Camera, CheckCircle2, Clock, Info, Loader2, PackageCheck, PackageX, RotateCw, ScanBarcode, Search, Truck, Undo2, X,
} from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import BrandLogo from '@/components/common/BrandLogo'
import { returnsApi, ReturnsApiError } from '@/lib/returns-api'
import {
  EMPTY_TEXT, NOTE_MAX, SCAN_FORMATS, STATE_BADGE, STATE_LABEL, STATE_TONE, afterClose, cameraScanSupported, carrierName, normalizeCode,
  pieces, type ReturnRow, type ReturnState, type ReturnsPage, type ScanResult,
} from '@/lib/returns'
import { fmtDh } from '@/lib/storefront'
import { fmtDate } from '@/lib/tz'
import { tx, intlLocale } from '@/lib/i18n'
import { useIsMobile } from '@/hooks/useIsMobile'

const card: React.CSSProperties = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 14 }
const input: React.CSSProperties = { height: 36, padding: '0 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 13, outline: 'none' }
const btn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, height: 34, padding: '0 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }
const primary: React.CSSProperties = { ...btn, background: 'var(--brand)', borderColor: 'var(--brand)', color: '#fff' }
const danger: React.CSSProperties = { ...btn, background: 'var(--destructive)', borderColor: 'var(--destructive)', color: '#fff' }
const muted: React.CSSProperties = { fontSize: 12, color: 'var(--text-muted)' }
const nf = (n: number) => new Intl.NumberFormat(intlLocale()).format(n)
const TABS: Array<ReturnState | 'all'> = ['pending', 'received', 'lost', 'archived', 'all']
const SOURCE_NAME: Record<string, string> = { youcan: 'YouCan', shopify: 'Shopify', woocommerce: 'WooCommerce' }

type Query = { state: ReturnState | 'all'; carrier: string; q: string }
type Load = { state: 'loading' } | { state: 'error'; message: string; key: string } | { state: 'ready'; page: ReturnsPage; key: string }
const keyOf = (q: Query) => JSON.stringify(q)
const errText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback)

async function fetchPage(q: Query): Promise<Load> {
  const key = keyOf(q)
  try {
    return { state: 'ready', key, page: await returnsApi.list({ state: q.state, carrier: q.carrier || undefined, q: q.q }) }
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

export default function ReturnsPage() {
  const isMobile = useIsMobile()
  const [tab, setTab] = useState<ReturnState | 'all'>('pending')
  const [carrier, setCarrier] = useState('')
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [confirming, setConfirming] = useState<ReturnRow | null>(null)
  const [losing, setLosing] = useState<ReturnRow | null>(null)
  const query = useMemo<Query>(() => ({ state: tab, carrier, q }), [tab, carrier, q])
  const busy = load.state === 'loading' || load.key !== keyOf(query)

  // Search goes to the API 300 ms after the last key.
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

  function closed(id: string, to: 'received' | 'lost', note: string | null = null) {
    setLoad((l) => (l.state === 'ready' ? { ...l, page: afterClose(l.page, id, to, new Date().toISOString(), note) } : l))
    refresh()
  }

  async function onScan(code: string): Promise<ScanResult | string> {
    try {
      const r = await returnsApi.scan(code)
      if (!r.already) closed(r.order.id, 'received')
      return r
    } catch (e) {
      return errText(e, tx('Échec du scan'))
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <PageHeader title={tx('Retours')} subtitle={tx('Chaque colis retourné, jusqu’à ce qu’il soit de retour chez vous.')} />
      <div style={{ flex: 1, overflow: 'auto', padding: isMobile ? 16 : 24, display: 'flex', flexDirection: 'column', gap: 20 }}>
        {load.state === 'loading' && <Spinner />}

        {load.state === 'error' && !page && (
          <div role="alert" style={{ ...card, padding: 24, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, textAlign: 'center' }}>
            <AlertTriangle size={22} strokeWidth={1.8} color="var(--destructive)" />
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>{tx('Les retours n’ont pas pu être chargés')}</div>
            <div style={muted}>{load.message}</div>
            <button type="button" onClick={() => { setLoad({ state: 'loading' }); fetchPage(query).then(setLoad) }} style={btn}><RotateCw size={14} strokeWidth={1.8} />{tx('Réessayer')}</button>
          </div>
        )}

        {page && (
          <>
            {!page.ready && (
              <div role="status" style={{ ...card, padding: '12px 14px', display: 'flex', gap: 10, alignItems: 'flex-start', borderColor: 'color-mix(in srgb, var(--brand) 35%, var(--border))' }}>
                <Info size={16} strokeWidth={1.8} color="var(--brand)" style={{ flexShrink: 0, marginTop: 1 }} />
                <span style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.5 }}>{tx('Le suivi des retours arrive très bientôt. Vous voyez déjà vos retours ; « Colis reçu » et le scan s’activeront dans quelques minutes.')}</span>
              </div>
            )}

            <Summary page={page} onLate={() => setTab('pending')} />
            {page.ready && <ScanCard onScan={onScan} />}

            <div role="tablist" aria-label={tx('Retours')} style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--border)', overflowX: 'auto' }}>
              {TABS.map((id) => {
                const n = id === 'all' ? Object.values(page.counts).reduce((s, x) => s + x, 0) : page.counts[id]
                return (
                  <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                    style={{ ...btn, border: 'none', borderRadius: 0, height: 38, flexShrink: 0, borderBottom: `2px solid ${tab === id ? 'var(--brand)' : 'transparent'}`, color: tab === id ? 'var(--brand)' : 'var(--text-muted)' }}>
                    {id === 'all' ? tx('Tous') : tx(STATE_LABEL[id])} <span style={{ opacity: 0.75 }}>{nf(n)}</span>
                  </button>
                )
              })}
            </div>

            <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 380 }}>
                  <Search size={14} strokeWidth={1.8} color="var(--text-muted)" style={{ position: 'absolute', insetInlineStart: 11, top: 11 }} />
                  <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tx('N° de commande, client, téléphone, ville, code colis')} aria-label={tx('Rechercher')}
                    style={{ ...input, width: '100%', paddingInlineStart: 32 }} />
                </div>
                {page.carriers.length > 0 && (
                  <select value={carrier} onChange={(e) => setCarrier(e.target.value)} aria-label={tx('Transporteur')} style={{ ...input, minWidth: 180 }}>
                    <option value="">{tx('Tous les transporteurs')}</option>
                    {page.carriers.map((c) => <option key={c.name} value={c.name}>{carrierName(c.name)} ({nf(c.count)})</option>)}
                    <option value="none">{tx('Sans transporteur')}</option>
                  </select>
                )}
                {busy && <Loader2 size={16} strokeWidth={1.8} className="animate-spin" color="var(--text-muted)" aria-label={tx('Chargement')} />}
              </div>

              <div style={{ ...card, overflow: 'hidden', opacity: busy ? 0.6 : 1, transition: 'opacity .15s' }}>
                {page.items.length === 0 ? (
                  <Empty tab={tab} filtered={!!q || !!carrier} />
                ) : page.items.map((r) => (
                  <ReturnLine key={r.id} r={r} isMobile={isMobile} ready={page.ready}
                    onReceived={() => setConfirming(r)} onLost={() => setLosing(r)} />
                ))}
              </div>
              {page.total > page.items.length && (
                <div style={{ ...muted, textAlign: 'center' }}>{tx('{0} retours affichés sur {1} : affinez avec la recherche ou le transporteur.', [nf(page.items.length), nf(page.total)])}</div>
              )}
            </section>
          </>
        )}
      </div>

      {confirming && <ReceivedDialog r={confirming} onClose={() => setConfirming(null)}
        onDone={(restored) => {
          toast.success(restored > 0 ? tx('Colis reçu : {0} pièces remises en stock', [restored]) : tx('Colis reçu'))
          closed(confirming.id, 'received'); setConfirming(null)
        }} onStale={() => { setConfirming(null); refresh() }} />}
      {losing && <LostDialog r={losing} onClose={() => setLosing(null)}
        onDone={(note) => { toast.success(tx('Retour marqué perdu ou endommagé')); closed(losing.id, 'lost', note); setLosing(null) }}
        onStale={() => { setLosing(null); refresh() }} />}
    </div>
  )
}

function Spinner() {
  return <div style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}><Loader2 size={20} className="animate-spin" style={{ display: 'inline' }} aria-label={tx('Chargement')} /></div>
}

function Empty({ tab, filtered }: { tab: ReturnState | 'all'; filtered: boolean }) {
  const Icon = tab === 'pending' ? Truck : tab === 'received' ? PackageCheck : tab === 'lost' ? PackageX : Undo2
  return (
    <div style={{ padding: 32, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, textAlign: 'center' }}>
      <span style={{ color: 'var(--text-muted)' }}><Icon size={22} strokeWidth={1.8} /></span>
      <div style={{ ...muted, fontSize: 13, maxWidth: 440, lineHeight: 1.5 }}>
        {filtered ? tx('Aucun retour ne correspond à votre recherche.') : tx(EMPTY_TEXT[tab])}
      </div>
    </div>
  )
}

function Summary({ page, onLate }: { page: ReturnsPage; onLate: () => void }) {
  const p = page.pending
  const tiles: Array<{ label: string; value: string; color?: string; hint?: string; onClick?: () => void }> = [
    { label: tx('En route vers vous'), value: nf(p.count), hint: p.late > 0 ? tx('dont {0} depuis plus de {1} jours', [nf(p.late), page.lateDays]) : undefined,
      color: p.late > 0 ? 'var(--warning)' : undefined, onClick: p.late > 0 ? onLate : undefined },
    { label: tx('Valeur en route'), value: fmtDh(p.value), hint: tx('Total des commandes retournées') },
    { label: tx('Pièces à remettre en stock'), value: nf(p.pieces), hint: tx('Boutique Sellio, à la réception') },
    { label: tx('Reçus'), value: nf(page.counts.received), hint: page.counts.lost > 0 ? tx('{0} perdus ou endommagés', [nf(page.counts.lost)]) : undefined },
  ]
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
      {tiles.map((t) => {
        const body = (
          <>
            <div style={{ ...muted }}>{t.label}</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: t.color ?? 'var(--text)', marginTop: 4 }} dir="ltr">{t.value}</div>
            {t.hint && <div style={{ ...muted, fontSize: 11.5, marginTop: 2, color: t.color ?? 'var(--text-muted)' }}>{t.hint}</div>}
          </>
        )
        return t.onClick ? (
          <button key={t.label} type="button" onClick={t.onClick} style={{ ...card, padding: 14, textAlign: 'start', cursor: 'pointer' }}>{body}</button>
        ) : <div key={t.label} style={{ ...card, padding: 14 }}>{body}</div>
      })}
    </div>
  )
}

type ScanState = { kind: 'idle' } | { kind: 'busy' } | { kind: 'ok'; r: ScanResult } | { kind: 'error'; message: string }

function ScanCard({ onScan }: { onScan: (code: string) => Promise<ScanResult | string> }) {
  const [code, setCode] = useState('')
  const [st, setSt] = useState<ScanState>({ kind: 'idle' })
  const [camera, setCamera] = useState(false)
  const [canCamera, setCanCamera] = useState(false)
  const ref = useRef<HTMLInputElement>(null)

  useEffect(() => { Promise.resolve(cameraScanSupported()).then(setCanCamera) }, [])

  const run = useCallback(async (raw: string) => {
    if (!normalizeCode(raw)) { setSt({ kind: 'error', message: tx('Code illisible, réessayez ou tapez-le') }); return }
    setSt({ kind: 'busy' })
    const r = await onScan(raw)
    setSt(typeof r === 'string' ? { kind: 'error', message: r } : { kind: 'ok', r })
    setCode('')
    ref.current?.focus()
  }, [onScan])

  return (
    <div style={{ ...card, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <ScanBarcode size={18} strokeWidth={1.8} color="var(--brand)" />
        <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>{tx('Scanner un colis retourné')}</div>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); if (st.kind !== 'busy') run(code) }} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <input ref={ref} value={code} onChange={(e) => setCode(e.target.value)} dir="ltr" autoComplete="off" spellCheck={false}
          placeholder={tx('Scannez l’étiquette ou tapez le code du colis')} aria-label={tx('Code du colis')}
          style={{ ...input, flex: '1 1 240px', height: 40, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }} />
        <button type="submit" disabled={st.kind === 'busy' || !code.trim()} style={{ ...primary, height: 40, opacity: st.kind === 'busy' || !code.trim() ? 0.6 : 1 }}>
          {st.kind === 'busy' ? <Loader2 size={14} className="animate-spin" /> : <PackageCheck size={15} strokeWidth={1.8} />}{tx('Marquer reçu')}
        </button>
        {canCamera && (
          <button type="button" onClick={() => setCamera(true)} style={{ ...btn, height: 40 }}><Camera size={15} strokeWidth={1.8} />{tx('Caméra')}</button>
        )}
      </form>
      <div style={{ ...muted, lineHeight: 1.5 }}>
        {tx('Un lecteur code-barres (USB ou Bluetooth) marche directement : cliquez dans le champ puis scannez. Le code est comparé au numéro de suivi du colis, puis au numéro de commande.')}
      </div>
      <ScanFeedback st={st} />
      {camera && <CameraScanner onCode={run} onClose={() => { setCamera(false); ref.current?.focus() }} />}
    </div>
  )
}

function ScanFeedback({ st }: { st: ScanState }) {
  if (st.kind === 'idle' || st.kind === 'busy') return null
  if (st.kind === 'error') {
    return <div role="alert" style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, color: 'var(--destructive)' }}><AlertTriangle size={15} strokeWidth={1.8} />{st.message}</div>
  }
  const { r } = st
  const who = [`#${r.order.ref}`, r.order.customerName, r.order.city].filter(Boolean).join(' · ')
  return (
    <div role="status" style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13, color: r.already ? 'var(--text)' : 'var(--success)' }}>
      {r.already ? <Info size={15} strokeWidth={1.8} style={{ marginTop: 2 }} /> : <CheckCircle2 size={15} strokeWidth={1.8} style={{ marginTop: 2 }} />}
      <span>
        {r.already ? tx('Déjà marqué reçu : {0}', [who]) : tx('Colis reçu : {0}', [who])}
        {!r.already && r.restored > 0 && <> · <b>{tx('{0} pièces remises en stock', [r.restored])}</b></>}
      </span>
    </div>
  )
}

// Camera scanning (BarcodeDetector): keeps scanning so a pile of parcels goes fast; the same code is ignored for 8 s.
function CameraScanner({ onCode, onClose }: { onCode: (code: string) => Promise<void>; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState('')
  const [last, setLast] = useState('')

  useEffect(() => {
    let stream: MediaStream | null = null
    let timer: ReturnType<typeof setTimeout> | null = null
    let stopped = false
    const seen = new Map<string, number>()
    const start = async () => {
      try {
        const BD = (window as unknown as { BarcodeDetector: { new(o: { formats: string[] }): { detect(v: HTMLVideoElement): Promise<Array<{ rawValue: string }>> }; getSupportedFormats?: () => Promise<string[]> } }).BarcodeDetector
        const supported = BD.getSupportedFormats ? await BD.getSupportedFormats() : SCAN_FORMATS
        const formats = SCAN_FORMATS.filter((f) => supported.includes(f))
        const detector = new BD({ formats: formats.length ? formats : supported })
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
        if (stopped) { stream.getTracks().forEach((t) => t.stop()); return }
        if (video.current) { video.current.srcObject = stream; await video.current.play().catch(() => {}) }
        const tick = async () => {
          if (stopped || !video.current) return
          try {
            const found = await detector.detect(video.current)
            const raw = found.map((f) => f.rawValue).find((v) => normalizeCode(v))
            const key = raw ? normalizeCode(raw)! : ''
            if (raw && Date.now() - (seen.get(key) ?? 0) > 8000) {
              seen.set(key, Date.now())
              setLast(raw)
              navigator.vibrate?.(60)
              await onCode(raw)
            }
          } catch { /* frame not ready */ }
          if (!stopped) timer = setTimeout(tick, 250)
        }
        tick()
      } catch (e) {
        const name = (e as { name?: string })?.name
        setError(name === 'NotAllowedError' ? tx('Accès à la caméra refusé : autorisez-le dans le navigateur, ou utilisez le champ.')
          : tx('La caméra n’a pas pu démarrer. Utilisez le champ ou un lecteur code-barres.'))
      }
    }
    start()
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', esc)
    return () => {
      stopped = true
      if (timer) clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
      document.removeEventListener('keydown', esc)
    }
  }, [onCode, onClose])

  return (
    <div role="dialog" aria-modal="true" aria-label={tx('Scanner avec la caméra')} onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ ...card, maxWidth: 480, width: '100%', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Camera size={17} strokeWidth={1.8} color="var(--brand)" />
          <div style={{ flex: 1, fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>{tx('Scanner avec la caméra')}</div>
          <button type="button" onClick={onClose} aria-label={tx('Fermer')} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 2 }}><X size={18} /></button>
        </div>
        {error ? (
          <div role="alert" style={{ fontSize: 13, color: 'var(--destructive)', lineHeight: 1.5 }}>{error}</div>
        ) : (
          <div style={{ position: 'relative', borderRadius: 12, overflow: 'hidden', background: '#000', aspectRatio: '4 / 3' }}>
            <video ref={video} muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            <div aria-hidden style={{ position: 'absolute', insetInline: '12%', top: '38%', height: '24%', border: '2px solid rgba(255,255,255,0.85)', borderRadius: 10 }} />
          </div>
        )}
        <div style={{ ...muted, lineHeight: 1.5 }}>
          {last ? tx('Dernier code lu : {0}', [last]) : tx('Placez le code-barres de l’étiquette dans le cadre. Vous pouvez scanner plusieurs colis à la suite.')}
        </div>
        <button type="button" onClick={onClose} style={{ ...btn, alignSelf: 'flex-end' }}>{tx('Terminer')}</button>
      </div>
    </div>
  )
}

function ReturnLine({ r, isMobile, ready, onReceived, onLost }: { r: ReturnRow; isMobile: boolean; ready: boolean; onReceived: () => void; onLost: () => void }) {
  const count = pieces(r.items)
  const first = r.items[0]
  const products = first ? `${first.qty}× ${first.name}${first.variant ? ` (${first.variant})` : ''}${r.items.length > 1 ? ` ${tx('+ {0} autres', [r.items.length - 1])}` : ''}` : ''
  const canClose = ready && (r.state === 'pending' || r.state === 'lost')
  return (
    <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 10 : 16, padding: '14px 16px', borderBottom: '1px solid var(--border)', alignItems: isMobile ? 'stretch' : 'center' }}>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <Link href={`/orders/${r.id}`} style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)', textDecoration: 'none' }} dir="ltr">#{r.ref}</Link>
          {r.state !== 'pending' && <Badge text={tx(STATE_BADGE[r.state])} tone={STATE_TONE[r.state]} />}
          {r.late && <Badge text={tx('En retard')} tone="var(--warning)" icon={<Clock size={11} strokeWidth={2} />} />}
          <span style={{ fontSize: 13, color: 'var(--text)' }}>{[r.customerName, r.city].filter(Boolean).join(' · ')}</span>
        </div>
        {products && <div style={{ fontSize: 12.5, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.items.map((i) => `${i.qty}× ${i.name}${i.variant ? ` (${i.variant})` : ''}`).join('\n')}>{products}</div>}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', ...muted }}>
          {r.carrier && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><BrandLogo id={r.carrier} name={carrierName(r.carrier)} kind="carrier" size={18} />{carrierName(r.carrier)}</span>}
          {r.trackingCode && <span dir="ltr" style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>{r.trackingCode}</span>}
          {r.returnedAt && <span>{tx('Retourné {0}', [ageText(r.days)])}</span>}
          {r.closedAt && r.state !== 'pending' && <span>{r.state === 'received' ? tx('Reçu le {0}', [fmtDate(r.closedAt)]) : r.state === 'lost' ? tx('Clôturé le {0}', [fmtDate(r.closedAt)]) : ''}</span>}
        </div>
        {r.reason && <div style={{ ...muted, fontSize: 11.5 }}>{tx('Motif transporteur : {0}', [r.reason])}</div>}
        {r.note && <div style={{ ...muted, fontSize: 11.5, color: 'var(--text)' }}>{tx('Note : {0}', [r.note])}</div>}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, justifyContent: isMobile ? 'space-between' : 'flex-end' }}>
        <div style={{ textAlign: 'end' }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }} dir="ltr">{fmtDh(r.total)}</div>
          <div style={{ ...muted, fontSize: 11 }}>{count === 1 ? tx('1 article') : tx('{0} articles', [count])}</div>
        </div>
        {canClose && (
          <div style={{ display: 'flex', gap: 6 }}>
            {r.state === 'pending' && (
              <button type="button" onClick={onLost} aria-label={tx('Marquer perdu ou endommagé : {0}', [`#${r.ref}`])} title={tx('Perdu / endommagé')} style={{ ...btn, width: 34, padding: 0 }}>
                <PackageX size={15} strokeWidth={1.8} />
              </button>
            )}
            <button type="button" onClick={onReceived} style={primary}><PackageCheck size={15} strokeWidth={1.8} />{tx('Colis reçu')}</button>
          </div>
        )}
      </div>
    </div>
  )
}

function Badge({ text, tone, icon }: { text: string; tone: string; icon?: React.ReactNode }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 9px', borderRadius: 999, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap',
      background: `color-mix(in srgb, ${tone} 14%, transparent)`, color: tone }}>{icon}{text}</span>
  )
}

function Dialog({ title, onClose, saving, children }: { title: string; onClose: () => void; saving: boolean; children: React.ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !saving) onClose() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onClose, saving])
  return (
    <div role="dialog" aria-modal="true" aria-label={title} onClick={() => { if (!saving) onClose() }}
      style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ ...card, maxWidth: 440, width: '100%', padding: 20, display: 'flex', flexDirection: 'column', gap: 14, maxHeight: '90vh', overflow: 'auto' }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <div style={{ flex: 1, fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>{title}</div>
          <button type="button" onClick={onClose} disabled={saving} aria-label={tx('Fermer')} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 2 }}><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

const who = (r: ReturnRow) => [`#${r.ref}`, r.customerName].filter(Boolean).join(' · ')
const stale = (e: unknown) => e instanceof ReturnsApiError && (e.status === 404 || e.status === 409)

function ReceivedDialog({ r, onClose, onDone, onStale }: { r: ReturnRow; onClose: () => void; onDone: (restored: number) => void; onStale: () => void }) {
  const [saving, setSaving] = useState(false)
  async function go() {
    setSaving(true)
    try { onDone((await returnsApi.received(r.id)).restored) }
    catch (e) { toast.error(errText(e, tx('Échec de l’enregistrement'))); if (stale(e)) onStale(); else setSaving(false) }
  }
  const platform = r.source ? SOURCE_NAME[r.source] : undefined
  return (
    <Dialog title={tx('Colis reçu ?')} onClose={onClose} saving={saving}>
      <div style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.6 }}>
        <div style={{ fontWeight: 600 }} dir="auto">{who(r)}</div>
        {(r.restock ?? 0) > 0
          ? <div>{tx('{0} pièces reviennent dans le stock de votre boutique Sellio.', [r.restock])}</div>
          : platform
            ? <div style={muted}>{tx('Le stock de {0} n’est pas suivi par Sellio : seul le statut du retour change.', [platform])}</div>
            : <div style={muted}>{tx('Seul le statut du retour change.')}</div>}
        {r.state === 'lost' && <div style={{ ...muted, marginTop: 4 }}>{tx('Ce retour était marqué perdu ou endommagé.')}</div>}
      </div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" onClick={onClose} disabled={saving} style={btn}>{tx('Annuler')}</button>
        <button type="button" onClick={go} disabled={saving} autoFocus style={{ ...primary, opacity: saving ? 0.6 : 1 }}>
          {saving ? <Loader2 size={14} className="animate-spin" /> : <PackageCheck size={15} strokeWidth={1.8} />}{tx('Confirmer la réception')}
        </button>
      </div>
    </Dialog>
  )
}

function LostDialog({ r, onClose, onDone, onStale }: { r: ReturnRow; onClose: () => void; onDone: (note: string | null) => void; onStale: () => void }) {
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  async function go() {
    setSaving(true)
    const clean = note.replace(/\s+/g, ' ').trim() || null
    try { await returnsApi.lost(r.id, clean); onDone(clean) }
    catch (e) { toast.error(errText(e, tx('Échec de l’enregistrement'))); if (stale(e)) onStale(); else setSaving(false) }
  }
  return (
    <Dialog title={tx('Retour perdu ou endommagé')} onClose={onClose} saving={saving}>
      <div style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.6 }}>
        <div style={{ fontWeight: 600 }} dir="auto">{who(r)}</div>
        <div style={muted}>{tx('Le stock ne change pas. Si le colis arrive finalement, vous pourrez encore le marquer reçu.')}</div>
      </div>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>{tx('Note (optionnel)')}</span>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={NOTE_MAX} rows={3}
          placeholder={tx('Ex. : carton écrasé, colis jamais revenu, réclamation faite au transporteur')}
          style={{ ...input, height: 'auto', padding: '8px 12px', resize: 'vertical', fontFamily: 'inherit' }} />
        <span style={{ ...muted, fontSize: 11, alignSelf: 'flex-end' }} dir="ltr">{note.length}/{NOTE_MAX}</span>
      </label>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" onClick={onClose} disabled={saving} style={btn}>{tx('Annuler')}</button>
        <button type="button" onClick={go} disabled={saving} style={{ ...danger, opacity: saving ? 0.6 : 1 }}>
          {saving && <Loader2 size={14} className="animate-spin" />}{tx('Marquer perdu / endommagé')}
        </button>
      </div>
    </Dialog>
  )
}
