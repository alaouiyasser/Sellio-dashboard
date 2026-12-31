'use client'
// « Votre boutique en direct » (Dec 2026): the merchant edits the store ON the store. The real store (components/storefront)
// is drawn live in the middle (LiveFrame), on a phone or a computer; a text is written where it shows, a section is hidden or
// added where it sits, an empty product page fills in with « + » boxes while the product form stays beside it. Every change
// is saved after a short pause (« Enregistré »), with « Annuler » / « Rétablir ». Rules: lib/studio.ts.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import {
  AlertCircle, ArrowLeft, Check, ChevronRight, Copy, ExternalLink, Eye, Gauge, House, ImagePlus, LayoutTemplate, Loader2, Menu, Monitor,
  Package, Palette, Plus, Redo2, Rocket, Share2, Smartphone, Sparkles, Store as StoreIcon, Trash2, Undo2, X,
} from 'lucide-react'
import {
  FONTS, PALETTES, SECTIONS, SETUP_DONE_KEY, isColorOption, profileOf, sectionsFor, storeApi, storePreviewUrl, storeUrl, ownerStoreUrl,
  type Category, type Colors, type Product, type Store, type StoreInput,
} from '@/lib/store-api'
import { styleById, type StyleId } from '@/lib/store-styles'
import {
  applyText, draftToPublic, emptyHistory, mergeInput, pushHistory, productChecklist, productToPublic, redo as redoStep, restoreInput,
  storeQuality, undo as undoStep, withSection, type ProductDraft, type QualityItem, type Snapshot,
} from '@/lib/studio'
import { heroOf } from '@/lib/store-hero'
import { announcementOf } from '@/lib/store-extras'
import { bannersOf } from '@/lib/store-banners'
import { NAV_EVENT, navTree } from '@/lib/store-nav'
import { isSizeOption, type PublicStore } from '@/lib/storefront'
import { tx } from '@/lib/i18n'
import StoreShell from '@/components/storefront/StoreShell'
import StoreHome from '@/components/storefront/StoreHome'
import ProductView from '@/components/storefront/ProductView'
import { STORE_FONT_CLASSES } from '@/components/storefront/fonts'
import { StoreEditProvider, type StoreEdit } from '@/components/storefront/edit'
import ProductEditor, { type ProductEditorControl } from '../ProductEditor'
import BannersEditor from '../BannersEditor'
import QuickCategory from '../QuickCategory'
import { CategoryPanel, NewCategory, type Run } from '../CategoriesStep'
import CategoryProducts from '../CategoryProducts'
import { btn, input, label, muted } from '../ui'
import LiveFrame, { type Device } from './LiveFrame'
import StylePicker from './StylePicker'
import { IMAGE_ACCEPT } from '@/lib/image-file'

type Page = { kind: 'home' } | { kind: 'product'; id: string | null; categoryId: string } | { kind: 'categories'; id: string | null }
/** What the side panel shows when nothing on the store is chosen. */
type Panel = 'store' | 'infos' | 'add-section' | 'quality' | 'pages'
type SaveState = 'idle' | 'saving' | 'saved' | 'error'

const SAVE_PAUSE = 700
const PRODUCT_FIELD: Record<string, string> = {
  'product.name': 'name', 'product.price': 'price', 'product:photos': 'photos', 'product:compare': 'compare', 'product:sizes': 'options',
  'product:colors': 'options', 'product:options': 'options', 'product:guide': 'guide', 'product:offers': 'offers', 'product:description': 'description',
}

export default function StoreStudio() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [store, setStore] = useState<Store | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [device, setDevice] = useState<Device>('pc')
  const [narrow, setNarrow] = useState(false)
  const [page, setPage] = useState<Page>({ kind: 'home' })
  const [selected, setSelected] = useState<string | null>(null)
  const [panel, setPanel] = useState<Panel>('store')
  /** Phone layout: the bottom sheet is open. */
  const [sheet, setSheet] = useState(false)
  const [addAfter, setAddAfter] = useState<string | null>(null)
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [history, setHistory] = useState(emptyHistory())
  const [draft, setDraft] = useState<ProductDraft | null>(null)
  const control = useRef<ProductEditorControl | null>(null)
  const heroFile = useRef<HTMLInputElement>(null)
  const logoFile = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState<string | null>(null)

  // ─── Loading ───────────────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      try {
        const s = await storeApi.get()
        if (!s) { router.replace('/store'); return }
        const [p, c] = await Promise.all([storeApi.products(), storeApi.categories()])
        setStore(s); setProducts(p); setCategories(c)
        // A store just created here, or a store without a product: straight to its first product page.
        const q = new URLSearchParams(window.location.search)
        const first = c.filter((x) => !x.parent_id).sort((a, b) => a.position - b.position)[0]
        if (q.get('produit') === 'nouveau' || !p.some((x) => x.status === 'active')) setPage({ kind: 'product', id: null, categoryId: first?.id ?? '' })
      } catch (e) { toast.error((e as Error).message) }
      finally { setLoading(false) }
    })()
  }, [router])
  useEffect(() => {
    const check = () => { const n = window.innerWidth < 1000; setNarrow(n); if (n) setDevice('phone') }
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])

  // ─── Saving (after a pause), undo / redo ───────────────────────────────────
  const pending = useRef<{ input: StoreInput | null; categories: Map<string, string> }>({ input: null, categories: new Map() })
  const timer = useRef<number | null>(null)
  const flush = useCallback(async () => {
    timer.current = null
    const { input: body, categories: renames } = pending.current
    pending.current = { input: null, categories: new Map() }
    if (!body && !renames.size) return
    setSaveState('saving')
    try {
      if (body) { const s = await storeApi.update(body); setStore((cur) => (cur ? { ...cur, status: s.status, slug: s.slug } : s)) }
      for (const [id, name] of renames) await storeApi.updateCategory(id, { name })
      setSaveState('saved')
    } catch (e) { setSaveState('error'); toast.error((e as Error).message) }
  }, [])
  const queue = useCallback((body: StoreInput | null, renames?: Array<{ id: string; name: string }>, now = false) => {
    pending.current.input = mergeInput(pending.current.input, body)
    for (const r of renames ?? []) pending.current.categories.set(r.id, r.name)
    if (timer.current) window.clearTimeout(timer.current)
    setSaveState('saving')
    timer.current = window.setTimeout(flush, now ? 0 : SAVE_PAUSE)
  }, [flush])
  // Leaving with a save still waiting: it goes now.
  useEffect(() => () => { if (timer.current) { window.clearTimeout(timer.current); void flush() } }, [flush])

  /** One history step per text being typed (a new key or a pause of 1.5 s starts the next one). */
  const lastEdit = useRef<{ key: string; at: number } | null>(null)
  const snapshot = (): Snapshot | null => (store ? { store, categories } : null)
  const remember = (key: string) => {
    const now = Date.now(), last = lastEdit.current
    if (!last || last.key !== key || now - last.at > 1500) { const s = snapshot(); if (s) setHistory((h) => pushHistory(h, s)) }
    lastEdit.current = { key, at: now }
  }
  const change = (key: string, next: Store, body: StoreInput | null, now = false) => {
    remember(key); setStore(next); queue(body, [], now)
  }
  const travel = (dir: 'undo' | 'redo') => {
    const now = snapshot()
    if (!now) return
    const r = dir === 'undo' ? undoStep(history, now) : redoStep(history, now)
    if (!r) return
    const back = restoreInput(now, r.state)
    setHistory(r.history); setStore(r.state.store); setCategories(r.state.categories); lastEdit.current = null
    queue(back.input, back.categories, true)
  }

  // ─── The store as the frame draws it ───────────────────────────────────────
  const publicProducts = useMemo(() => products.filter((p) => p.status === 'active').map((p) => productToPublic(p, products)), [products])
  const pub = store as unknown as PublicStore | null
  const nav = useMemo(() => (store?.site_type === 'landing' ? [] : navTree(categories, publicProducts)), [store?.site_type, categories, publicProducts])
  const editingProduct = page.kind === 'product' ? products.find((p) => p.id === page.id) ?? null : null
  const shownProduct = useMemo(() => {
    if (page.kind !== 'product') return null
    if (draft) return draftToPublic(draft, editingProduct?.slug)
    return editingProduct ? productToPublic(editingProduct, products) : null
  }, [page.kind, draft, editingProduct, products])

  const openProduct = (id: string | null, categoryId = '') => {
    const p = id ? products.find((x) => x.id === id) : null
    if (p?.pack) { toast(tx('Les packs se modifient dans Ma boutique → Produits.')); return }
    setDraft(null); setSelected(null); setSheet(false)
    setPage({ kind: 'product', id, categoryId: p?.category_id ?? categoryId })
  }
  const goHome = () => { setDraft(null); setSelected(null); setPage({ kind: 'home' }) }
  const onLink = (href: string) => {
    const m = /\/products\/([^/?#]+)/.exec(href)
    const c = /[?&]c=([^&#]+)/.exec(href)
    if (m) { const p = products.find((x) => x.slug === decodeURIComponent(m[1]!)); if (p) openProduct(p.id) }
    // A category of the menu: its page opens here, editable (never the old step-by-step page).
    else if (c) openCategories(decodeURIComponent(c[1]!))
    else if (/^\/?(\?.*)?$/.test(href)) goHome()
  }
  /** The store's catalogue shows `id` (the store's own menu event), and the frame scrolls to it. */
  const showCategory = (id: string | null) => {
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent(NAV_EVENT, { detail: id }))
      const doc = document.querySelector<HTMLIFrameElement>('iframe[data-live-frame]')?.contentDocument
      window.setTimeout(() => doc?.getElementById('catalogue')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
    }, 40)
  }
  /** « Catégories » of the editor: the store in the middle, the chosen category's page shown and edited live. */
  const openCategories = (id: string | null) => {
    const top = id ? (categories.find((x) => x.id === id)?.parent_id ?? id) : null
    setDraft(null); setSelected(null); setAddAfter(null)
    setPage({ kind: 'categories', id: top })
    if (narrow) setSheet(true)
    showCategory(id)
  }

  // ─── What the store page asks (written texts, « + » boxes, Masquer…) ───────
  const select = (key: string) => {
    if (page.kind === 'categories' && key.startsWith('category:')) {
      const id = key.slice(9)
      setPage({ kind: 'categories', id: categories.find((x) => x.id === id)?.parent_id ?? id })
    }
    setSelected(key); setAddAfter(null)
    // Phone: a text is written in place (the keyboard opens on it); the sheet opens for blocks and « + » boxes only.
    const text = /^(hero\.|banner:|store\.name|announcement\.|category:|product\.)/.test(key)
    if (narrow && !text) setSheet(true)
    const field = PRODUCT_FIELD[key]
    if (field) control.current?.focus(field)
  }
  const setText = (key: string, value: string) => {
    if (!store) return
    if (key === 'product.name') return control.current?.setName(value)
    if (key === 'product.price') return control.current?.setPrice(value)
    const r = applyText(store, categories, key, value)
    remember(key)
    setStore(r.store); setCategories(r.categories)
    queue(r.input, r.category ? [r.category] : [])
  }
  const act = (action: string) => {
    if (!store) return
    const cut = action.indexOf(':')
    const verb = cut < 0 ? action : action.slice(0, cut), arg = cut < 0 ? '' : action.slice(cut + 1)
    if (verb === 'hide') { const w = withSection(store, arg, false); change(`section:${arg}`, w.store, w.input, true); setSelected(null); toast(tx('Section masquée. « Annuler » la remet.')) }
    else if (verb === 'add-section') { setAddAfter(arg); setSelected(null); setPanel('add-section'); if (narrow) setSheet(true) }
    else if (verb === 'photo' && arg === 'hero') heroFile.current?.click()
    else if (verb === 'product') {
      if (arg === 'photos') control.current?.pickPhotos()
      control.current?.focus(PRODUCT_FIELD[action] ?? 'name')
      setSelected(action); if (narrow) setSheet(true)
    }
  }
  const edit: StoreEdit = { selected, select, setText, act, ui: tx }

  async function uploadInto(kind: 'hero' | 'logo', f: File | undefined) {
    if (!f || !store) return
    setUploading(kind)
    try {
      const url = await storeApi.uploadImage(f)
      if (kind === 'hero') change('hero.image', { ...store, hero: { ...heroOf(store.hero), ...(store.hero as object), image_url: url } }, { hero: { image_url: url } }, true)
      else change('logo', { ...store, logo_url: url }, { logoUrl: url }, true)
    } catch (e) { toast.error((e as Error).message) }
    finally { setUploading(null); if (heroFile.current) heroFile.current.value = ''; if (logoFile.current) logoFile.current.value = '' }
  }

  const pickStyle = (id: StyleId) => {
    if (!store) return
    const def = styleById(id)!
    const colors = (PALETTES.find((p) => p.id === def.palette) ?? PALETTES[0]).colors
    change('style', { ...store, theme: id, colors, font: def.font }, { theme: id, colors, font: def.font }, true)
  }

  async function duplicate(p: Product) {
    try {
      const full = await storeApi.product(p.id)
      const copy = await storeApi.createProduct({
        name: `${full.name} (copie)`.slice(0, 120), description: full.description, images: full.images, options: full.option_defs, price: Number(full.price),
        compareAtPrice: full.compare_at_price, categoryId: full.category_id, status: 'draft',
        bundleOffers: (full.bundle_offers ?? []).map((o) => ({ qty: o.qty, price: o.price })),
      })
      // Same lines and prices; stock at 0 (the copy is another article: its pieces are counted on their own).
      const lines = full.store_variants ?? full.variants ?? []
      if (lines.length) await storeApi.setVariants(copy.id, lines.map((v) => ({ options: v.options, price: Number(v.price), stock: 0, sku: null })))
      setProducts((x) => [...x, copy])
      openProduct(copy.id)
      toast.success(tx('Copie prête : changez ce qui diffère, puis « Enregistrer ».'))
    } catch (e) { toast.error((e as Error).message) }
  }

  // ─── Keyboard: Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z (outside the fields of the panel) ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.closest('input, textarea, select, [contenteditable]'))) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); travel(e.shiftKey ? 'redo' : 'undo') }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (loading) return <div style={{ height: '100dvh', display: 'grid', placeItems: 'center', color: 'var(--text-muted)' }}><Loader2 className="animate-spin" /></div>
  if (!store || !pub) return null

  const quality = storeQuality(store, products, categories)
  const fixQuality = (q: QualityItem) => {
    setSheet(false)
    if (q.fix === 'logo') { goHome(); select('store.name') }
    else if (q.fix === 'hero') { goHome(); select('section:hero') }
    else if (q.fix === 'products') openProduct(null, categories[0]?.id ?? '')
    else if (q.fix === 'infos') { goHome(); setSelected(null); setPanel('infos'); if (narrow) setSheet(true) }
    else if (q.fix === 'categories') openCategories(null)
    else {
      const live = products.filter((p) => p.status === 'active' && !p.pack)
      const target = live.find((p) => q.fix === 'photos' ? (p.images?.length ?? 0) < 3 : q.fix === 'descriptions' ? !p.description?.trim() && !p.description_doc
        : (p.store_variants ?? p.variants ?? []).every((v) => Number(v.stock) <= 0))
      if (target) openProduct(target.id)
    }
  }
  const status = store.status
  async function publish() {
    try {
      if (timer.current) { window.clearTimeout(timer.current); await flush() }
      if (!store!.sections?.[SETUP_DONE_KEY]) await storeApi.update({ sections: { ...(store!.sections ?? {}), [SETUP_DONE_KEY]: true } })
      router.push('/store?ouvrir=en-ligne')
    } catch (e) { toast.error((e as Error).message) }
  }

  // ─── Pieces ────────────────────────────────────────────────────────────────
  const frame = (
    <LiveFrame device={device} onLink={onLink} scrollKey={page.kind === 'product' ? `p-${page.id}` : page.kind}>
      <StoreEditProvider value={edit}>
        <StoreShell store={pub} base="" preview lang="fr" nav={nav} fontClasses={STORE_FONT_CLASSES}>
          {page.kind !== 'product'
            ? <StoreHome data={{ store: pub, categories, products: publicProducts, preview: true }} base="" />
            : shownProduct && <ProductView key={page.id ?? 'new'} store={pub} product={shownProduct} base="" preview related={[]} />}
        </StoreShell>
      </StoreEditProvider>
    </LiveFrame>
  )

  const sidePanel = page.kind === 'categories'
    ? <CategoriesPanel store={store} page={page} categories={categories} products={products} onCategories={setCategories} onProducts={setProducts}
        onPick={(id) => { setPage({ kind: 'categories', id }); showCategory(id) }} onNewProduct={(id) => openProduct(null, id)} />
    : page.kind === 'product'
    ? <ProductPanel key={`${page.id ?? 'new'}-${page.categoryId}`} store={store} page={page} categories={categories} products={products} control={control} draft={draft} onDraft={setDraft}
        onSaved={(p) => { setProducts((x) => (x.some((y) => y.id === p.id) ? x.map((y) => (y.id === p.id ? { ...y, ...p } : y)) : [...x, p])); setPage({ kind: 'product', id: p.id, categoryId: p.category_id ?? '' }) }}
        onProduct={(p) => setProducts((x) => x.map((y) => (y.id === p.id ? { ...y, ...p } : y)))}
        onClose={goHome} onDuplicate={editingProduct ? () => duplicate(editingProduct) : undefined}
        onCategory={(c) => { setCategories((x) => [...x, c]); setPage({ kind: 'product', id: page.id, categoryId: c.id }) }} />
    : <HomePanel store={store} categories={categories} products={products} selected={selected} panel={panel} addAfter={addAfter} uploading={uploading}
        onText={setText} onStyle={pickStyle} onChange={change} onUpload={(k) => (k === 'hero' ? heroFile : logoFile).current?.click()}
        onProducts={setProducts} onNewProduct={(id) => openProduct(null, id)} onManageCategories={() => openCategories(null)}
        onCategoryPhoto={async (id, f) => {
          try { const url = await storeApi.uploadImage(f); const c = await storeApi.updateCategory(id, { imageUrl: url }); setCategories((x) => x.map((y) => (y.id === id ? { ...y, ...c } : y))) }
          catch (e) { toast.error((e as Error).message) }
        }}
        onAdd={(id) => {
          if (id === 'announcement') { const a = announcementOf(store.announcement); const text = a.text || tx('Livraison partout au Maroc · Paiement à la livraison'); change('announcement', { ...store, announcement: { ...a, enabled: true, text } }, { announcement: { enabled: true, text, link: a.link } }, true); setSelected('announcement.text') }
          else { const w = withSection(store, id, true); change(`section:${id}`, w.store, w.input, true); setSelected(`section:${id}`) }
          setAddAfter(null); setPanel('store')
        }}
        onDone={() => { setSelected(null); setPanel('store'); setSheet(false) }} />

  const pages = (
    <Pages store={store} products={products} page={page} quality={quality} onHome={goHome} onProduct={openProduct} onFix={fixQuality} onCategories={() => openCategories(null)}
      onPanel={(p) => { goHome(); setSelected(null); setPanel(p); if (narrow) setSheet(true) }} categories={categories} />
  )

  const saveBadge = saveState === 'saving' ? <span style={pill('var(--text-muted)')}><Loader2 size={13} className="animate-spin" /> {tx('Enregistrement…')}</span>
    : saveState === 'error' ? <span style={pill('var(--destructive)')}><AlertCircle size={13} /> {tx('Non enregistré')}</span>
    : saveState === 'saved' ? <span style={pill('var(--success, #16a34a)')}><Check size={13} /> {tx('Enregistré')}</span> : null
  const deviceSwitch = (
    <div role="group" aria-label={tx('Affichage')} style={{ display: 'inline-flex', padding: 3, borderRadius: 10, background: 'var(--bg)', border: '1px solid var(--border)' }}>
      {([['pc', Monitor, 'Ordinateur'], ['phone', Smartphone, 'Téléphone']] as const).map(([d, Icon, lbl]) => (
        <button key={d} type="button" aria-pressed={device === d} onClick={() => setDevice(d)} title={tx(lbl)}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: 0, cursor: 'pointer', padding: narrow ? '6px 9px' : '6px 12px', borderRadius: 8, font: 'inherit', fontSize: 13, fontWeight: 600,
            background: device === d ? 'var(--card)' : 'transparent', color: device === d ? 'var(--text)' : 'var(--text-muted)', boxShadow: device === d ? '0 1px 3px rgba(0,0,0,.12)' : 'none' }}>
          <Icon size={15} />{!narrow && tx(lbl)}
        </button>
      ))}
    </div>
  )
  const iconBtn = (label: string, icon: ReactNode, onClick: () => void) => (
    <button type="button" onClick={onClick} aria-label={tx(label)} title={tx(label)} style={iconStyle(false)}>{icon}</button>
  )
  const liveLink = status === 'online' ? ownerStoreUrl(store.slug) : storePreviewUrl(store.slug)
  const top = (
    <header style={{ height: 56, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10, padding: '0 12px', borderBottom: '1px solid var(--border)', background: 'var(--card)' }}>
      <Link href="/store" aria-label={tx('Retour à Ma boutique')} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text)', textDecoration: 'none', fontWeight: 700, fontSize: 14, minWidth: 0 }}>
        <ArrowLeft size={18} />{!narrow && <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 220 }}>{store.name}</span>}
      </Link>
      {narrow && iconBtn('Pages et réglages', <Menu size={17} />, () => { setSelected(null); setPanel('pages'); setSheet(true) })}
      <div style={{ flex: 1, display: 'flex', justifyContent: 'center' }}>{deviceSwitch}</div>
      {!narrow && saveBadge}
      <button type="button" onClick={() => travel('undo')} disabled={!history.past.length} aria-label={tx('Annuler')} title={tx('Annuler')} style={iconStyle(!history.past.length)}><Undo2 size={16} /></button>
      <button type="button" onClick={() => travel('redo')} disabled={!history.future.length} aria-label={tx('Rétablir')} title={tx('Rétablir')} style={iconStyle(!history.future.length)}><Redo2 size={16} /></button>
      {!narrow && <a href={liveLink} target="_blank" rel="noopener noreferrer" style={{ ...btn('ghost'), textDecoration: 'none', padding: '7px 12px' }}><ExternalLink size={15} /> {tx('Voir')}</a>}
      {status === 'online' && <button type="button" onClick={() => share(storeUrl(store.slug))} aria-label={tx('Partager le lien')} title={tx('Partager le lien')} style={iconStyle(false)}><Share2 size={16} /></button>}
      {status === 'online'
        ? <span style={pill('var(--success, #16a34a)')}><Eye size={13} /> {tx('En ligne')}</span>
        : <button type="button" onClick={publish} style={{ ...btn('primary'), padding: '8px 14px' }}><Rocket size={15} />{!narrow && ` ${tx('Mettre en ligne')}`}</button>}
    </header>
  )
  const hidden = (
    <>
      <input ref={heroFile} type="file" accept={IMAGE_ACCEPT} hidden onChange={(e) => uploadInto('hero', e.target.files?.[0])} />
      <input ref={logoFile} type="file" accept={IMAGE_ACCEPT} hidden onChange={(e) => uploadInto('logo', e.target.files?.[0])} />
    </>
  )

  if (narrow) {
    // Phone / tablet: the store takes the screen; pages, settings and the chosen element open in a sheet from the bottom.
    // The product form stays mounted (hidden) so the page's « + » boxes and texts can reach it.
    const showSheet = sheet || page.kind === 'product' && selected !== null && sheet
    return (
      <div style={{ height: '100dvh', display: 'flex', flexDirection: 'column', background: 'var(--bg)' }}>
        {top}{hidden}
        <div style={{ flex: 1, minHeight: 0 }}>{frame}</div>
        {saveBadge && <div style={{ position: 'fixed', top: 64, insetInlineEnd: 10, zIndex: 5 }}>{saveBadge}</div>}
        {page.kind === 'categories' && !sheet && (
          <button type="button" onClick={() => setSheet(true)} style={{ ...btn('primary'), position: 'fixed', bottom: 16, insetInline: 16, justifyContent: 'center', zIndex: 5 }}>
            <LayoutTemplate size={16} /> {tx('Modifier les catégories')}
          </button>
        )}
        {page.kind === 'product' && !sheet && (
          <button type="button" onClick={() => setSheet(true)} style={{ ...btn('primary'), position: 'fixed', bottom: 16, insetInline: 16, justifyContent: 'center', zIndex: 5 }}>
            <Package size={16} /> {tx('Remplir la fiche produit')}
          </button>
        )}
        <div role="dialog" aria-label={tx('Modifier')} style={{
          position: 'fixed', insetInline: 0, bottom: 0, zIndex: 20, maxHeight: '72dvh', overflowY: 'auto', background: 'var(--card)', borderRadius: '18px 18px 0 0',
          boxShadow: '0 -12px 40px rgba(0,0,0,.22)', padding: '8px 14px 20px', transform: showSheet ? 'none' : 'translateY(110%)', transition: 'transform .22s ease',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '0 0 6px' }}>
            <span aria-hidden style={{ width: 40, height: 4, borderRadius: 9, background: 'var(--border)', margin: '6px auto' }} />
            <button type="button" onClick={() => setSheet(false)} aria-label={tx('Fermer')} style={{ background: 'none', border: 0, color: 'var(--text-muted)', cursor: 'pointer' }}><X size={20} /></button>
          </div>
          {panel === 'pages' && page.kind === 'home' && !selected ? pages : sidePanel}
        </div>
      </div>
    )
  }
  return (
    <div style={{ height: '100dvh', display: 'flex', flexDirection: 'column', background: 'var(--bg)' }}>
      {top}{hidden}
      <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: '250px minmax(0, 1fr) 380px' }}>
        <aside style={{ borderInlineEnd: '1px solid var(--border)', background: 'var(--card)', overflowY: 'auto', padding: 14 }}>{pages}</aside>
        <main style={{ minWidth: 0, minHeight: 0, padding: device === 'phone' ? 12 : '18px 18px 0' }}>{frame}</main>
        <aside style={{ borderInlineStart: '1px solid var(--border)', background: 'var(--card)', overflowY: 'auto', overflowX: 'hidden', padding: 14, minWidth: 0 }}>{sidePanel}</aside>
      </div>
    </div>
  )
}

/** The store's link: the phone's share sheet (WhatsApp…), else copied. */
async function share(url: string) {
  try {
    if (navigator.share) { await navigator.share({ url }); return }
    await navigator.clipboard.writeText(url)
    toast.success(tx('Lien copié : collez-le dans WhatsApp'))
  } catch { /* closed */ }
}
const iconStyle = (disabled: boolean): React.CSSProperties => ({ width: 34, height: 34, display: 'grid', placeItems: 'center', borderRadius: 9, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.4 : 1, flexShrink: 0 })
const pill = (color: string): React.CSSProperties => ({ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5, fontWeight: 600, color, whiteSpace: 'nowrap', padding: '4px 8px', borderRadius: 999, background: 'var(--card)' })
const head: React.CSSProperties = { fontSize: 11, fontWeight: 700, letterSpacing: 0.8, color: 'var(--text-muted)', textTransform: 'uppercase', margin: '14px 0 6px' }
const navItem = (on: boolean): React.CSSProperties => ({
  display: 'flex', alignItems: 'center', gap: 9, width: '100%', padding: '8px 10px', borderRadius: 9, border: 0, cursor: 'pointer', font: 'inherit', fontSize: 13.5, textAlign: 'start',
  background: on ? 'color-mix(in srgb, var(--brand) 12%, transparent)' : 'transparent', color: on ? 'var(--brand)' : 'var(--text)', fontWeight: on ? 700 : 500,
})

// ─── Left column: pages, settings, quality ───────────────────────────────────

function Pages({ store, products, categories, page, quality, onHome, onProduct, onPanel, onFix, onCategories }: {
  store: Store; products: Product[]; categories: Category[]; page: Page; quality: ReturnType<typeof storeQuality>
  onHome: () => void; onProduct: (id: string | null, categoryId?: string) => void; onPanel: (p: Panel) => void; onFix: (q: QualityItem) => void
  onCategories: () => void
}) {
  const live = products.filter((p) => p.status === 'active' || p.status === 'draft').sort((a, b) => a.position - b.position)
  const todo = quality.items.filter((x) => !x.done)
  const firstCat = categories.filter((c) => !c.parent_id).sort((a, b) => a.position - b.position)[0]?.id ?? ''
  return (
    <div>
      <div style={{ ...head, marginTop: 0 }}>{tx('Pages')}</div>
      <button type="button" style={navItem(page.kind === 'home')} onClick={onHome}><House size={16} /> {tx('Accueil')}</button>
      <div style={{ ...head }}>{tx('Produits')}</div>
      <div style={{ display: 'grid', gap: 2, maxHeight: 260, overflowY: 'auto' }}>
        {live.map((p) => (
          <button key={p.id} type="button" style={navItem(page.kind === 'product' && page.id === p.id)} onClick={() => onProduct(p.id)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {p.images?.[0] ? <img src={p.images[0]} alt="" style={{ width: 22, height: 22, borderRadius: 5, objectFit: 'cover', flexShrink: 0 }} /> : <Package size={16} />}
            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</span>
            {p.status === 'draft' && <span style={{ marginInlineStart: 'auto', fontSize: 10.5, color: 'var(--text-muted)' }}>{tx('Brouillon')}</span>}
          </button>
        ))}
      </div>
      <button type="button" style={{ ...navItem(page.kind === 'product' && page.id === null), color: 'var(--brand)' }} onClick={() => onProduct(null, firstCat)}><Plus size={16} /> {tx('Nouveau produit')}</button>
      <div style={head}>{tx('Boutique')}</div>
      <button type="button" style={navItem(false)} onClick={() => onPanel('store')}><Palette size={16} /> {tx('Style et couleurs')}</button>
      <button type="button" style={navItem(false)} onClick={() => onPanel('infos')}><StoreIcon size={16} /> {tx('Infos et livraison')}</button>
      {store.site_type !== 'landing' && <button type="button" style={navItem(page.kind === 'categories')} onClick={onCategories}><LayoutTemplate size={16} /> {tx('Catégories')}</button>}
      <div style={{ marginTop: 16, padding: 12, borderRadius: 12, border: '1px solid color-mix(in srgb, var(--success, #16a34a) 35%, transparent)', background: 'color-mix(in srgb, var(--success, #16a34a) 7%, transparent)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: 'var(--text)' }}><Gauge size={15} /> {tx('Qualité de la boutique')}</div>
        <div style={{ fontSize: 24, fontWeight: 800, color: quality.score >= 80 ? 'var(--success, #16a34a)' : quality.score >= 50 ? 'var(--warning, #d97706)' : 'var(--destructive)', margin: '2px 0 4px' }}>{quality.score} %</div>
        <div style={{ height: 6, borderRadius: 9, background: 'var(--border)', overflow: 'hidden', marginBottom: 8 }}><div style={{ width: `${quality.score}%`, height: '100%', background: 'var(--success, #16a34a)' }} /></div>
        {todo.length === 0 ? <p style={{ ...muted, fontSize: 12.5 }}>{tx('Tout est prêt pour vendre.')}</p> : todo.slice(0, 4).map((q) => (
          <button key={q.key} type="button" onClick={() => onFix(q)} style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%', padding: '5px 0', border: 0, background: 'none', cursor: 'pointer', font: 'inherit', fontSize: 12.5, color: 'var(--text)', textAlign: 'start' }}>
            <span style={{ width: 6, height: 6, borderRadius: 9, background: 'var(--warning, #d97706)', flexShrink: 0 }} />
            <span style={{ flex: 1 }}>{tx(q.text, q.count !== undefined ? [q.count] : undefined)}</span><ChevronRight size={14} className="sf-flip-ui" />
          </button>
        ))}
      </div>
      <p style={{ ...muted, fontSize: 11.5, marginTop: 12 }}>{store.status === 'online' ? tx('Vos changements sont en ligne dès qu’ils sont enregistrés.') : tx('Votre boutique n’est pas encore en ligne : seul vous la voyez.')}</p>
    </div>
  )
}

// ─── Right column (home): the chosen element, the style, the infos, « + Ajouter une section » ──

function HomePanel({ store, categories, products, selected, panel, addAfter, uploading, onText, onStyle, onChange, onUpload, onCategoryPhoto, onAdd, onDone, onProducts, onNewProduct, onManageCategories }: {
  store: Store; categories: Category[]; products: Product[]; selected: string | null; panel: Panel; addAfter: string | null; uploading: string | null
  onText: (key: string, value: string) => void; onStyle: (id: StyleId) => void
  onChange: (key: string, next: Store, body: StoreInput | null, now?: boolean) => void
  onUpload: (k: 'hero' | 'logo') => void; onCategoryPhoto: (id: string, f: File) => void; onAdd: (id: string) => void; onDone: () => void
  onProducts: (update: (list: Product[]) => Product[]) => void; onNewProduct: (categoryId: string) => void
  onManageCategories?: () => void
}) {
  const hero = heroOf(store.hero)
  const photos = products.flatMap((p) => p.images?.slice(0, 1) ?? []).slice(0, 5)
  const title = (t: string, hint?: string) => (
    <div style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <strong style={{ fontSize: 15, color: 'var(--text)' }}>{tx(t)}</strong>
        {selected && <button type="button" onClick={onDone} style={{ ...btn('ghost'), padding: '4px 10px', fontSize: 12.5 }}><Check size={14} /> {tx('OK')}</button>}
      </div>
      {hint && <p style={{ ...muted, fontSize: 12.5, marginTop: 2 }}>{tx(hint)}</p>}
    </div>
  )
  const field = (k: string, lbl: string, value: string, max: number) => (
    <label style={{ display: 'block', marginBottom: 10 }}>
      <span style={label}>{tx(lbl)}</span>
      <input value={value} maxLength={max} onChange={(e) => onText(k, e.target.value)} style={input} />
    </label>
  )

  if (addAfter !== null && panel === 'add-section') {
    const on = store.sections ?? {}
    const offered = sectionsFor(store.profile ?? 'autre', store.site_type ?? 'boutique').filter((s) => !on[s.id] && s.id !== 'whatsapp_button')
    const ann = announcementOf(store.announcement)
    return (
      <div>
        {title('Ajouter une section', 'Elle apparaît à sa place sur la boutique. Vous pourrez la masquer à tout moment.')}
        <div style={{ display: 'grid', gap: 8 }}>
          {!ann.enabled && <AddRow label="Barre d’annonce" hint="Une ligne en haut de chaque page (livraison, promo…)" onAdd={() => onAdd('announcement')} />}
          {offered.map((s) => <AddRow key={s.id} label={s.label} hint={s.hint} onAdd={() => onAdd(s.id)} />)}
          {offered.length === 0 && ann.enabled && <p style={muted}>{tx('Toutes les sections de votre niche sont déjà sur la boutique.')}</p>}
        </div>
      </div>
    )
  }
  if (selected === 'store.name') return (
    <div>
      {title('Nom et logo', 'Le nom s’écrit aussi directement sur la boutique.')}
      {field('store.name', 'Nom de la boutique', store.name, 60)}
      <span style={label}>{tx('Logo')}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {store.logo_url && <img src={store.logo_url} alt="" style={{ width: 52, height: 52, borderRadius: 10, objectFit: 'cover', border: '1px solid var(--border)' }} />}
        <button type="button" onClick={() => onUpload('logo')} style={btn('ghost')}>{uploading === 'logo' ? <Loader2 size={15} className="animate-spin" /> : <ImagePlus size={15} />} {tx(store.logo_url ? 'Changer le logo' : 'Ajouter un logo')}</button>
        {store.logo_url && <button type="button" onClick={() => onChange('logo', { ...store, logo_url: null }, { logoUrl: null }, true)} aria-label={tx('Retirer le logo')} style={{ ...btn('ghost'), padding: 8 }}><Trash2 size={15} /></button>}
      </div>
    </div>
  )
  if (selected === 'announcement.text') {
    const a = announcementOf(store.announcement)
    return (
      <div>
        {title('Barre d’annonce', 'Une ligne en haut de chaque page. Écrivez-la directement sur la boutique ou ici.')}
        {field('announcement.text', 'Texte', a.text, 120)}
        <button type="button" onClick={() => onChange('announcement', { ...store, announcement: { ...a, enabled: false } }, { announcement: { enabled: false, text: a.text, link: a.link } }, true)} style={btn('ghost')}><Trash2 size={15} /> {tx('Retirer la barre')}</button>
      </div>
    )
  }
  const cat = selected?.startsWith('category:') ? categories.find((c) => c.id === selected.slice(9)) : null
  if (cat) return (
    <div>
      {title('Catégorie', 'Son nom s’écrit directement sur la boutique.')}
      {field(`category:${cat.id}`, 'Nom', cat.name, 60)}
      <span style={label}>{tx('Photo de la catégorie')}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {cat.image_url && <img src={cat.image_url} alt="" style={{ width: 56, height: 56, borderRadius: 10, objectFit: 'cover' }} />}
        <label style={{ ...btn('ghost'), cursor: 'pointer' }}><ImagePlus size={15} /> {tx(cat.image_url ? 'Changer la photo' : 'Ajouter une photo')}
          <input type="file" accept={IMAGE_ACCEPT} hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onCategoryPhoto(cat.id, f); e.target.value = '' }} />
        </label>
      </div>
      <p style={{ ...muted, fontSize: 12, marginTop: 10 }}>{tx('Sans photo, la boutique montre la photo d’un de ses produits.')}</p>
      <div style={{ borderTop: '1px solid var(--border)', marginTop: 16, paddingTop: 14 }}>
        <CategoryProducts key={cat.id} category={cat} categories={categories} products={products} onProducts={onProducts} onNewProduct={onNewProduct} />
      </div>
    </div>
  )
  if (selected?.startsWith('hero.') || selected?.startsWith('banner:') || selected === 'section:hero') {
    const banners = bannersOf(store.banners)
    const slides = (
      <BannersEditor narrow value={banners} categories={categories} products={products} upload={(f) => storeApi.uploadImage(f)}
        onChange={(v) => onChange('banners', { ...store, banners: v }, { banners: v })} />
    )
    // With slides, they are the banner (the single photo and its title do not show): the slides come first.
    if (banners.length) return (
      <div>
        {title('Bannières d’accueil', 'Cliquez sur un texte d’une bannière pour l’écrire directement.')}
        {slides}
        <p style={{ ...muted, fontSize: 12, marginTop: 12 }}>{tx('Sans bannière, la boutique montre une seule photo avec son titre et son bouton.')}</p>
      </div>
    )
    return (
      <div>
        {title('Bannière d’accueil', 'Cliquez sur un texte de la boutique pour l’écrire directement.')}
        {field('hero.title', 'Titre', String((store.hero as { title?: string } | null)?.title ?? store.name), 80)}
        {field('hero.text', 'Ligne sous le titre', String((store.hero as { text?: string } | null)?.text ?? ''), 160)}
        {field('hero.cta', 'Texte du bouton', String((store.hero as { cta?: string } | null)?.cta ?? ''), 40)}
        <span style={label}>{tx('Photo')}</span>
        <button type="button" onClick={() => onUpload('hero')} style={{ ...btn('ghost'), marginBottom: 12 }}>{uploading === 'hero' ? <Loader2 size={15} className="animate-spin" /> : <ImagePlus size={15} />} {tx(hero.image_url ? 'Changer la photo' : 'Ajouter une photo')}</button>
        <span style={label}>{tx('Voile sur la photo')}</span>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14 }}>
          {(['dark', 'light'] as const).map((m) => (
            <button key={m} type="button" aria-pressed={hero.mode === m} onClick={() => onChange('hero.mode', { ...store, hero: { ...(store.hero as object), mode: m } }, { hero: { mode: m } })}
              style={{ ...btn(hero.mode === m ? 'primary' : 'ghost'), padding: '6px 12px' }}>{tx(m === 'dark' ? 'Sombre' : 'Clair')}</button>
          ))}
          <input type="range" min={0} max={70} step={5} value={hero.opacity} aria-label={tx('Opacité')} style={{ flex: 1 }}
            onChange={(e) => onChange('hero.opacity', { ...store, hero: { ...(store.hero as object), opacity: Number(e.target.value) } }, { hero: { opacity: Number(e.target.value) } })} />
        </div>
        <span style={label}>{tx('Diaporama (jusqu’à 6 bannières)')}</span>
        <p style={{ ...muted, fontSize: 12, marginBottom: 8 }}>{tx('Avec au moins une bannière, elles défilent à la place de la photo.')}</p>
        {slides}
      </div>
    )
  }
  if (selected?.startsWith('section:') || panel === 'infos') {
    const id = selected?.slice(8) ?? ''
    const def = SECTIONS.find((s) => s.id === id)
    const infos = panel === 'infos' || id === 'delivery' || id === 'footer' || id === 'benefits' || id === 'trust'
    return (
      <div>
        {title(def?.label ?? 'Infos et livraison', def?.hint ?? 'Ce que vos clients lisent sur la livraison et pour vous contacter.')}
        {def && id !== 'catalog' && id !== 'footer' && (
          <button type="button" onClick={() => { const n = { ...store, sections: { ...(store.sections ?? {}), [id]: false } }; onChange(`section:${id}`, n, { sections: n.sections }, true); onDone() }} style={{ ...btn('ghost'), marginBottom: 14 }}>
            <Eye size={15} /> {tx('Masquer cette section')}
          </button>
        )}
        {infos && <Infos store={store} onChange={onChange} />}
        {id === 'categories' && onManageCategories && <button type="button" onClick={onManageCategories} style={btn('ghost')}><LayoutTemplate size={15} /> {tx('Gérer les catégories')}</button>}
      </div>
    )
  }
  // Nothing chosen: the style, the colours, the font.
  const colors: Colors = { ...PALETTES[0].colors, ...(store.colors ?? {}) }
  return (
    <div>
      {title('Style de la boutique', 'Cliquez sur un texte de la boutique pour l’écrire directement, ou sur un bloc pour le modifier.')}
      <StylePicker compact value={styleById(store.theme)?.id ?? null} photos={photos} name={store.name} onPick={onStyle} />
      <div style={{ ...head, marginTop: 18 }}>{tx('Couleurs')}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {PALETTES.map((p) => {
          const on = JSON.stringify(p.colors) === JSON.stringify(colors)
          return (
            <button key={p.id} type="button" title={tx(p.label)} aria-pressed={on} onClick={() => onChange('colors', { ...store, colors: p.colors }, { colors: p.colors }, true)}
              style={{ display: 'flex', borderRadius: 999, overflow: 'hidden', padding: 0, cursor: 'pointer', border: on ? '2px solid var(--brand)' : '1px solid var(--border)', width: 54, height: 26 }}>
              {[p.colors.background, p.colors.primary, p.colors.button].map((c, i) => <span key={i} style={{ display: 'block', flex: 1, height: '100%', background: c }} />)}
            </button>
          )
        })}
      </div>
      <div style={{ ...head, marginTop: 18 }}>{tx('Police')}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {FONTS.map((f) => (
          <button key={f.id} type="button" aria-pressed={store.font === f.id} onClick={() => onChange('font', { ...store, font: f.id }, { font: f.id }, true)}
            style={{ ...btn(store.font === f.id ? 'primary' : 'ghost'), padding: '6px 12px', fontFamily: f.css }}>{f.label}</button>
        ))}
      </div>
      <p style={{ ...muted, fontSize: 12, marginTop: 16 }}>{tx('Tout le reste (livraison, messages, domaine) reste dans Ma boutique.')}</p>
    </div>
  )
}

function AddRow({ label: l, hint, onAdd }: { label: string; hint: string; onAdd: () => void }) {
  return (
    <button type="button" onClick={onAdd} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)', cursor: 'pointer', font: 'inherit', textAlign: 'start', color: 'var(--text)' }}>
      <span style={{ width: 28, height: 28, borderRadius: 8, display: 'grid', placeItems: 'center', background: 'color-mix(in srgb, var(--brand) 14%, transparent)', color: 'var(--brand)', flexShrink: 0 }}><Plus size={16} /></span>
      <span style={{ flex: 1 }}><strong style={{ display: 'block', fontSize: 13.5 }}>{tx(l)}</strong><span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx(hint)}</span></span>
    </button>
  )
}

/** WhatsApp, city, delivery and return texts: saved after a pause, like the texts written on the store. */
function Infos({ store, onChange }: { store: Store; onChange: (key: string, next: Store, body: StoreInput | null, now?: boolean) => void }) {
  const row = (k: 'whatsapp' | 'city' | 'delivery_text' | 'return_text', lbl: string, body: (v: string) => StoreInput, multi = false, hint?: string) => (
    <label style={{ display: 'block', marginBottom: 12 }}>
      <span style={label}>{tx(lbl)}</span>
      {multi
        ? <textarea value={store[k] ?? ''} rows={3} maxLength={500} onChange={(e) => onChange(k, { ...store, [k]: e.target.value }, body(e.target.value))} style={{ ...input, resize: 'vertical' }} />
        : <input value={store[k] ?? ''} maxLength={k === 'whatsapp' ? 20 : 60} inputMode={k === 'whatsapp' ? 'tel' : undefined} onChange={(e) => onChange(k, { ...store, [k]: e.target.value }, body(e.target.value))} style={input} />}
      {hint && <span style={{ ...muted, fontSize: 11.5, display: 'block', marginTop: 3 }}>{tx(hint)}</span>}
    </label>
  )
  return (
    <div>
      {row('whatsapp', 'WhatsApp de la boutique', (v) => ({ whatsapp: v.trim() || null }), false, 'Ex. : 06 12 34 56 78. Le bouton WhatsApp et le pied de page l’utilisent.')}
      {row('city', 'Ville', (v) => ({ city: v.trim() || null }))}
      {row('delivery_text', 'Texte de livraison', (v) => ({ deliveryText: v.trim() || null }), true, 'Ex. : Livraison en 24 à 48 h partout au Maroc.')}
      {row('return_text', 'Texte de retour', (v) => ({ returnText: v.trim() || null }), true)}
    </div>
  )
}

// ─── Right column (product page): the product form, beside its page ──────────

function ProductPanel({ store, page, categories, products, control, draft, onDraft, onSaved, onProduct, onClose, onDuplicate, onCategory }: {
  store: Store; page: Extract<Page, { kind: 'product' }>; categories: Category[]; products: Product[]
  control: React.MutableRefObject<ProductEditorControl | null>; draft: ProductDraft | null; onDraft: (d: ProductDraft) => void
  onSaved: (p: Product) => void; onProduct: (p: Product) => void; onClose: () => void; onDuplicate?: () => void
  /** A catalogue without any category: the first one, made here in one tap. */
  onCategory: (c: Category) => void
}) {
  if (store.site_type !== 'landing' && !categories.length) return (
    <div>
      <strong style={{ fontSize: 15, color: 'var(--text)', display: 'block', marginBottom: 8 }}>{tx('Votre premier produit')}</strong>
      <QuickCategory profile={store.profile ?? 'autre'} onCreated={onCategory} />
    </div>
  )
  const checks = draft ? productChecklist(draft) : []
  const sizes = draft?.options.some((o) => isSizeOption(o.name) && o.values.length > 0)
  const colors = draft?.options.some((o) => isColorOption(o.name) && o.values.length > 0)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12 }}>
      {checks.length > 0 && (
        <div style={{ padding: 12, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)' }}>
          <strong style={{ fontSize: 13.5, color: 'var(--text)' }}>{tx('Pour bien vendre ce produit')}</strong>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 10px', marginTop: 6 }}>
            {checks.map((c) => (
              <button key={c.key} type="button" onClick={() => { if (c.key === 'photos' && !c.done) control.current?.pickPhotos(); control.current?.focus(c.key) }}
                style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: c.done ? 'var(--success, #16a34a)' : 'var(--text-muted)', background: 'none', border: 0, padding: '2px 0', cursor: 'pointer', font: 'inherit', textAlign: 'start' }}>
                {c.done ? <Check size={13} /> : <span style={{ width: 11, height: 11, borderRadius: 9, border: '1.5px solid currentColor', flexShrink: 0 }} />}{tx(c.text)}
              </button>
            ))}
          </div>
          {profileOf(store.profile).options.some((o) => isSizeOption(o.name)) && !sizes && <p style={{ ...muted, fontSize: 12, marginTop: 8 }}>{tx('Astuce : ajoutez les tailles, vos clients choisissent sans vous écrire.')}</p>}
          {!colors && profileOf(store.profile).fields.colorSwatches && <p style={{ ...muted, fontSize: 12, marginTop: 4 }}>{tx('Astuce : une couleur par photo aide le client à choisir.')}</p>}
        </div>
      )}
      {draft && (!draft.name.trim() || !draft.description.trim()) && (
        <div style={{ padding: 12, borderRadius: 12, background: 'linear-gradient(135deg, color-mix(in srgb, var(--brand) 10%, transparent), color-mix(in srgb, #db2777 8%, transparent))' }}>
          <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5, color: 'var(--text)' }}><Sparkles size={15} /> {tx('À partir d’une photo')}</strong>
          <p style={{ ...muted, fontSize: 12.5, margin: '4px 0 8px' }}>{tx('Ajoutez une photo : Sellio propose le nom, la description et la catégorie. Vous corrigez puis vous enregistrez.')}</p>
          <button type="button" onClick={() => (draft.images.length ? control.current?.fromPhoto() : control.current?.pickPhotos())} style={{ ...btn('primary'), padding: '7px 12px' }}>
            {draft.images.length ? <><Sparkles size={14} /> {tx('Remplir depuis la photo')}</> : <><ImagePlus size={14} /> {tx('Ajouter une photo')}</>}
          </button>
        </div>
      )}
      {onDuplicate && <button type="button" onClick={onDuplicate} style={{ ...btn('ghost'), justifySelf: 'start' }}><Copy size={15} /> {tx('Dupliquer ce produit')}</button>}
      <ProductEditor productId={page.id} initialCategoryId={page.categoryId} requireCategory={store.site_type !== 'landing'} profile={store.profile ?? 'autre'}
        categories={categories} products={products} onProduct={onProduct} onSaved={onSaved} onClose={onClose} onDraft={onDraft} control={control} />
    </div>
  )
}


// ─── « Catégories » of the editor (Dec 2026) ─────────────────────────────────

/**
 * The store stays in the middle, on the chosen category's page; here: the list, a new category, and the chosen one
 * (name, photo, sub-categories, its products: pick, order, take out, new product). Its name can also be written on the
 * store itself. Same rules and calls as Ma boutique → Catégories (CategoriesStep), which the editor never opens.
 */
function CategoriesPanel({ store, page, categories, products, onCategories, onProducts, onPick, onNewProduct }: {
  store: Store; page: Extract<Page, { kind: 'categories' }>; categories: Category[]; products: Product[]
  onCategories: (c: Category[]) => void; onProducts: (update: (list: Product[]) => Product[]) => void
  onPick: (id: string | null) => void; onNewProduct: (categoryId: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const run: Run = async (fn) => {
    setBusy(true)
    try { await fn(); return true }
    catch (e) { toast.error((e as Error).message); storeApi.categories().then(onCategories).catch(() => {}); return false }
    finally { setBusy(false) }
  }
  const tops = categories.filter((c) => !c.parent_id).sort((a, b) => a.position - b.position)
  const current = tops.find((c) => c.id === page.id) ?? null
  const count = (c: Category) => {
    const ids = new Set([c.id, ...categories.filter((k) => k.parent_id === c.id).map((k) => k.id)])
    return products.filter((p) => p.status !== 'archived' && p.category_id && ids.has(p.category_id)).length
  }
  if (store.site_type === 'landing') return <p style={muted}>{tx('Une landing page présente un seul produit : pas besoin de catégories. Passez à l’étape suivante.')}</p>
  if (adding) return <NewCategory categories={categories} busy={busy} run={run} onChange={onCategories} onDone={(c) => { setAdding(false); if (c) onPick(c.id) }} />
  if (current) return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <button type="button" onClick={() => onPick(null)} style={{ ...btn('ghost'), alignSelf: 'flex-start', padding: '6px 10px' }}><ArrowLeft size={15} className="sf-flip-ui" /> {tx('Toutes les catégories')}</button>
      <CategoryPanel key={`${current.id}:${current.name}`} cat={current} categories={categories} products={products} busy={busy} run={run} onChange={onCategories}
        onClose={() => onPick(null)} catalog={products} onProducts={onProducts} onAddProduct={onNewProduct} />
    </div>
  )
  return (
    <div>
      <div style={{ fontWeight: 800, fontSize: 16, color: 'var(--text)' }}>{tx('Catégories')}</div>
      <p style={{ ...muted, fontSize: 12.5, margin: '4px 0 12px' }}>{tx('Choisissez une catégorie : sa page s’affiche sur la boutique, vous la modifiez ici ou en écrivant son nom directement dessus.')}</p>
      <div style={{ display: 'grid', gap: 6 }}>
        {tops.map((c) => {
          const kids = categories.filter((k) => k.parent_id === c.id).length
          return (
            <button key={c.id} type="button" onClick={() => onPick(c.id)}
              style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 12, border: '1px solid var(--border)', background: 'var(--card)', cursor: 'pointer', font: 'inherit', textAlign: 'start', color: 'var(--text)' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {c.image_url ? <img src={c.image_url} alt="" style={{ width: 38, height: 38, borderRadius: 9, objectFit: 'cover' }} />
                : <span style={{ width: 38, height: 38, borderRadius: 9, background: 'var(--bg)', display: 'grid', placeItems: 'center', fontWeight: 800 }}>{c.name.slice(0, 1).toUpperCase()}</span>}
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontWeight: 700, fontSize: 14 }}>{c.name}</span>
                <span style={{ display: 'block', fontSize: 12, color: 'var(--text-muted)' }}>
                  {tx('{0} produit(s)', [count(c)])}{kids ? ` · ${tx('{0} sous-catégorie(s)', [kids])}` : ''}
                </span>
              </span>
              <ChevronRight size={16} className="sf-flip-ui" style={{ color: 'var(--text-muted)' }} />
            </button>
          )
        })}
      </div>
      <button type="button" onClick={() => setAdding(true)} disabled={busy} style={{ ...btn('primary', busy), marginTop: 12 }}><Plus size={15} /> {tx('Nouvelle catégorie')}</button>
    </div>
  )
}
