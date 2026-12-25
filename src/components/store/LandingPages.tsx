'use client'
// « Landing pages » (Ma boutique → Pages): one selling page per product, written by the merchant or prepared by the AI
// from his photos, his price and his information. Always a draft first: he reads it, corrects it with the real page
// next to it, then publishes. Rules and shape: lib/store-landing.ts; API: /store/landing, /store/products.
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ArrowDown, ArrowLeft, ArrowUp, ExternalLink, FilePlus2, ImagePlus, Loader2, Monitor, PenLine, Plus, Rocket, Save, Smartphone, Sparkles, Trash2, X } from 'lucide-react'
import { StoreApiError, productUrl, storeApi, storePreviewUrl, type LandingStatus, type Product, type StoreStatus } from '@/lib/store-api'
import {
  LANDING_LANGS, LANDING_MAX, LANDING_PREVIEW_MESSAGE, MISSING_LABELS, PREVIEW_PARAM, emptyTexts, landingAdUrl, landingBlocker, landingOf, landingState, landingToSave,
  type Landing, type LandingTexts,
} from '@/lib/store-landing'
import { STORE_LANG_LABELS, dirOf, type StoreLang } from '@/lib/store-i18n'
import { tx } from '@/lib/i18n'
import { CopyButton, btn, card, chip, h2, input, label, muted } from './ui'

const num = (s: string) => Number(String(s).replace(',', '.').trim())
const stockOf = (p: Product) => (p.store_variants ?? p.variants ?? []).reduce((n, v) => n + (Number(v.stock) || 0), 0)
const STATE = { none: '', draft: 'Brouillon', online: 'En ligne' } as const

export default function LandingPages({ slug, storeStatus, products, initialId, onOpen, onProducts, onEditProduct }: {
  slug: string; storeStatus: StoreStatus; products: Product[]
  /** The page to open first (back from the product editor). */
  initialId?: string | null
  /** A page is being written: the rest of « Pages » and the store preview step aside. */
  onOpen: (open: boolean) => void
  onProducts: (ps: Product[]) => void; onEditProduct: (p: Product) => void
}) {
  const [status, setStatus] = useState<LandingStatus | null>(null)
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState<{ kind: 'new' } | { kind: 'edit'; id: string; missing: string[] } | null>(initialId ? { kind: 'edit', id: initialId, missing: [] } : null)
  useEffect(() => { onOpen(open !== null) }, [open !== null]) // eslint-disable-line react-hooks/exhaustive-deps
  const load = () => { setFailed(false); storeApi.landingStatus().then(setStatus).catch((e) => {
    // An older API without landing pages: « Bientôt disponible », not an error.
    if (e instanceof StoreApiError && e.status === 404) setStatus({ ready: false, ai: { open: false, limit: 0, used: 0 } })
    else setFailed(true)
  }) }
  useEffect(load, [])

  const editing = open?.kind === 'edit' ? products.find((p) => p.id === open.id) : undefined
  const replace = (p: Product) => onProducts(products.some((x) => x.id === p.id) ? products.map((x) => (x.id === p.id ? { ...x, ...p } : x)) : [...products, p])

  if (open?.kind === 'new' && status) {
    return <NewLanding ai={status.ai} onClose={() => setOpen(null)}
      onCreated={(p, missing, used) => { replace(p); if (used !== null) setStatus({ ...status, ai: { ...status.ai, used } }); setOpen({ kind: 'edit', id: p.id, missing }) }} />
  }
  if (open?.kind === 'edit' && editing && status) {
    return <LandingEditor key={editing.id} slug={slug} storeStatus={storeStatus} product={editing} missing={open.missing} ai={status.ai}
      onUsed={(used) => setStatus({ ...status, ai: { ...status.ai, used } })} onSaved={replace} onClose={() => setOpen(null)} onEditProduct={() => onEditProduct(editing)}
      onRemoved={() => { onProducts(products.filter((p) => p.id !== editing.id)); setOpen(null) }} />
  }

  const pages = products.filter((p) => landingState(p) !== 'none')
  const others = products.filter((p) => landingState(p) === 'none' && p.status === 'active')
  return (
    <div style={card}>
      <h2 style={h2}>{tx('Landing pages')}</h2>
      <p style={{ ...muted, marginBottom: 14 }}>{tx('Une page qui vend un seul produit, avec le formulaire de commande juste en dessous. Idéale pour vos pubs Facebook, Instagram et TikTok.')}</p>
      {failed ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <p style={muted}>{tx('Les landing pages n’ont pas pu être chargées.')}</p>
          <button type="button" onClick={load} style={btn('ghost')}>{tx('Réessayer')}</button>
        </div>
      ) : !status ? <p style={muted}><Loader2 size={14} className="animate-spin" /></p>
        : !status.ready ? <p style={muted}>{tx('Bientôt disponible.')}</p>
          : (<>
            <button type="button" onClick={() => setOpen({ kind: 'new' })} style={btn('primary')}>{status.ai.open ? <Sparkles size={14} /> : <FilePlus2 size={14} />} {tx('Nouvelle landing page')}</button>
            {pages.length > 0 && (
              <div style={{ display: 'grid', gap: 8, marginTop: 16 }}>
                {pages.map((p) => <Row key={p.id} p={p} onClick={() => setOpen({ kind: 'edit', id: p.id, missing: [] })} action={tx('Modifier')} />)}
              </div>
            )}
            {others.length > 0 && (
              <details style={{ marginTop: 16 }}>
                <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>{tx('Créer la landing page d’un produit que vous vendez déjà')}</summary>
                <p style={{ ...muted, fontSize: 12, margin: '6px 0 10px' }}>{tx('La page actuelle du produit ne change pas tant que vous n’avez pas publié.')}</p>
                <div style={{ display: 'grid', gap: 8 }}>
                  {others.map((p) => <Row key={p.id} p={p} onClick={() => setOpen({ kind: 'edit', id: p.id, missing: [] })} action={tx('Créer')} />)}
                </div>
              </details>
            )}
          </>)}
    </div>
  )
}

function Row({ p, action, onClick }: { p: Product; action: string; onClick: () => void }) {
  const state = landingState(p)
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)' }}>
      {p.images?.[0] ? <img src={p.images[0]} alt="" style={{ width: 40, height: 40, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }} /> : <div style={{ width: 40, height: 40, borderRadius: 8, background: 'var(--border)', flexShrink: 0 }} />}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><bdi>{p.name}</bdi></div>
        {state !== 'none' && <StateTag state={state} />}
      </div>
      <button type="button" onClick={onClick} style={{ ...btn('ghost'), padding: '8px 12px', flexShrink: 0 }} aria-label={`${action} : ${p.name}`}>{action}</button>
    </div>
  )
}

function StateTag({ state }: { state: 'draft' | 'online' }) {
  const color = state === 'online' ? 'var(--success, #16a34a)' : 'var(--text-muted)'
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color, fontWeight: 600 }}>
      <span style={{ width: 7, height: 7, borderRadius: 99, background: color }} aria-hidden />{tx(STATE[state])}
    </span>
  )
}

/** One label over its control (screen readers read them together). */
function Field({ text, hint, children }: { text: string; hint?: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'block', minWidth: 0 }}>
      <span style={label}>{text}</span>
      {children}
      {hint && <span style={{ ...muted, display: 'block', fontSize: 11.5, marginTop: 4 }}>{hint}</span>}
    </label>
  )
}

function LangChips({ value, onToggle }: { value: StoreLang[]; onToggle: (l: StoreLang) => void }) {
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      {LANDING_LANGS.map((l) => (
        <button key={l} type="button" aria-pressed={value.includes(l)} onClick={() => onToggle(l)} style={{ ...chip(value.includes(l)), padding: '8px 14px', fontSize: 13 }}>{STORE_LANG_LABELS[l].name}</button>
      ))}
    </div>
  )
}

const FACTS_HINT = 'Écrivez comme vous parlez, en français, en arabe ou en darija : matière, taille, ce que contient le colis, comment on l’utilise, garantie si vous en donnez une.'

// ─── New page: photos, price, a few words ────────────────────────────────────

function NewLanding({ ai, onClose, onCreated }: {
  ai: LandingStatus['ai']; onClose: () => void; onCreated: (p: Product, missing: string[], used: number | null) => void
}) {
  const [images, setImages] = useState<string[]>([])
  const [uploading, setUploading] = useState(0)
  const [price, setPrice] = useState('')
  const [compareAt, setCompareAt] = useState('')
  const [stock, setStock] = useState('')
  const [name, setName] = useState('')
  const [facts, setFacts] = useState('')
  const [langs, setLangs] = useState<StoreLang[]>(['fr', 'ar'])
  const [busy, setBusy] = useState<'ai' | 'hand' | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const left = Math.max(0, ai.limit - ai.used)
  const aiOpen = ai.open && left > 0

  async function upload(files: FileList | null) {
    const list = Array.from(files ?? []).slice(0, Math.max(0, LANDING_MAX.photos - images.length))
    if (!list.length) return
    setUploading((n) => n + list.length)
    for (const f of list) {
      try { const url = await storeApi.uploadImage(f); setImages((x) => (x.length < LANDING_MAX.photos ? [...x, url] : x)) }
      catch (e) { toast.error((e as Error).message) }
      finally { setUploading((n) => n - 1) }
    }
    if (fileRef.current) fileRef.current.value = ''
  }

  async function create(how: 'ai' | 'hand') {
    if (!images.length) { toast.error(tx('Ajoutez au moins une photo')); return }
    if (!(num(price) > 0)) { toast.error(tx('Indiquez le prix du produit')); return }
    if (compareAt.trim() && !(num(compareAt) > num(price))) { toast.error(tx('L’ancien prix doit être plus élevé que le prix')); return }
    if (stock.trim() && !(Number.isInteger(num(stock)) && num(stock) >= 0)) { toast.error(tx('Stock invalide')); return }
    if (!langs.length) { toast.error(tx('Choisissez au moins une langue')); return }
    if (how === 'hand' && name.trim().length < 2) { toast.error(tx('Donnez un nom au produit')); return }
    setBusy(how)
    try {
      const main = langs[0]!
      let productName = name.trim(), landing: Landing | null = null, missing: string[] = [], used: number | null = null
      if (how === 'ai') {
        const d = await storeApi.draftLanding({ images, name: productName, price: num(price), options: [], facts: facts.trim(), langs, main })
        landing = landingOf(d.landing); missing = d.missing ?? []; used = d.used
        productName = productName || d.name || landing?.texts[main]?.title || tx('Mon produit')
      }
      landing ??= { v: 1, main, texts: Object.fromEntries(langs.map((l) => [l, emptyTexts(productName)])) }
      // A draft: not in the shop, not on its address, until « Publier ».
      const p = await storeApi.createProduct({ name: productName.slice(0, 120), images, options: [], price: num(price), compareAtPrice: compareAt.trim() ? num(compareAt) : null, status: 'draft', landing: landingToSave(landing, false) })
      let variants: Product['store_variants'] = []
      try { variants = await storeApi.setVariants(p.id, [{ options: {}, price: num(price), stock: stock.trim() ? num(stock) : 0 }]) }
      catch (e) { toast.error((e as Error).message) /* the page exists: the stock can be added from the editor */ }
      onCreated({ ...p, store_variants: variants }, missing, used)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (e) { toast.error((e as Error).message) }
    finally { setBusy(null) }
  }

  const working = busy !== null || uploading > 0
  return (
    <div style={card}>
      <Back onClick={onClose} disabled={busy !== null} />
      <h2 style={h2}>{tx('Nouvelle landing page')}</h2>
      <p style={{ ...muted, marginBottom: 16 }}>{aiOpen
        ? tx('Donnez vos photos, votre prix et quelques mots. L’IA prépare la page, vous la corrigez, puis vous la publiez.')
        : tx('Donnez vos photos et votre prix, puis écrivez votre page. Rien n’est en ligne avant votre accord.')}</p>
      <div style={{ display: 'grid', gap: 18, maxWidth: 680 }}>
        <div>
          <span style={label}>{tx('Photos du produit')}</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(84px, 1fr))', gap: 8 }}>
            {images.map((u, i) => (
              <div key={u} style={{ position: 'relative', aspectRatio: '1' }}>
                <img src={u} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 10, border: '1px solid var(--border)' }} />
                <button type="button" onClick={() => setImages((x) => x.filter((_, j) => j !== i))} disabled={busy !== null} aria-label={tx('Retirer')}
                  style={{ position: 'absolute', insetBlockStart: 4, insetInlineEnd: 4, width: 26, height: 26, borderRadius: 99, border: 'none', background: 'rgba(0,0,0,.65)', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer' }}><X size={14} /></button>
              </div>
            ))}
            {images.length + uploading < LANDING_MAX.photos && (
              <button type="button" onClick={() => fileRef.current?.click()} disabled={busy !== null}
                style={{ aspectRatio: '1', borderRadius: 10, border: '1.5px dashed var(--border)', background: 'var(--bg)', color: 'var(--text-muted)', display: 'grid', placeItems: 'center', cursor: 'pointer', fontSize: 11.5, gap: 2, padding: 4 }}>
                {uploading ? <Loader2 size={20} className="animate-spin" /> : <ImagePlus size={20} />}{tx('Ajouter')}
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => upload(e.target.files)} />
          <p style={{ ...muted, fontSize: 12, marginTop: 6 }}>{tx('La première photo est la grande photo de la page.')}</p>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
          <Field text={tx('Prix (DH)')}><input inputMode="decimal" dir="ltr" value={price} onChange={(e) => setPrice(e.target.value)} style={input} placeholder="199" /></Field>
          <Field text={tx('Ancien prix (facultatif)')}><input inputMode="decimal" dir="ltr" value={compareAt} onChange={(e) => setCompareAt(e.target.value)} style={input} placeholder="299" /></Field>
          <Field text={tx('Stock')}><input inputMode="numeric" dir="ltr" value={stock} onChange={(e) => setStock(e.target.value)} style={input} placeholder="50" /></Field>
        </div>
        <Field text={aiOpen ? tx('Nom du produit (facultatif)') : tx('Nom du produit')}><input dir="auto" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} style={input} /></Field>
        {aiOpen && (
          <Field text={tx('Ce que vous savez du produit')} hint={tx('L’IA n’invente rien : elle écrit seulement ce que vous dites et ce que montrent les photos.')}>
            <textarea dir="auto" rows={4} value={facts} maxLength={LANDING_MAX.facts} onChange={(e) => setFacts(e.target.value)} placeholder={tx(FACTS_HINT)} style={{ ...input, resize: 'vertical', lineHeight: 1.5 }} />
          </Field>
        )}
        <div>
          <span style={label}>{tx('Langues de la page')}</span>
          <LangChips value={langs} onToggle={(l) => setLangs((x) => (x.includes(l) ? x.filter((y) => y !== l) : [...x, l]))} />
          <p style={{ ...muted, fontSize: 12, marginTop: 6 }}>{tx('Le client voit la page dans sa langue. Sinon il voit la première langue choisie.')}</p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          {aiOpen && (
            <button type="button" onClick={() => create('ai')} disabled={working} style={{ ...btn('primary', working), padding: '12px 20px', fontSize: 14 }}>
              {busy === 'ai' ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} {tx('Préparer la page avec l’IA')}
            </button>
          )}
          <button type="button" onClick={() => create('hand')} disabled={working} style={{ ...btn(aiOpen ? 'ghost' : 'primary', working), padding: '12px 20px', fontSize: 14 }}>
            {busy === 'hand' ? <Loader2 size={16} className="animate-spin" /> : <PenLine size={16} />} {aiOpen ? tx('Écrire moi-même') : tx('Continuer')}
          </button>
        </div>
        <div role="status" style={{ minHeight: 18 }}>
          {busy === 'ai' ? <p style={muted}>{tx('L’IA regarde vos photos et écrit la page. Restez sur cette page.')}</p>
            : ai.open && <p style={{ ...muted, fontSize: 12 }}>{left > 0 ? tx('Pages avec l’IA : encore {0} sur {1} (30 jours).', [left, ai.limit]) : tx('Vous avez utilisé vos {0} pages avec l’IA des 30 derniers jours. Vous pouvez écrire la page vous-même.', [ai.limit])}</p>}
        </div>
      </div>
    </div>
  )
}

function Back({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} style={{ ...btn('ghost', disabled), padding: '7px 12px', marginBottom: 14 }}>
      <ArrowLeft size={14} className="rtl:rotate-180" /> {tx('Retour aux pages')}
    </button>
  )
}

// ─── Editor: the texts on one side, the real page on the other ───────────────

/** Not enough room for the texts and the page side by side (phone, tablet, small window): one at a time. */
function useNarrow(px: number): boolean {
  const [narrow, setNarrow] = useState(true)
  useEffect(() => {
    const m = window.matchMedia(`(max-width: ${px}px)`)
    const on = () => setNarrow(m.matches)
    on()
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [px])
  return narrow
}

function LandingEditor({ slug, storeStatus, product, missing, ai, onUsed, onSaved, onClose, onEditProduct, onRemoved }: {
  slug: string; storeStatus: StoreStatus; product: Product; missing: string[]; ai: LandingStatus['ai']
  onUsed: (n: number) => void; onSaved: (p: Product) => void; onClose: () => void; onEditProduct: () => void; onRemoved: () => void
}) {
  const saved = useMemo(() => landingOf(product.landing), [product.landing])
  const [start] = useState<Landing>(() => saved ?? { v: 1, main: 'fr', texts: { fr: emptyTexts(product.name) } })
  const [page, setPage] = useState<Landing>(start)
  const [lang, setLang] = useState<StoreLang>(page.main)
  const [asked, setAsked] = useState(missing)
  const [busy, setBusy] = useState<'save' | 'publish' | 'ai' | null>(null)
  const [show, setShow] = useState<'text' | 'page'>('text')
  const [facts, setFacts] = useState('')
  const oneAtATime = useNarrow(1180)
  const state = landingState(product)
  const online = state === 'online'
  const langs = LANDING_LANGS.filter((l) => page.texts[l])
  const t = page.texts[lang] ?? emptyTexts()
  const fresh = JSON.stringify(landingToSave(page, false)) !== JSON.stringify(landingToSave(saved ?? start, false))
  const left = Math.max(0, ai.limit - ai.used)

  // Leaving with unsaved texts: the browser asks.
  useEffect(() => {
    if (!fresh) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [fresh])
  const leave = (go: () => void) => { if (!fresh || confirm(tx('Quitter sans enregistrer vos modifications ?'))) go() }

  const setText = (patch: Partial<LandingTexts>) => setPage((x) => ({ ...x, texts: { ...x.texts, [lang]: { ...(x.texts[lang] ?? emptyTexts()), ...patch } } }))
  function addLang(l: StoreLang) { setPage((x) => ({ ...x, texts: { ...x.texts, [l]: x.texts[l] ?? emptyTexts() } })); setLang(l) }
  function removeLang(l: StoreLang) {
    if (!confirm(tx('Retirer le texte en {0} ?', [STORE_LANG_LABELS[l].name]))) return
    const texts = { ...page.texts }; delete texts[l]
    const rest = LANDING_LANGS.filter((x) => texts[x])
    setPage({ ...page, texts, main: page.main === l ? rest[0]! : page.main })
    setLang(rest[0]!)
  }

  async function save(how: 'save' | 'publish' | 'unpublish') {
    const publish = how === 'publish' || (how === 'save' && online)
    if (publish) {
      const why = landingBlocker(page, { images: product.images ?? [], price: Number(product.price), stock: how === 'save' ? 1 : stockOf(product) })
      if (why) { toast.error(tx(why)); return }
    }
    const body = landingToSave(page, publish)
    if (!Object.keys(body.texts).length) { toast.error(tx('Écrivez le titre de la page')); return }
    setBusy(how === 'save' ? 'save' : 'publish')
    try {
      const p = await storeApi.updateProduct(product.id, { landing: body, ...(how === 'publish' && product.status === 'draft' && { status: 'active' as const }) })
      onSaved({ ...p, store_variants: product.store_variants ?? product.variants })
      toast.success(how === 'publish' ? (storeStatus === 'online' ? tx('Votre landing page est en ligne') : tx('Page publiée : elle sera visible dès que votre boutique sera en ligne'))
        : how === 'unpublish' ? tx('Landing page retirée : le produit garde sa page normale') : tx('Modifications enregistrées'))
    } catch (e) { toast.error((e as Error).message) }
    finally { setBusy(null) }
  }

  async function remove() {
    const draftProduct = product.status === 'draft'
    if (!confirm(draftProduct ? tx('Supprimer ce brouillon ?') : tx('Supprimer cette landing page ? Le produit garde sa page normale.'))) return
    setBusy('save')
    try {
      if (draftProduct) { await storeApi.archiveProduct(product.id); onRemoved() }
      else { const p = await storeApi.updateProduct(product.id, { landing: null }); onSaved({ ...p, landing: null, store_variants: product.store_variants ?? product.variants }); onClose() }
    } catch (e) { toast.error((e as Error).message); setBusy(null) }
  }

  async function rewrite() {
    if (!product.images?.length) { toast.error(tx('Ajoutez au moins une photo')); return }
    if (langs.some((l) => (page.texts[l]?.benefits.length ?? 0) > 0) && !confirm(tx('Remplacer les textes actuels par ceux de l’IA ?'))) return
    setBusy('ai')
    try {
      const d = await storeApi.draftLanding({ images: product.images.slice(0, 4), name: product.name, price: Number(product.price), options: (product.option_defs ?? []).map(({ name, values }) => ({ name, values })), facts: facts.trim(), langs, main: page.main })
      const next = landingOf(d.landing)
      if (next) setPage((x) => ({ ...x, texts: { ...x.texts, ...next.texts } }))
      setAsked(d.missing ?? []); onUsed(d.used)
      toast.success(tx('Page préparée : relisez-la avant de publier'))
    } catch (e) { toast.error((e as Error).message) }
    finally { setBusy(null) }
  }

  const url = productUrl(slug, product.slug)
  const form = (
    <div style={{ display: 'grid', gap: 16, minWidth: 0 }}>
      {asked.length > 0 && (
        <div role="note" style={{ ...card, padding: 14, borderColor: 'var(--brand)' }}>
          <strong style={{ fontSize: 13, color: 'var(--text)' }}>{tx('Pour une page plus convaincante, ajoutez si vous le savez :')}</strong>
          <ul style={{ ...muted, margin: '6px 0 0', paddingInlineStart: 18 }}>{asked.filter((m) => MISSING_LABELS[m]).map((m) => <li key={m}>{tx(MISSING_LABELS[m]!)}</li>)}</ul>
        </div>
      )}
      {ai.open && left > 0 && (
        <details style={{ ...card, padding: 14 }}>
          <summary style={{ cursor: 'pointer', fontSize: 13.5, fontWeight: 700, color: 'var(--text)' }}><Sparkles size={14} style={{ verticalAlign: -2 }} /> {tx('Préparer les textes avec l’IA')}</summary>
          <div style={{ marginTop: 12, display: 'grid', gap: 10 }}>
            <Field text={tx('Ce que vous savez du produit')} hint={tx('L’IA n’invente rien : elle écrit seulement ce que vous dites et ce que montrent les photos.')}>
              <textarea dir="auto" rows={3} value={facts} maxLength={LANDING_MAX.facts} onChange={(e) => setFacts(e.target.value)} placeholder={tx(FACTS_HINT)} style={{ ...input, resize: 'vertical', lineHeight: 1.5 }} />
            </Field>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" onClick={rewrite} disabled={busy !== null} style={btn('primary', busy !== null)}>{busy === 'ai' ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} {tx('Préparer')}</button>
              <span style={{ ...muted, fontSize: 12 }}>{tx('Pages avec l’IA : encore {0} sur {1} (30 jours).', [left, ai.limit])}</span>
            </div>
          </div>
        </details>
      )}
      <div style={{ ...card, display: 'grid', gap: 16 }}>
        <div role="tablist" aria-label={tx('Langues de la page')} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {langs.map((l) => <button key={l} type="button" role="tab" aria-selected={l === lang} onClick={() => setLang(l)} style={{ ...chip(l === lang), padding: '8px 14px', fontSize: 13 }}>{STORE_LANG_LABELS[l].name}</button>)}
          {LANDING_LANGS.filter((l) => !page.texts[l]).map((l) => <button key={l} type="button" onClick={() => addLang(l)} style={{ ...chip(false), padding: '8px 12px', borderStyle: 'dashed' }}><Plus size={13} /> {STORE_LANG_LABELS[l].name}</button>)}
        </div>
        {langs.length > 1 && (
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center', marginTop: -6 }}>
            <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 12.5, color: 'var(--text)', cursor: 'pointer' }}>
              <input type="checkbox" checked={page.main === lang} disabled={page.main === lang} onChange={() => setPage({ ...page, main: lang })} /> {tx('Langue principale (pour les autres clients)')}
            </label>
            <button type="button" onClick={() => removeLang(lang)} style={{ background: 'none', border: 'none', color: 'var(--destructive)', fontSize: 12.5, cursor: 'pointer', padding: 0 }}>{tx('Retirer cette langue')}</button>
          </div>
        )}
        <Texts key={lang} t={t} lang={lang} set={setText} />
      </div>
      <div style={{ ...card, padding: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ minWidth: 0 }}>
          <strong style={{ fontSize: 13.5, color: 'var(--text)' }}>{tx('Photos, prix, tailles, couleurs et stock')}</strong>
          <p style={{ ...muted, fontSize: 12 }}>{tx('Ils viennent du produit.')} {stockOf(product) > 0 ? tx('Stock : {0}', [stockOf(product)]) : tx('Stock : 0, personne ne peut commander.')}</p>
        </div>
        <button type="button" onClick={() => leave(onEditProduct)} style={btn('ghost')}><PenLine size={14} /> {tx('Modifier le produit')}</button>
      </div>
      {online && (
        <div style={{ ...card, padding: 14 }}>
          <strong style={{ fontSize: 13.5, color: 'var(--text)' }}>{tx('Lien pour vos pubs')}</strong>
          <p style={{ ...muted, fontSize: 12, marginBottom: 10 }}>{langs.length > 1 ? tx('Un lien par langue : le client arrive directement dans la langue de votre pub.') : tx('Collez ce lien dans votre pub.')}</p>
          <div style={{ display: 'grid', gap: 8 }}>
            {langs.map((l) => (
              <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, width: 64 }}>{STORE_LANG_LABELS[l].name}</span>
                <code dir="ltr" style={{ flex: 1, minWidth: 120, fontSize: 11.5, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{landingAdUrl(url, l).replace(/^https?:\/\//, '')}</code>
                <CopyButton text={landingAdUrl(url, l)} />
              </div>
            ))}
          </div>
        </div>
      )}
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
        {online && <button type="button" onClick={() => { if (confirm(tx('Retirer la landing page ? Le produit garde sa page normale.'))) void save('unpublish') }} disabled={busy !== null} style={btn('ghost', busy !== null)}>{tx('Mettre hors ligne')}</button>}
        {saved && <button type="button" onClick={remove} disabled={busy !== null} style={btn('danger', busy !== null)}><Trash2 size={14} /> {tx('Supprimer')}</button>}
      </div>
    </div>
  )
  const preview = <Preview slug={slug} product={product} page={page} lang={lang} />
  return (
    <div>
      <Back onClick={() => leave(onClose)} disabled={busy !== null} />
      <div style={{ position: 'sticky', top: 'var(--topbar-h, 0px)', zIndex: 5, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '10px 0', marginBottom: 8, background: 'var(--bg)' }}>
        <div style={{ flex: '1 1 160px', minWidth: 0 }}>
          <h2 style={{ ...h2, margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><bdi>{product.name}</bdi></h2>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {state !== 'none' && <StateTag state={state} />}
            {fresh && <span style={{ fontSize: 12, color: 'var(--warning)' }}>{tx('Modifications non enregistrées')}</span>}
          </div>
        </div>
        {oneAtATime && <button type="button" onClick={() => setShow(show === 'text' ? 'page' : 'text')} style={btn('ghost')}>{show === 'text' ? <><Smartphone size={14} /> {tx('Aperçu')}</> : <><PenLine size={14} /> {tx('Textes')}</>}</button>}
        <button type="button" onClick={() => save('save')} disabled={busy !== null || (!fresh && !!saved)} style={btn(online ? 'primary' : 'ghost', busy !== null || (!fresh && !!saved))}>{busy === 'save' ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} {tx('Enregistrer')}</button>
        {!online && <button type="button" onClick={() => save('publish')} disabled={busy !== null} style={btn('primary', busy !== null)}>{busy === 'publish' ? <Loader2 size={14} className="animate-spin" /> : <Rocket size={14} />} {tx('Publier')}</button>}
        {online && storeStatus === 'online' && <a href={url} target="_blank" rel="noreferrer" style={{ ...btn('ghost'), textDecoration: 'none' }}><ExternalLink size={14} /> {tx('Ouvrir')}</a>}
      </div>
      {oneAtATime ? (show === 'text' ? form : preview)
        : <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 400px', gap: 20, alignItems: 'start' }}>{form}<div style={{ position: 'sticky', top: 'calc(var(--topbar-h, 0px) + 72px)' }}>{preview}</div></div>}
    </div>
  )
}

/** The texts of one language, typed in its direction. */
function Texts({ t, lang, set }: { t: LandingTexts; lang: StoreLang; set: (patch: Partial<LandingTexts>) => void }) {
  const dir = dirOf(lang)
  const field: React.CSSProperties = { ...input, fontSize: 16 /* no zoom on iPhone when the field is tapped */ }
  const count = (s: string, max: number) => <span style={{ ...muted, display: 'block', fontSize: 11, textAlign: 'end', marginTop: 3 }}>{s.length}/{max}</span>
  const benefits = t.benefits, faq = t.faq
  const at = <T,>(list: T[], i: number, patch: Partial<T>) => list.map((x, j) => (j === i ? { ...x, ...patch } : x))
  return (<>
    <Field text={tx('Titre')}>
      <input dir={dir} lang={lang} value={t.title} maxLength={LANDING_MAX.title} onChange={(e) => set({ title: e.target.value })} style={{ ...field, fontWeight: 700 }} />
      {count(t.title, LANDING_MAX.title)}
    </Field>
    <Field text={tx('Sous-titre')}>
      <textarea dir={dir} lang={lang} rows={2} value={t.subtitle} maxLength={LANDING_MAX.subtitle} onChange={(e) => set({ subtitle: e.target.value })} style={{ ...field, resize: 'vertical', lineHeight: 1.5 }} />
      {count(t.subtitle, LANDING_MAX.subtitle)}
    </Field>
    <fieldset style={{ border: 'none', margin: 0, padding: 0, display: 'grid', gap: 10, minWidth: 0 }}>
      <legend style={{ ...label, padding: 0 }}>{tx('Avantages')}</legend>
      {benefits.map((b, i) => (
        <Item key={i} n={i} count={benefits.length} onMove={(to) => set({ benefits: moved(benefits, i, to) })} onRemove={() => set({ benefits: benefits.filter((_, j) => j !== i) })}>
          <input dir={dir} lang={lang} aria-label={tx('Avantage {0} : titre', [i + 1])} placeholder={tx('Ex : Facile à porter')} value={b.title} maxLength={LANDING_MAX.benefitTitle} onChange={(e) => set({ benefits: at(benefits, i, { title: e.target.value }) })} style={{ ...field, fontWeight: 600 }} />
          <textarea dir={dir} lang={lang} rows={2} aria-label={tx('Avantage {0} : explication', [i + 1])} placeholder={tx('Une phrase concrète')} value={b.text} maxLength={LANDING_MAX.benefitText} onChange={(e) => set({ benefits: at(benefits, i, { text: e.target.value }) })} style={{ ...field, resize: 'vertical', lineHeight: 1.5 }} />
        </Item>
      ))}
      {benefits.length < LANDING_MAX.benefits && <div><button type="button" onClick={() => set({ benefits: [...benefits, { title: '', text: '' }] })} style={btn('ghost')}><Plus size={14} /> {tx('Ajouter un avantage')}</button></div>}
    </fieldset>
    <fieldset style={{ border: 'none', margin: 0, padding: 0, display: 'grid', gap: 10, minWidth: 0 }}>
      <legend style={{ ...label, padding: 0 }}>{tx('Questions sur ce produit')}</legend>
      <p style={{ ...muted, fontSize: 12, marginTop: -4 }}>{tx('Livraison, paiement et confirmation : la page a déjà ces réponses.')}</p>
      {faq.map((x, i) => (
        <Item key={i} n={i} count={faq.length} onMove={(to) => set({ faq: moved(faq, i, to) })} onRemove={() => set({ faq: faq.filter((_, j) => j !== i) })}>
          <input dir={dir} lang={lang} aria-label={tx('Question {0}', [i + 1])} placeholder={tx('Question')} value={x.q} maxLength={LANDING_MAX.question} onChange={(e) => set({ faq: at(faq, i, { q: e.target.value }) })} style={{ ...field, fontWeight: 600 }} />
          <textarea dir={dir} lang={lang} rows={2} aria-label={tx('Réponse {0}', [i + 1])} placeholder={tx('Réponse')} value={x.a} maxLength={LANDING_MAX.answer} onChange={(e) => set({ faq: at(faq, i, { a: e.target.value }) })} style={{ ...field, resize: 'vertical', lineHeight: 1.5 }} />
        </Item>
      ))}
      {faq.length < LANDING_MAX.faq && <div><button type="button" onClick={() => set({ faq: [...faq, { q: '', a: '' }] })} style={btn('ghost')}><Plus size={14} /> {tx('Ajouter une question')}</button></div>}
    </fieldset>
  </>)
}

function moved<T>(list: T[], from: number, to: number): T[] {
  const out = [...list]
  const [x] = out.splice(from, 1)
  out.splice(to, 0, x!)
  return out
}

/** One line of a list, with « up », « down » and « remove » (big enough for a finger). */
function Item({ n, count, onMove, onRemove, children }: { n: number; count: number; onMove: (to: number) => void; onRemove: () => void; children: React.ReactNode }) {
  const tool: React.CSSProperties = { width: 36, height: 36, borderRadius: 9, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', display: 'grid', placeItems: 'center', cursor: 'pointer' }
  return (
    <div style={{ display: 'flex', gap: 8, padding: 10, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)' }}>
      <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: 8 }}>{children}</div>
      <div style={{ display: 'grid', gap: 6, alignContent: 'start' }}>
        <button type="button" onClick={onRemove} aria-label={tx('Retirer')} style={{ ...tool, color: 'var(--destructive)' }}><X size={15} /></button>
        {count > 1 && <button type="button" onClick={() => onMove(n - 1)} disabled={n === 0} aria-label={tx('Monter')} style={{ ...tool, opacity: n === 0 ? 0.35 : 1 }}><ArrowUp size={15} /></button>}
        {count > 1 && <button type="button" onClick={() => onMove(n + 1)} disabled={n === count - 1} aria-label={tx('Descendre')} style={{ ...tool, opacity: n === count - 1 ? 0.35 : 1 }}><ArrowDown size={15} /></button>}
      </div>
    </div>
  )
}

/**
 * The real product page in a frame (same site, the merchant's session): what a buyer will see, updated while he types.
 * The page asks for the texts when it is ready; orders are disabled there.
 */
function Preview({ slug, product, page, lang }: { slug: string; product: Product; page: Landing; lang: StoreLang }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const latest = useRef(page)
  const [wide, setWide] = useState(false)
  const [ready, setReady] = useState(false)
  // The photos, price and options are read when the frame loads; the texts are sent as he types, without a reload.
  const src = `${storePreviewUrl(slug)}/products/${product.slug}?${PREVIEW_PARAM}=1&lang=${lang}`
  const send = () => frame.current?.contentWindow?.postMessage({ type: LANDING_PREVIEW_MESSAGE, landing: latest.current }, window.location.origin)
  useEffect(() => { latest.current = page; const id = setTimeout(send, 150); return () => clearTimeout(id) }, [page])
  useEffect(() => { setReady(false) }, [src])
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return
      if ((e.data as { type?: unknown } | null)?.type === `${LANDING_PREVIEW_MESSAGE}-ready`) { setReady(true); send() }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])
  // « Ordinateur »: a 1200 px page drawn smaller, so the merchant sees the computer layout in the same column.
  const w = wide ? 1200 : 390, box = 380, scale = Math.min(1, box / w)
  const height = 680
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginBottom: 10 }}>
        <button type="button" aria-pressed={!wide} onClick={() => setWide(false)} style={chip(!wide)}><Smartphone size={13} /> {tx('Téléphone')}</button>
        <button type="button" aria-pressed={wide} onClick={() => setWide(true)} style={chip(wide)}><Monitor size={13} /> {tx('Ordinateur')}</button>
      </div>
      <div style={{ position: 'relative', width: '100%', maxWidth: box, height, margin: '0 auto', borderRadius: 24, border: '8px solid var(--text)', overflow: 'hidden', background: '#fff', boxSizing: 'content-box' }}>
        {!ready && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#666' }}><Loader2 size={22} className="animate-spin" /></div>}
        <iframe ref={frame} src={src} title={tx('Aperçu de la page')} style={{ position: 'absolute', insetBlockStart: 0, left: 0, width: w, height: height / scale, border: 'none', transform: `scale(${scale})`, transformOrigin: '0 0' }} />
      </div>
      <p style={{ ...muted, fontSize: 12, textAlign: 'center', marginTop: 8 }}>{tx('Aperçu de la vraie page. Les commandes y sont désactivées.')}</p>
    </div>
  )
}
