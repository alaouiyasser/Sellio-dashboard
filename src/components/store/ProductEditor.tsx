'use client'
// One product, always in a category (except on a landing page): photos, price, an AI draft of the
// description from the first photo, options as chips pre-filled by the niche (colour swatches
// for the niches that have colours), the table of every combination (tick what you sell, price
// and stock per line, bulk fill), the size guide when the product has a size option, and for car
// parts only the compatible vehicles.
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import { toast } from 'sonner'
import { Check, ImagePlus, Loader2, Pencil, Star, Plus, Sparkles, Trash2, X } from 'lucide-react'
import {
  combinations, comboKey, isColorOption, productShippingMode, profileOf, storeApi,
  type Category, type OptionDef, type Product, type ShippingMode, type SizeGuide, type StoreProfile,
} from '@/lib/store-api'
import { isSizeOption } from '@/lib/storefront'
import { matchGuide } from '@/lib/size-guide'
import { stockDrift } from '@/lib/stock'
import { applyBasePrice, linkedKeys, shownPriceMismatch } from '@/lib/variant-price'
import SizeGuideField from './SizeGuideField'
import RichDescriptionEditor from './RichDescriptionEditor'
import { docIsRich, docToPlain, docToTextarea, normalizeDoc, plainToDoc, type DescriptionDoc } from '@/lib/rich-description'
import Swatch from '@/components/storefront/Swatch'
import { colorsOf, merchantSwatch, pruneOptionExtras, swatchColors } from '@/lib/store-colors'
import { tx, txLocale } from '@/lib/i18n'
import { btn, card, chip, input, label, muted } from './ui'
import type { ProductDraft } from '@/lib/studio'
import { IMAGE_ACCEPT } from '@/lib/image-file'

/** What the store editor (components/store/studio) does on the form from the store page: a text written there, « + » boxes. */
export interface ProductEditorControl {
  setName: (v: string) => void
  setPrice: (v: string) => void
  pickPhotos: () => void
  /** The AI draft from the first photo (name and category too when they are missing). */
  fromPhoto: () => void
  /** Scrolls to a part of the form and puts the cursor in it: photos, name, price, compare, options, guide, offers, description, category, stock. */
  focus: (field: string) => void
}

const MAX_OPTIONS = 3, MAX_VALUES = 30, MAX_VARIANTS = 200, MAX_IMAGES = 10, MAX_FITMENTS = 300

interface Row { sold: boolean; price: string; stock: string; sku: string }
interface FitRow { make: string; model: string; yearFrom: string; yearTo: string }

const num = (s: string) => Number(String(s).replace(',', '.').trim())
const MAX_OFFERS = 3
interface OfferRow { qty: string; price: string }
/** ISO date → the value of an <input type="datetime-local"> in the merchant's own time zone. */
function toLocalInput(iso: string | null | undefined): string {
  const t = iso ? new Date(iso) : null
  if (!t || Number.isNaN(t.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}T${pad(t.getHours())}:${pad(t.getMinutes())}`
}

/** What each delivery mode means for the buyer (French source; translated by tx). */
const SHIP_HELP: Record<ShippingMode, string> = {
  store: 'Le frais de la ville du client, sinon votre frais par défaut (Ma boutique → Livraison).',
  custom: 'Ce produit a son propre frais de livraison, quelle que soit la ville.',
  surcharge: 'Pour un produit lourd ou volumineux : le frais de la boutique plus ce supplément.',
  free: 'Le client ne paie pas de livraison pour ce produit. La page produit affiche « Livraison gratuite ».',
  included: 'Votre prix couvre déjà la livraison : le client ne paie rien en plus. La page produit affiche « Livraison incluse ».',
}

export default function ProductEditor({ productId, initialCategoryId = '', requireCategory = true, profile, categories, products, onProduct, onSaved, onClose, onDraft, control }: {
  productId: string | null; initialCategoryId?: string; requireCategory?: boolean; profile: StoreProfile; categories: Category[]
  /** The store's products: a size guide made here can go to the similar ones too. onProduct: one of them changed. */
  products: Product[]; onProduct: (p: Product) => void
  onSaved: (p: Product) => void; onClose: () => void
  /** The store editor: what the form holds, on every change (it draws the product page from it). */
  onDraft?: (d: ProductDraft) => void
  /** The store editor: acts on the form from the store page. */
  control?: MutableRefObject<ProductEditorControl | null>
}) {
  const preset = profileOf(profile)
  const [describing, setDescribing] = useState(false)
  const [loading, setLoading] = useState(!!productId)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  /** Stock of each line (comboKey) when the product was loaded: sent as stockBase. */
  const loadedStock = useRef<Record<string, number>>({})
  // Lines that follow "Prix (DH)" while it is edited (taken on focus, lib/variant-price.ts).
  const linked = useRef<string[] | null>(null)

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  // Rich description (Lot C). Untouched → saved exactly as loaded (an old plain description stays plain text).
  const [doc, setDoc] = useState<DescriptionDoc | null>(null)
  const [docKey, setDocKey] = useState(0)
  const [docDirty, setDocDirty] = useState(false)
  const [price, setPrice] = useState('')
  const [compareAt, setCompareAt] = useState('')
  // Quantity offers ("2 pour 349 DH": price = total for qty) and the countdown, both shown on the product page.
  const [offers, setOffers] = useState<OfferRow[]>([])
  const [countdown, setCountdown] = useState('')
  const [loadedCountdown, setLoadedCountdown] = useState('')
  // Delivery of this product inside the order's ONE fee (see ShippingMode); shipFee for custom / surcharge only.
  const [shipMode, setShipMode] = useState<ShippingMode>('store')
  const [shipFee, setShipFee] = useState('')
  const [images, setImages] = useState<string[]>([])
  const [categoryId, setCategoryId] = useState<string>(initialCategoryId)
  const [options, setOptions] = useState<OptionDef[]>([])
  const [rows, setRows] = useState<Record<string, Row>>({})
  const [bulkPrice, setBulkPrice] = useState('')
  const [bulkStock, setBulkStock] = useState('')
  const [fitments, setFitments] = useState<FitRow[]>([])
  const [newOption, setNewOption] = useState('')
  const [custom, setCustom] = useState<Record<string, string>>({})
  /** Guide chosen for this product ('' = none); null = the store's guide for this kind of article (matchGuide). */
  const [chosenGuide, setChosenGuide] = useState<string | null>(null)
  /** The store's guides; null while loading or when they cannot be loaded (the field is then hidden). */
  const [guides, setGuides] = useState<SizeGuide[] | null>(null)

  useEffect(() => { storeApi.sizeGuides().then(setGuides).catch(() => setGuides(null)) }, [])

  useEffect(() => {
    if (!productId) return
    storeApi.product(productId).then((p) => {
      setName(p.name); setDescription(p.description ?? ''); setPrice(String(p.price ?? ''))
      setDoc(normalizeDoc(p.description_doc) ?? plainToDoc(p.description)); setDocKey((k) => k + 1); setDocDirty(false)
      setCompareAt(p.compare_at_price ? String(p.compare_at_price) : ''); setShipMode(productShippingMode(p)); setShipFee(p.shipping_fee != null ? String(p.shipping_fee) : ''); setImages(p.images ?? []); setCategoryId(p.category_id ?? initialCategoryId)
      const defs = p.option_defs ?? []
      setOptions(defs)
      const r: Record<string, Row> = {}
      const base: Record<string, number> = {}
      for (const v of p.variants ?? []) {
        const k = comboKey(defs, v.options)
        r[k] = { sold: true, price: String(v.price), stock: String(v.stock), sku: v.sku ?? '' }
        base[k] = Number(v.stock) || 0
      }
      loadedStock.current = base
      // Combinations not sold yet: shown unticked.
      for (const c of combinations(defs)) { const k = comboKey(defs, c); if (!r[k]) r[k] = { sold: false, price: String(p.price ?? ''), stock: '0', sku: '' } }
      setRows(r)
      // Without sizes until now, it never had the choice: it takes the store's guide like a new product.
      setChosenGuide(p.size_guide_id ?? (defs.some((o) => isSizeOption(o.name) && o.values.length > 0) ? '' : null))
      setOffers((p.bundle_offers ?? []).filter((o) => Number(o.qty) > 1).map((o) => ({ qty: String(o.qty), price: String(o.price) })))
      const cd = toLocalInput(p.countdown_ends_at); setCountdown(cd); setLoadedCountdown(cd)
      setFitments((p.fitments ?? []).map((f) => ({ make: f.make, model: f.model, yearFrom: f.year_from ? String(f.year_from) : '', yearTo: f.year_to ? String(f.year_to) : '' })))
    }).catch((e) => { toast.error((e as Error).message); onClose() }).finally(() => setLoading(false))
  }, [productId]) // eslint-disable-line react-hooks/exhaustive-deps

  const combos = useMemo(() => combinations(options), [options])
  const root = useRef<HTMLDivElement>(null)
  // The storefront shows the guide next to the first size-like option (lib/storefront.ts sizeGuideOf).
  const sizeOption = options.find((o) => isSizeOption(o.name) && o.values.length > 0) ?? null
  const article = sizeOption && { name, category: categories.find((c) => c.id === categoryId)?.name ?? null, sizeLabel: sizeOption.name, sizes: sizeOption.values }
  const guideId = chosenGuide ?? (article && matchGuide(article, guides ?? [])?.id) ?? ''
  const tooMany = combos.length > MAX_VARIANTS
  const rowOf = (k: string): Row => rows[k] ?? { sold: true, price, stock: '0', sku: '' }
  const setRow = (k: string, patch: Partial<Row>) => setRows((r) => ({ ...r, [k]: { ...rowOf(k), ...patch } }))
  // The store editor draws the product page from the form (onDraft) and writes in it from the page (control).
  useEffect(() => {
    if (!onDraft || loading) return
    const lines = combos.map((c) => ({ c, r: rows[comboKey(options, c)] ?? { sold: true, price, stock: '0', sku: '' } })).filter((x) => x.r.sold)
      .map(({ c, r }) => ({ options: c, price: r.price, stock: r.stock }))
    onDraft({
      id: productId, name, price, compareAt, images, options, categoryId, offers,
      description: docDirty ? docToPlain(doc) : description, lines,
    })
  }, [onDraft, loading, productId, name, price, compareAt, images, options, categoryId, offers, doc, docDirty, description, rows, combos])
  useEffect(() => {
    if (!control) return
    control.current = {
      setName: (v) => setName(v.slice(0, 120)),
      setPrice: (v) => changePrice(v.replace(/[^\d.,]/g, '').slice(0, 9)),
      pickPhotos: () => fileRef.current?.click(),
      fromPhoto: () => { void generateDescription() },
      focus: (field) => {
        const el = root.current?.querySelector<HTMLElement>(`[data-field="${field}"]`)
        if (!el) return
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        el.animate?.([{ boxShadow: '0 0 0 3px var(--brand)' }, { boxShadow: '0 0 0 0 transparent' }], { duration: 1400 })
        el.querySelector<HTMLElement>('input:not([type=file]),textarea,select,[contenteditable=true]')?.focus({ preventScroll: true })
      },
    }
    return () => { control.current = null }
  })
  /** The store page shows the lines' prices: the lines at the product price follow it (AZN bug, Dec 18). */
  function changePrice(next: string) {
    const keys = linked.current ?? linkedKeys(rows, price)
    linked.current = keys
    setRows((r) => applyBasePrice(r, keys, next))
    setPrice(next)
  }
  const mismatch = shownPriceMismatch(rows, price)
  function alignLines() {
    setRows((r) => { const o = { ...r }; for (const [k, x] of Object.entries(o)) if (x.sold) o[k] = { ...x, price: price.trim() }; return o })
    toast.success(tx('Toutes les lignes sont à {0} DH', [price.trim()]))
  }

  // Chips: the profile's suggestions + what the product already uses + custom options.
  const optionBlocks = useMemo(() => {
    const blocks: OptionDef[] = preset.options.map((o) => ({ name: o.name, values: [...o.values] }))
    for (const o of options) {
      const b = blocks.find((x) => x.name.toLowerCase() === o.name.toLowerCase())
      if (b) { for (const v of o.values) if (!b.values.includes(v)) b.values.push(v) } else blocks.push({ name: o.name, values: [...o.values] })
    }
    return blocks
  }, [preset, options])

  function toggleValue(optName: string, value: string) {
    setOptions((cur) => {
      const i = cur.findIndex((o) => o.name === optName)
      if (i < 0) {
        if (cur.length >= MAX_OPTIONS) { toast.error(tx('{0} options au maximum', [MAX_OPTIONS])); return cur }
        return [...cur, { name: optName, values: [value] }]
      }
      const has = cur[i].values.includes(value)
      if (!has && cur[i].values.length >= MAX_VALUES) { toast.error(tx('{0} valeurs au maximum par option', [MAX_VALUES])); return cur }
      const values = has ? cur[i].values.filter((v) => v !== value) : [...cur[i].values, value]
      // A suggested option with nothing ticked is dropped; an option the merchant typed stays (to tick again).
      const suggested = preset.options.some((o) => o.name === optName)
      return values.length || !suggested ? cur.map((o, j) => (j === i ? { ...o, values } : o)) : cur.filter((_, j) => j !== i)
    })
  }

  function addCustomValue(optName: string) {
    const v = (custom[optName] ?? '').trim().slice(0, 30)
    if (!v) return
    const cur = options.find((o) => o.name === optName)
    if (!cur?.values.includes(v)) toggleValue(optName, v)
    setCustom((c) => ({ ...c, [optName]: '' }))
  }

  function addOption() {
    const n = newOption.trim().slice(0, 30)
    if (!n) return
    if (optionBlocks.some((o) => o.name.toLowerCase() === n.toLowerCase())) { toast.error(tx('Cette option existe déjà')); return }
    if (options.length >= MAX_OPTIONS) { toast.error(tx('{0} options au maximum', [MAX_OPTIONS])); return }
    setOptions((cur) => [...cur, { name: n, values: [] }])
    setNewOption('')
  }

  // Colour option extras (option_defs[].swatches / .images): the merchant's exact colour of a value
  // and the photos showing it. Optional; cleaned on save (pruneOptionExtras) and by the API.
  function setSwatch(optName: string, value: string, hex: string | null) {
    setOptions((cur) => cur.map((o) => {
      if (o.name !== optName) return o
      const swatches = { ...(o.swatches ?? {}) }
      if (hex) swatches[value] = hex.toLowerCase(); else delete swatches[value]
      return { ...o, swatches }
    }))
  }
  function toggleColorImage(optName: string, value: string, url: string) {
    setOptions((cur) => cur.map((o) => {
      if (o.name !== optName) return o
      const list = o.images?.[value] ?? []
      const next = list.includes(url) ? list.filter((u) => u !== url) : [...list, url]
      return { ...o, images: { ...(o.images ?? {}), [value]: next } }
    }))
  }

  function applyBulk() {
    if (!bulkPrice.trim() && !bulkStock.trim()) return
    if (bulkPrice.trim() && !(num(bulkPrice) >= 0)) { toast.error(tx('Prix invalide')); return }
    if (bulkStock.trim() && !(Number.isInteger(num(bulkStock)) && num(bulkStock) >= 0)) { toast.error(tx('Stock invalide')); return }
    setRows((r) => {
      const out = { ...r }
      for (const c of combos) {
        const k = comboKey(options, c)
        const cur = out[k] ?? rowOf(k)
        if (!cur.sold) continue
        out[k] = { ...cur, ...(bulkPrice.trim() && { price: bulkPrice.trim() }), ...(bulkStock.trim() && { stock: bulkStock.trim() }) }
      }
      return out
    })
    toast.success(tx('Appliqué aux lignes cochées'))
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return
    const room = MAX_IMAGES - images.length
    if (room <= 0) { toast.error(tx('{0} images au maximum', [MAX_IMAGES])); return }
    setUploading(true)
    try {
      for (const f of Array.from(files).slice(0, room)) {
        try { const url = await storeApi.uploadImage(f); setImages((i) => [...i, url]) }
        catch (e) { toast.error((e as Error).message) }
      }
    } finally { setUploading(false); if (fileRef.current) fileRef.current.value = '' }
  }

  /** AI draft (gpt-4o-mini) from the first photo + name + niche + options: the merchant edits it, then saves. */
  async function generateDescription() {
    if (!images[0]) { toast.error(tx('Ajoutez d’abord une photo du produit')); return }
    if (docToPlain(doc).trim() && !confirm(tx('Remplacer la description actuelle ?'))) return
    // « À partir d’une photo » (Dec 2026): without a name or a category yet, the AI proposes them too.
    const suggest = name.trim().length < 2 || (!categoryId && categories.length > 0)
    const parentName = (c: Category) => categories.find((x) => x.id === c.parent_id)?.name
    setDescribing(true)
    try {
      const r = await storeApi.describeProduct({
        imageUrl: images[0], name: name.trim(), niche: profile, options, lang: txLocale(),
        ...(suggest && { suggest: true, categories: categories.map((c) => ({ id: c.id, name: parentName(c) ? `${parentName(c)} › ${c.name}` : c.name })) }),
      })
      setDoc(plainToDoc(r.description)); setDocKey((k) => k + 1); setDocDirty(true)
      const named = !!r.name && name.trim().length < 2
      if (named) setName(r.name!)
      if (r.categoryId && !categoryId) setCategoryId(r.categoryId)
      toast.success(named || r.categoryId ? tx('Nom, catégorie et description proposés : relisez-les avant d’enregistrer') : tx('Description prête : relisez-la et modifiez-la avant d’enregistrer'))
    } catch (e) { toast.error((e as Error).message) }
    finally { setDescribing(false) }
  }

  /** Rich → descriptionDoc (+ its plain text); plain → text only, as before; untouched → as loaded. */
  function descriptionFields(): { description: string | null; descriptionDoc?: DescriptionDoc | null } {
    if (!docDirty) return { description: description.trim() || null }
    if (docIsRich(doc)) return { description: docToPlain(doc) || null, descriptionDoc: doc }
    return { description: docToTextarea(doc).trim() || null, descriptionDoc: null }
  }

  async function save() {
    if (name.trim().length < 2) { toast.error(tx('Donnez un nom au produit')); return }
    if (requireCategory && !categories.some((c) => c.id === categoryId)) { toast.error(tx('Choisissez la catégorie du produit')); return }
    if (!(num(price) > 0)) { toast.error(tx('Indiquez le prix')); return }
    if (compareAt.trim() && !(num(compareAt) > num(price))) { toast.error(tx('L’ancien prix doit être plus élevé que le prix')); return }
    const withFee = shipMode === 'custom' || shipMode === 'surcharge'
    if (withFee && !(shipFee.trim() !== '' && num(shipFee) >= 0)) {
      toast.error(tx(shipMode === 'custom' ? 'Indiquez les frais de livraison du produit' : 'Supplément de livraison invalide')); return
    }
    const empty = options.find((o) => !o.values.length)
    if (empty) { toast.error(tx('Option « {0} » : choisissez au moins une valeur', [empty.name])); return }
    if (tooMany) { toast.error(tx('{0} combinaisons au maximum : retirez des valeurs', [MAX_VARIANTS])); return }
    const variants = combos.map((c) => ({ c, r: rowOf(comboKey(options, c)) })).filter((x) => x.r.sold)
    if (!variants.length) { toast.error(tx('Cochez au moins une ligne à vendre')); return }
    for (const { r } of variants) {
      if (!(num(r.price) > 0)) { toast.error(tx('Chaque ligne cochée doit avoir un prix')); return }
      if (!(Number.isInteger(num(r.stock || '0')) && num(r.stock || '0') >= 0)) { toast.error(tx('Stock invalide')); return }
    }
    const offerRows = offers.filter((o) => o.qty.trim() || o.price.trim())
    const qtys = new Set<number>()
    for (const o of offerRows) {
      const q = num(o.qty)
      if (!(Number.isInteger(q) && q >= 2 && q <= 10)) { toast.error(tx('Offre : la quantité va de 2 à 10')); return }
      if (qtys.has(q)) { toast.error(tx('Deux offres pour la même quantité')); return }
      qtys.add(q)
      if (!(num(o.price) > 0)) { toast.error(tx('Offre de {0} : indiquez le prix total', [q])); return }
      if (!(num(o.price) < q * num(price))) { toast.error(tx('Offre de {0} : le prix total doit être plus bas que {0} × le prix ({1} DH)', [q, Math.round(q * num(price) * 100) / 100])); return }
    }
    // An expired countdown kept as loaded is removed (the API refuses a past date); a new past date is an error.
    const cdTime = countdown ? new Date(countdown).getTime() : NaN
    if (countdown && Number.isNaN(cdTime)) { toast.error(tx('Date de fin invalide')); return }
    const cdFuture = countdown !== '' && cdTime > Date.now()
    if (countdown && !cdFuture && countdown !== loadedCountdown) { toast.error(tx('La date de fin du compte à rebours doit être dans le futur')); return }
    const fits = fitments.filter((f) => f.make.trim() || f.model.trim())
    if (fits.some((f) => !f.make.trim() || !f.model.trim())) { toast.error(tx('Chaque véhicule doit avoir une marque et un modèle')); return }

    setSaving(true)
    try {
      const body = {
        name: name.trim(), ...descriptionFields(), images, options: pruneOptionExtras(options, images), price: num(price),
        compareAtPrice: compareAt.trim() ? num(compareAt) : null,
        bundleOffers: offerRows.map((o) => ({ qty: num(o.qty), price: num(o.price) })).sort((a, b) => a.qty - b.qty),
        countdownEndsAt: cdFuture ? new Date(cdTime).toISOString() : null,
        shippingMode: shipMode, shippingFee: withFee ? num(shipFee) : null, categoryId: categoryId || null, status: 'active' as const,
        // Without a size option the buyer never sees the guide: it is detached. Not sent when the guides could not be loaded.
        ...(guides !== null && { sizeGuideId: sizeOption && guideId ? guideId : null }),
      }
      const p = productId ? await storeApi.updateProduct(productId, body) : await storeApi.createProduct(body)
      // stockBase = the stock shown when the page was opened: only the change typed is applied, so pieces
      // taken by an order confirmed meanwhile are not given back (and a cancelled one is not lost).
      const typed = variants.map(({ c, r }) => ({ key: comboKey(options, c), c, r, stock: Math.round(num(r.stock || '0')) }))
      const saved = await storeApi.setVariants(p.id, typed.map(({ key, c, r, stock }) => ({
        options: c, price: num(r.price), stock, sku: r.sku.trim() || null,
        ...(loadedStock.current[key] !== undefined && { stockBase: loadedStock.current[key] }),
      })))
      // Next save starts from what is saved now (the page may stay open).
      const after: Record<string, number> = {}
      for (const v of saved ?? []) after[comboKey(options, v.options)] = Number(v.stock) || 0
      loadedStock.current = after
      setRows((rs) => { const o = { ...rs }; for (const [k, n] of Object.entries(after)) if (o[k]) o[k] = { ...o[k]!, stock: String(n) }; return o })
      const drift = stockDrift(typed.map(({ key, stock }) => ({ key, stock })), (saved ?? []).map((v) => ({ key: comboKey(options, v.options), stock: Number(v.stock) })))
      if (preset.fields.vehicles) {
        await storeApi.setFitments(p.id, fits.map((f) => ({
          make: f.make.trim(), model: f.model.trim(), yearFrom: f.yearFrom ? Number(f.yearFrom) : null, yearTo: f.yearTo ? Number(f.yearTo) : null,
        })))
      }
      toast.success(tx('Produit enregistré'))
      if (drift.length) {
        toast(tx('Stock mis à jour par des commandes pendant la modification'), {
          description: drift.length === 1
            ? tx('Vous avez saisi {0}, le stock est maintenant de {1}.', [drift[0]!.typed, drift[0]!.saved])
            : tx('{0} variantes : votre changement a été ajouté au stock réel.', [drift.length]),
        })
      }
      onSaved({ ...p, store_variants: saved })
    } catch (e) { toast.error((e as Error).message) }
    finally { setSaving(false) }
  }

  if (loading) return <div style={{ ...card, textAlign: 'center', color: 'var(--text-muted)' }}><Loader2 size={18} className="animate-spin" style={{ display: 'inline' }} /></div>

  const tops = categories.filter((c) => !c.parent_id).sort((a, b) => a.position - b.position)

  return (
    <div ref={root} style={{ ...card, display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong style={{ fontSize: 16, color: 'var(--text)' }}>{productId ? tx('Modifier le produit') : tx('Nouveau produit')}</strong>
        <button type="button" onClick={onClose} aria-label={tx('Fermer')} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={18} /></button>
      </div>

      {/* Photos */}
      <div data-field="photos" style={{ borderRadius: 10 }}>
        <span style={label}>{tx('Photos ({0}/{1}) — la première est la photo principale', [images.length, MAX_IMAGES])}</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {images.map((u, i) => (
            <div key={u} style={{ position: 'relative', width: 72, height: 72 }}>
              <img src={u} alt="" style={{ width: 72, height: 72, objectFit: 'contain', background: 'var(--bg)', borderRadius: 10, border: i === 0 ? '2px solid var(--brand)' : '1px solid var(--border)' }} />
              <button type="button" aria-label={tx('Retirer')} onClick={() => setImages((x) => x.filter((y) => y !== u))}
                style={{ position: 'absolute', top: -6, insetInlineEnd: -6, width: 20, height: 20, borderRadius: 999, border: 'none', background: 'var(--destructive)', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer' }}><X size={12} /></button>
              {i > 0 && <button type="button" onClick={() => setImages((x) => [u, ...x.filter((y) => y !== u)])} title={tx('Photo principale')}
                style={{ position: 'absolute', bottom: 2, insetInlineStart: 2, fontSize: 9, padding: '1px 4px', borderRadius: 4, border: 'none', background: 'rgba(0,0,0,.6)', color: '#fff', cursor: 'pointer', display: 'grid', placeItems: 'center' }}><Star size={10} strokeWidth={1.8} fill="currentColor" /></button>}
            </div>
          ))}
          {images.length < MAX_IMAGES && (
            <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading}
              style={{ width: 72, height: 72, borderRadius: 10, border: '1px dashed var(--border)', background: 'var(--bg)', color: 'var(--text-muted)', display: 'grid', placeItems: 'center', cursor: 'pointer' }}>
              {uploading ? <Loader2 size={18} className="animate-spin" /> : <ImagePlus size={20} />}
            </button>
          )}
          <input ref={fileRef} type="file" accept={IMAGE_ACCEPT} multiple hidden onChange={(e) => upload(e.target.files)} />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
        <div data-field="name" style={{ gridColumn: '1 / -1', borderRadius: 10 }}>
          <span style={label}>{tx('Nom du produit')}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} style={input} maxLength={120} />
        </div>
        <div data-field="price" style={{ borderRadius: 10 }}>
          <span style={label}>{tx('Prix (DH)')}</span>
          <input inputMode="decimal" value={price} onChange={(e) => changePrice(e.target.value)}
            onFocus={() => { linked.current = linkedKeys(rows, price) }} onBlur={() => { linked.current = null }} style={input} />
          {options.length > 0 && <span style={{ ...muted, fontSize: 11, display: 'block', marginTop: 4 }}>{tx('Les lignes au même prix suivent ce prix.')}</span>}
        </div>
        <div data-field="compare" style={{ borderRadius: 10 }}>
          <span style={label}>{tx('Ancien prix barré (DH, facultatif)')}</span>
          <input inputMode="decimal" value={compareAt} onChange={(e) => setCompareAt(e.target.value)} style={input} />
        </div>
        {mismatch !== null && (
          <div role="alert" style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 10, border: '1px solid var(--warning)', background: 'color-mix(in srgb, var(--warning) 10%, transparent)' }}>
            <span style={{ flex: 1, minWidth: 200, fontSize: 13, color: 'var(--text)' }}>
              {tx('Le site affiche {0} DH : les lignes du tableau n’ont pas le prix du produit ({1} DH).', [mismatch, price.trim()])}
            </span>
            <button type="button" onClick={alignLines} style={{ ...btn('primary'), padding: '6px 12px' }}>{tx('Mettre toutes les lignes à {0} DH', [price.trim()])}</button>
          </div>
        )}
        <div data-field="offers" style={{ gridColumn: '1 / -1', borderRadius: 10 }}>
          <span style={label}>{tx('Offres de quantité (facultatif)')}</span>
          <p style={{ ...muted, marginTop: 0, marginBottom: 6, fontSize: 12 }}>{tx('Exemple : 2 pièces pour 349 DH. Le client choisit l’offre sur la page produit, le prix total s’applique à la commande.')}</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {offers.map((o, i) => {
              const q = num(o.qty), t = num(o.price), base = num(price)
              const ok = Number.isInteger(q) && q >= 2 && t > 0 && base > 0
              const pct = ok ? Math.round((1 - t / (q * base)) * 100) : 0
              return (
                <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <input inputMode="numeric" value={o.qty} placeholder={tx('Quantité')} aria-label={tx('Quantité')}
                    onChange={(e) => setOffers((x) => x.map((y, j) => (j === i ? { ...y, qty: e.target.value } : y)))} style={{ ...input, width: 90 }} />
                  <input inputMode="decimal" value={o.price} placeholder={tx('Prix total (DH)')} aria-label={tx('Prix total (DH)')}
                    onChange={(e) => setOffers((x) => x.map((y, j) => (j === i ? { ...y, price: e.target.value } : y)))} style={{ ...input, width: 140 }} />
                  {ok && <span style={{ ...muted, fontSize: 12 }}>{tx('soit {0} DH la pièce', [Math.round((t / q) * 100) / 100])}{pct > 0 ? ` · -${pct}%` : ''}</span>}
                  <button type="button" aria-label={tx('Retirer')} onClick={() => setOffers((x) => x.filter((_, j) => j !== i))}
                    style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'grid', placeItems: 'center' }}><Trash2 size={16} /></button>
                </div>
              )
            })}
            {offers.length < MAX_OFFERS && (
              <button type="button" onClick={() => setOffers((x) => [...x, { qty: String(Math.min(10, Math.max(1, ...x.map((y) => num(y.qty) || 1)) + 1)), price: '' }])}
                style={{ ...btn('ghost'), alignSelf: 'flex-start' }}><Plus size={14} /> {tx('Ajouter une offre')}</button>
            )}
          </div>
        </div>
        <div style={{ gridColumn: '1 / -1' }}>
          <span style={label}>{tx('Fin de l’offre — compte à rebours (facultatif)')}</span>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <input type="datetime-local" value={countdown} onChange={(e) => setCountdown(e.target.value)} aria-label={tx('Fin de l’offre — compte à rebours (facultatif)')} style={{ ...input, width: 'auto' }} />
            {countdown && <button type="button" onClick={() => setCountdown('')} style={btn('ghost')}>{tx('Retirer')}</button>}
          </div>
          <p style={{ ...muted, marginTop: 4, fontSize: 12 }}>{tx('Affiché sur la page produit jusqu’à cette date, puis il disparaît. Mettez la vraie date de fin de votre promotion.')}</p>
        </div>
        <div style={{ gridColumn: '1 / -1' }}>
          <span style={label}>{tx('Livraison de ce produit')}</span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select value={shipMode} onChange={(e) => setShipMode(e.target.value as ShippingMode)} aria-label={tx('Livraison de ce produit')} style={{ ...input, flex: '1 1 240px', width: 'auto' }}>
              <option value="store">{tx('Frais de la boutique')}</option>
              <option value="custom">{tx('Frais propres à ce produit')}</option>
              <option value="surcharge">{tx('Frais de la boutique + supplément')}</option>
              <option value="free">{tx('Livraison gratuite')}</option>
              <option value="included">{tx('Livraison incluse dans le prix')}</option>
            </select>
            {(shipMode === 'custom' || shipMode === 'surcharge') && (
              <input inputMode="decimal" value={shipFee} onChange={(e) => setShipFee(e.target.value)} placeholder="DH"
                aria-label={tx(shipMode === 'custom' ? 'Frais de livraison du produit (DH)' : 'Supplément de livraison (DH)')} style={{ ...input, flex: '0 1 130px', width: 'auto' }} />
            )}
          </div>
          <p style={{ ...muted, marginTop: 4, fontSize: 12 }}>{tx(SHIP_HELP[shipMode])}</p>
          <p style={{ ...muted, marginTop: 2, fontSize: 12 }}>{tx('Une commande paie une seule livraison : la plus élevée de ses produits. Les règles de livraison gratuite de la boutique s’appliquent aussi.')}</p>
        </div>
        {(requireCategory || tops.length > 0) && (
          <div data-field="category" style={{ borderRadius: 10 }}>
            <span style={label}>{tx('Catégorie')}{requireCategory && ' *'}</span>
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} style={input} required={requireCategory}>
              {requireCategory ? <option value="" disabled>{tx('Choisissez une catégorie')}</option> : <option value="">{tx('Sans catégorie')}</option>}
              {tops.map((t) => [
                <option key={t.id} value={t.id}>{t.name}</option>,
                ...categories.filter((c) => c.parent_id === t.id).sort((a, b) => a.position - b.position)
                  .map((c) => <option key={c.id} value={c.id}>{`— ${c.name}`}</option>),
              ])}
            </select>
          </div>
        )}
        <div data-field="description" style={{ gridColumn: '1 / -1', borderRadius: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
            <span style={{ ...label, marginBottom: 0 }}>{tx('Description')}</span>
            <button type="button" onClick={generateDescription} disabled={describing || uploading}
              title={!images[0] ? tx('Ajoutez d’abord une photo du produit') : undefined}
              style={{ ...btn('ghost', describing || uploading), padding: '6px 12px' }}>
              {describing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} {tx(name.trim().length < 2 ? 'Remplir depuis la photo' : 'Générer la description')}
            </button>
          </div>
          <p style={{ ...muted, fontSize: 11.5, marginBottom: 6 }}>{tx('Écrite depuis la 1re photo, le nom et les options. Rien n’est inventé (matière, origine, garantie) : relisez et complétez avant d’enregistrer.')}</p>
          <RichDescriptionEditor doc={doc} resetKey={docKey} disabled={describing} onChange={(d) => { setDoc(d); setDocDirty(true) }} />
        </div>
      </div>

      {/* Options as chips */}
      <div data-field="options" style={{ borderRadius: 10 }}>
        <span style={label}>{tx('Options (taille, couleur…) — cochez les valeurs que vous vendez')}</span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {optionBlocks.map((b) => {
            const sel = options.find((o) => o.name === b.name)
            return (
              <div key={b.name} style={{ padding: 12, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 600, color: 'var(--text)', marginBottom: 8 }}>
                  {b.name}
                  {sel && (
                    <button type="button" onClick={() => setOptions((cur) => cur.filter((o) => o.name !== b.name))}
                      style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 12, cursor: 'pointer' }}>{tx('Retirer l’option')}</button>
                  )}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {b.values.map((v) => {
                    const on = !!sel?.values.includes(v)
                    if (!isColorOption(b.name)) {
                      return <button key={v} type="button" aria-pressed={on} onClick={() => toggleValue(b.name, v)} style={chip(on)}>{v}</button>
                    }
                    const colors = swatchColors(sel, v)
                    // A ticked colour: its dot opens the colour picker (the merchant's choice wins over the name).
                    return on && sel ? (
                      <span key={v} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <label title={colors ? tx('Changer la couleur') : tx('Choisissez la couleur')}
                          style={{ position: 'relative', display: 'inline-grid', placeItems: 'center', width: 28, height: 28, cursor: 'pointer', borderRadius: 999 }}>
                          <Swatch colors={colors} size={20} unknownMark bg="#ffffff" />
                          <input type="color" aria-label={tx('Couleur de « {0} »', [v])} value={colors?.[0] ?? '#9ca3af'}
                            onChange={(e) => setSwatch(b.name, v, e.target.value)}
                            style={{ position: 'absolute', inset: 0, opacity: 0, width: '100%', height: '100%', cursor: 'pointer', border: 'none', padding: 0 }} />
                        </label>
                        <button type="button" aria-pressed onClick={() => toggleValue(b.name, v)} style={chip(true)}>{v}</button>
                      </span>
                    ) : (
                      <button key={v} type="button" aria-pressed={on} onClick={() => toggleValue(b.name, v)} style={chip(on)}>
                        <Swatch colors={colors} size={12} bg="#ffffff" />{v}
                      </button>
                    )
                  })}
                  <span style={{ display: 'inline-flex', gap: 4 }}>
                    <input value={custom[b.name] ?? ''} onChange={(e) => setCustom((c) => ({ ...c, [b.name]: e.target.value }))}
                      onKeyDown={(e) => { if (e.key === 'Enter') addCustomValue(b.name) }}
                      placeholder={tx('Autre valeur')} style={{ ...input, width: 120, padding: '5px 9px', fontSize: 12.5 }} />
                    <button type="button" onClick={() => addCustomValue(b.name)} style={{ ...chip(false), padding: '5px 8px' }} aria-label={tx('Ajouter')}><Plus size={13} /></button>
                  </span>
                </div>
                {sel && isColorOption(b.name) && <ColorExtras def={sel} images={images} onSwatch={setSwatch} onImage={toggleColorImage} />}
              </div>
            )
          })}
          {options.length < MAX_OPTIONS && (
            <div style={{ display: 'flex', gap: 8 }}>
              <input value={newOption} onChange={(e) => setNewOption(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addOption() }}
                placeholder={tx('Nouvelle option (ex : Matière)')} style={input} />
              <button type="button" onClick={addOption} style={btn('ghost')}><Plus size={14} /> {tx('Option')}</button>
            </div>
          )}
        </div>
      </div>

      {/* Size guide (only with a size option: the storefront shows it next to that option) */}
      {sizeOption && guides !== null && (
        <div data-field="guide" style={{ padding: 12, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)' }}>
          <span style={label}>{tx('Guide des tailles')}</span>
          <SizeGuideField product={{ id: productId, ...article! }} value={guideId} onChange={setChosenGuide} guides={guides} onGuides={setGuides}
            products={products} categories={categories} onProduct={onProduct} />
        </div>
      )}

      {/* Combinations */}
      <div data-field="stock" style={{ borderRadius: 10 }}>
        <span style={label}>{options.length ? tx('{0} combinaisons — cochez celles que vous vendez', [combos.length]) : tx('Prix et stock')}</span>
        {tooMany ? (
          <p style={{ ...muted, color: 'var(--destructive)' }}>{tx('{0} combinaisons au maximum : retirez des valeurs', [MAX_VARIANTS])}</p>
        ) : (<>
          {combos.length > 1 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 8, padding: 10, borderRadius: 10, background: 'var(--bg)', border: '1px solid var(--border)' }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('Remplir toutes les lignes cochées :')}</span>
              <input inputMode="decimal" placeholder={tx('Prix')} value={bulkPrice} onChange={(e) => setBulkPrice(e.target.value)} style={{ ...input, width: 90, padding: '6px 9px' }} />
              <input inputMode="numeric" placeholder={tx('Stock')} value={bulkStock} onChange={(e) => setBulkStock(e.target.value)} style={{ ...input, width: 90, padding: '6px 9px' }} />
              <button type="button" onClick={applyBulk} style={{ ...btn('ghost'), padding: '6px 12px' }}>{tx('Appliquer')}</button>
              <button type="button" onClick={() => setRows((r) => { const o = { ...r }; for (const c of combos) { const k = comboKey(options, c); o[k] = { ...(o[k] ?? rowOf(k)), sold: true } } return o })}
                style={{ ...btn('ghost'), padding: '6px 12px' }}>{tx('Tout cocher')}</button>
              <button type="button" onClick={() => setRows((r) => { const o = { ...r }; for (const c of combos) { const k = comboKey(options, c); o[k] = { ...(o[k] ?? rowOf(k)), sold: false } } return o })}
                style={{ ...btn('ghost'), padding: '6px 12px' }}>{tx('Tout décocher')}</button>
            </div>
          )}
          <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 10 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, color: 'var(--text)' }}>
              <thead>
                <tr style={{ background: 'var(--bg)', textAlign: 'start' }}>
                  <th style={th}>{tx('Vendu')}</th>
                  {options.map((o) => <th key={o.name} style={th}>{o.name}</th>)}
                  <th style={th}>{tx('Prix (DH)')}</th>
                  <th style={th}>{tx('Stock')}</th>
                  <th style={th}>{tx('Référence')}</th>
                </tr>
              </thead>
              <tbody>
                {combos.map((c) => {
                  const k = comboKey(options, c)
                  const r = rowOf(k)
                  return (
                    <tr key={k} style={{ borderTop: '1px solid var(--border)', opacity: r.sold ? 1 : 0.5 }}>
                      <td style={td}><input type="checkbox" checked={r.sold} onChange={(e) => setRow(k, { sold: e.target.checked })} aria-label={tx('Vendu')} /></td>
                      {options.map((o) => <td key={o.name} style={td}>{c[o.name]}</td>)}
                      <td style={td}><input inputMode="decimal" value={r.price} onChange={(e) => setRow(k, { price: e.target.value })} style={cell} /></td>
                      <td style={td}><input inputMode="numeric" value={r.stock} onChange={(e) => setRow(k, { stock: e.target.value })} style={cell} /></td>
                      <td style={td}><input value={r.sku} onChange={(e) => setRow(k, { sku: e.target.value })} style={{ ...cell, width: 100 }} maxLength={60} /></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>)}
      </div>

      {/* Compatible vehicles (car parts) */}
      {preset.fields.vehicles && (
        <div>
          <span style={label}>{tx('Véhicules compatibles ({0})', [fitments.length])}</span>
          <p style={{ ...muted, fontSize: 12, marginBottom: 8 }}>{tx('Le client retrouve la pièce en cherchant sa voiture. Laissez les années vides si toutes conviennent.')}</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {fitments.map((f, i) => (
              <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr) 64px 64px 28px', gap: 6, alignItems: 'center' }}>
                <input placeholder={tx('Marque (ex : Dacia)')} value={f.make} onChange={(e) => setFitments((x) => x.map((y, j) => (j === i ? { ...y, make: e.target.value } : y)))} style={cell} maxLength={40} />
                <input placeholder={tx('Modèle (ex : Logan)')} value={f.model} onChange={(e) => setFitments((x) => x.map((y, j) => (j === i ? { ...y, model: e.target.value } : y)))} style={cell} maxLength={60} />
                <input inputMode="numeric" placeholder={tx('De')} value={f.yearFrom} onChange={(e) => setFitments((x) => x.map((y, j) => (j === i ? { ...y, yearFrom: e.target.value.replace(/\D/g, '').slice(0, 4) } : y)))} style={cell} />
                <input inputMode="numeric" placeholder={tx('À')} value={f.yearTo} onChange={(e) => setFitments((x) => x.map((y, j) => (j === i ? { ...y, yearTo: e.target.value.replace(/\D/g, '').slice(0, 4) } : y)))} style={cell} />
                <button type="button" aria-label={tx('Retirer')} onClick={() => setFitments((x) => x.filter((_, j) => j !== i))} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><Trash2 size={14} /></button>
              </div>
            ))}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" disabled={fitments.length >= MAX_FITMENTS} onClick={() => setFitments((x) => [...x, { make: x[x.length - 1]?.make ?? '', model: '', yearFrom: '', yearTo: '' }])} style={btn('ghost')}>
                <Plus size={14} /> {tx('Ajouter un véhicule')}
              </button>
            </div>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" onClick={onClose} style={btn('ghost')}>{tx('Annuler')}</button>
        <button type="button" onClick={save} disabled={saving} style={btn('primary', saving)}>
          {saving && <Loader2 size={14} className="animate-spin" />} {tx('Enregistrer le produit')}
        </button>
      </div>
    </div>
  )
}

const th: React.CSSProperties = { padding: '8px 10px', fontWeight: 600, fontSize: 12, color: 'var(--text-muted)', textAlign: 'start', whiteSpace: 'nowrap' }
const td: React.CSSProperties = { padding: '6px 10px', whiteSpace: 'nowrap' }
const cell: React.CSSProperties = { ...input, padding: '6px 8px', fontSize: 13, width: 80 }

/**
 * Under a colour option: which ticked colours have no known colour (« ? » dots), and the photos of
 * each colour (optional: the buyer then sees that colour's photos first, the shared ones after).
 */
function ColorExtras({ def, images, onSwatch, onImage }: {
  def: OptionDef; images: string[]
  onSwatch: (opt: string, value: string, hex: string | null) => void; onImage: (opt: string, value: string, url: string) => void
}) {
  const unknown = def.values.filter((v) => !swatchColors(def, v))
  return (
    <div style={{ marginTop: 10, display: 'grid', gap: 8 }}>
      {unknown.length > 0 && (
        <p style={{ ...muted, fontSize: 12, margin: 0 }}>
          {tx('Choisissez la couleur')} : {unknown.join(', ')}. {tx('Touchez le point « ? » à côté de la valeur.')}
        </p>
      )}
      {images.length > 0 && (
        <details>
          <summary style={{ cursor: 'pointer', fontSize: 12.5, fontWeight: 600, color: 'var(--text)' }}>{tx('Photos par couleur (facultatif)')}</summary>
          <p style={{ ...muted, fontSize: 12, margin: '6px 0 8px' }}>{tx('Quand le client choisit une couleur, il voit ses photos d’abord. Les photos sans couleur (détails, guide des tailles) restent visibles pour toutes.')}</p>
          <div style={{ display: 'grid', gap: 10 }}>
            {def.values.map((v) => {
              const linked = def.images?.[v] ?? []
              const own = merchantSwatch(def, v)
              return (
                <div key={v} style={{ display: 'grid', gap: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--text)' }}>
                    <Swatch colors={swatchColors(def, v)} size={14} unknownMark bg="#ffffff" />
                    <strong style={{ fontWeight: 600 }}>{v}</strong>
                    <span style={{ ...muted, fontSize: 12 }}>{tx('{0} photo(s)', [linked.filter((u) => images.includes(u)).length])}</span>
                    {own && colorsOf(v) && (
                      <button type="button" onClick={() => onSwatch(def.name, v, null)}
                        style={{ marginInlineStart: 'auto', background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 12, cursor: 'pointer', textDecoration: 'underline' }}>
                        {tx('Couleur automatique')}
                      </button>
                    )}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {images.map((u, i) => {
                      const on = linked.includes(u)
                      return (
                        <button key={u} type="button" aria-pressed={on} aria-label={tx('Photo {0} pour « {1} »', [i + 1, v])} onClick={() => onImage(def.name, v, u)}
                          style={{ position: 'relative', width: 48, height: 48, padding: 0, borderRadius: 8, overflow: 'hidden', cursor: 'pointer', background: 'var(--bg)',
                            border: on ? '2px solid var(--brand)' : '1px solid var(--border)', opacity: on ? 1 : 0.6 }}>
                          <img src={u} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />
                          {on && <span aria-hidden style={{ position: 'absolute', top: 2, insetInlineEnd: 2, width: 14, height: 14, borderRadius: 999, background: 'var(--brand)', color: '#fff', display: 'grid', placeItems: 'center' }}><Check size={10} strokeWidth={3} /></span>}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        </details>
      )}
    </div>
  )
}
