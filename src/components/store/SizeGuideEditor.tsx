'use client'
// Size guide editor (modal). Two uses, like delivery fees:
// - scope « store »: the guide of a kind of article for the whole store. The merchant says what the article is, who wears
//   it and how it runs: the table fills itself (lib/size-guide.ts) with usual values to check, and every product of that
//   kind gets the guide in the same save.
// - scope « product »: a guide for one product only, starting from the store's one when there is one.
// A guide is saved in French and shown in the language of the screen (columnLabel, sizeText, guideName): the merchant reads
// and types in his language, the buyer reads it in his own.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { toast } from 'sonner'
import { Check, ChevronDown, ImagePlus, Loader2, Plus, Sparkles, Trash2, TriangleAlert, X } from 'lucide-react'
import { SIZE_GUIDE_MAX, storeApi, type Category, type Product, type SizeGuide, type SizeGuideColumn, type SizeGuideRow } from '@/lib/store-api'
import {
  adviseSize, buildGuide, columnLabel, finderFields, forAll, guessArticle, kindOf, kindUnit, namedLike, optionName, sameSize, savedLabel, sizeList, sizeText, sizedProducts, sortSizes, storeSizes, suitedTo,
  unitText, withoutGuide, KIND_LABEL, MEASURES,
  type BodyInput, type GuideFit, type GuideKindOfArticle, type GuideScope, type GuideType, type GuideWho,
} from '@/lib/size-guide'
import { isSizeOption } from '@/lib/storefront'
import { tx, txLocale } from '@/lib/i18n'
import GuideIcon from './GuideIcon'
import { btn, chip, choice, input, label, muted } from './ui'
import { IMAGE_ACCEPT } from '@/lib/image-file'

/** Next free column key (c1, c2…): a renamed column keeps its key, so its values follow it. */
const nextKey = (cols: SizeGuideColumn[]) => `c${cols.reduce((m, c) => Math.max(m, Number(c.key.replace(/\D/g, '')) || 0), 0) + 1}`

export const TYPES: Array<{ id: GuideKindOfArticle; label: string; hint: string; name: string }> = [
  { id: 'haut', label: 'Haut', hint: 'T-shirt, pull, veste', name: 'Hauts' },
  { id: 'bas', label: 'Pantalon', hint: 'Jean, jogging, short', name: 'Pantalons' },
  { id: 'robe', label: 'Robe', hint: 'Robe, abaya, djellaba', name: 'Robes' },
  { id: 'ensemble', label: 'Ensemble', hint: 'Survêtement, pyjama', name: 'Ensembles' },
  { id: 'chaussures', label: 'Chaussures', hint: 'Baskets, sandales', name: 'Chaussures' },
  { id: 'enfant', label: 'Enfant', hint: 'Tailles par âge', name: 'Enfants' },
  { id: 'autre', label: 'Autre', hint: 'Ceinture, bague, chapeau', name: '' },
]
const WHO: Array<{ id: GuideWho; label: string }> = [{ id: 'homme', label: 'Homme' }, { id: 'femme', label: 'Femme' }, { id: 'mixte', label: 'Mixte' }]
const FIT: Array<{ id: GuideFit; label: string; hint: string }> = [
  { id: 'small', label: 'Taille petit', hint: 'Le client prend une taille de plus' },
  { id: 'normal', label: 'Normal', hint: 'Le client prend sa taille habituelle' },
  { id: 'large', label: 'Taille grand', hint: 'Le client peut prendre une taille de moins' },
]
/** The buyer of the « Exemple » line, per kind of guide. */
const SAMPLES: Record<string, { body: BodyInput; text: string }> = {
  foot: { body: { foot: '26' }, text: 'un pied de 26 cm' },
  child: { body: { height: '110' }, text: 'un enfant de 110 cm' },
  femme: { body: { height: '165', weight: '62' }, text: '1,65 m et 62 kg' },
  adult: { body: { height: '175', weight: '72' }, text: '1,75 m et 72 kg' },
}

/** « Hauts femme »: how a store guide is named when it is saved. */
export const scopeName = ({ type, who }: GuideScope) => `${TYPES.find((t) => t.id === type)!.name}${forAll(type) || type === 'autre' || who === 'mixte' ? '' : ` ${who}`}`
/** Usual names of guides, other than the kinds above. */
export const NAMES = ['T-shirts', 'Chemises', 'Pulls', 'Vestes', 'Manteaux', 'Jeans', 'Shorts', 'Jupes', 'Abayas', 'Djellabas', 'Pyjamas', 'Baskets', 'Sandales', 'Espadrilles', 'Ceintures', 'Bagues', 'Chapeaux', 'Casquettes', 'Gants', 'Chaussettes']
/** Name of a guide in the language of the screen: « Hauts homme 2 » is known word by word, any other name is the merchant's. */
export function guideName(name: string): string {
  const m = /^(.+?)(?: (homme|femme))?( \d+)?$/i.exec(name.trim())
  const word = m && [...TYPES.map((t) => t.name), ...NAMES].find((x) => x && x.toLowerCase() === m[1].toLowerCase())
  if (!m || !word || txLocale() === 'fr') return name
  return `${!m[2] ? tx(word) : m[2].toLowerCase() === 'homme' ? tx('{0} pour homme', [tx(word)]) : tx('{0} pour femme', [tx(word)])}${m[3] ?? ''}`
}
/** The other way: a known name typed in the merchant's language is saved in French, like the names of his products. */
const savedName = (name: string) =>
  [...TYPES.map((t) => t.name), ...NAMES].flatMap((x) => (x ? [x, `${x} homme`, `${x} femme`] : [])).find((x) => guideName(x).toLowerCase() === name.trim().toLowerCase()) ?? name.trim()

const sameTable = (a: SizeGuideRow[], b: SizeGuideRow[]) => JSON.stringify(a.map((r) => [r.size, Object.entries(r.values).sort()])) === JSON.stringify(b.map((r) => [r.size, Object.entries(r.values).sort()]))

export default function SizeGuideEditor({ guide, scope, start, base, product, products, categories, onSaved, onDeleted, onClose }: {
  /** null = new guide */
  guide: SizeGuide | null
  scope: 'store' | 'product'
  /** Store guide to create: the kind it is for (null = the merchant picks it). */
  start?: { type: GuideType; who: GuideWho } | null
  /** Guide of one product: the store's one it starts from. */
  base?: SizeGuide | null
  /** The product it was opened from; id null = not saved yet (its own form attaches the guide). */
  product?: { id: string | null; name: string; category?: string | null; sizeLabel: string; sizes: string[] } | null
  products: Product[]; categories: Category[]
  /** attached / detached: the products whose guide changed. */
  onSaved: (g: SizeGuide, attached: string[], detached: string[]) => void; onDeleted: (id: string) => void; onClose: () => void
}) {
  const forStore = scope === 'store', lang = txLocale()
  const ownSizes = product?.sizes ?? []
  const all = useMemo(() => sizedProducts(products, isSizeOption, categories), [products, categories])
  // A new guide opens already filled when we know what it is for.
  const [first] = useState(() => {
    const guess = guide?.applies_to ? null : start ?? (product ? guessArticle(product) : guide ? guessArticle({ name: guide.name, sizeLabel: '', sizes: [] }) : null)
    const type: GuideKindOfArticle | null = guide?.applies_to?.type ?? guess?.type ?? null, who = guide?.applies_to?.who ?? guess?.who ?? 'mixte'
    const using = guide ? all.filter((x) => x.product.size_guide_id === guide.id).map((x) => x.product.id) : []
    const also = !forStore ? [] : guide ? using : type ? suitedTo(all, { type, who }, ownSizes).map((x) => x.product.id) : product?.id ? [product.id] : []
    const used = [...ownSizes, ...all.filter((x) => also.includes(x.product.id)).flatMap((x) => x.sizes)]
    const table = guide ?? base ?? (type && type !== 'autre' ? buildGuide({ type, who, fit: 'normal', sizes: forStore ? storeSizes({ type, who }, used) : ownSizes }) : null)
    const rows = table?.rows ?? sortSizes(used).map((size) => ({ size, values: {} }))
    // The fit is not saved: found again from the table when nobody corrected it by hand.
    const fit = type && type !== 'autre' ? FIT.find((f) => sameTable(rows, buildGuide({ type, who, fit: f.id, sizes: rows.map((x) => x.size) }).rows))?.id ?? null : 'normal' as const
    // The merchant's own columns are typed in: shown in his language, saved in French (savedLabel).
    const columns = (table?.columns ?? []).map((c) => ({ ...c, kind: kindOf(c), label: Object.values(KIND_LABEL).includes(c.label) ? c.label : columnLabel(c, lang) }))
    return { type, who, using, also, fit, columns, rows }
  })
  const [type, setType] = useState<GuideKindOfArticle | null>(first.type)
  const [who, setWho] = useState<GuideWho>(first.who)
  const [fit, setFit] = useState<GuideFit | null>(first.fit)
  /** Products that use the store guide once saved. */
  const [also, setAlso] = useState<string[]>(first.also)
  const [picked, setPicked] = useState(!!guide)   // the merchant chose the products himself
  const [allShown, setAllShown] = useState(false)
  const [ownName, setOwnName] = useState<string | null>(guide ? guideName(guide.name) : null)
  const [taken, setTaken] = useState<string[]>([])
  const [columns, setColumns] = useState<SizeGuideColumn[]>(first.columns)
  const [rows, setRows] = useState<SizeGuideRow[]>(first.rows)
  /** The table holds the merchant's own values: it is never refilled without asking. */
  const [edited, setEdited] = useState((!!guide || !!base) && !(first.type && first.type !== 'autre' && first.fit))
  const [howTo, setHowTo] = useState(guide?.how_to_measure ?? '')
  const [imageUrl, setImageUrl] = useState<string | null>(guide?.image_url ?? null)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [dirty, setDirty] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const closeRef = useRef<() => void>(() => {})

  useEffect(() => { storeApi.sizeGuides().then((gs) => setTaken(gs.filter((g) => g.id !== guide?.id).map((g) => g.name.trim().toLowerCase()))).catch(() => {}) }, [guide])

  const touch = () => setDirty(true)
  const close = () => { if (!dirty || confirm(tx('Fermer sans enregistrer ?'))) onClose() }
  useEffect(() => { closeRef.current = close })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current() }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [])

  // The name is only for the merchant's list: written for him, never twice the same. A category of his own needs his word.
  const autoName = useMemo(() => {
    const own = (forStore ? type ? scopeName({ type, who }) : '' : product?.name ?? '').trim().slice(0, 36)
    let n = own
    for (let i = 2; n && taken.includes(n.toLowerCase()); i++) n = `${own} ${i}`
    return n
  }, [forStore, type, who, product?.name, taken])
  const name = ownName ?? (forStore ? guideName(autoName) : autoName)

  // ─── Products of a store guide ─────────────────────────────────────────────
  const free = useMemo(() => (forStore ? all.filter((x) => first.using.includes(x.product.id) || withoutGuide([x]).length > 0 || x.product.id === product?.id) : []), [forStore, all, first.using, product?.id])
  // Those that use it or look like it first; the others are one tap away.
  const listed = useMemo(() => {
    const near = (x: (typeof free)[number]) => also.includes(x.product.id) || first.using.includes(x.product.id) || (!!type && x.guess?.type === type)
    const close = free.filter(near)
    return allShown || !close.length ? [...close, ...free.filter((x) => !near(x))] : close
  }, [free, also, first.using, type, allShown])

  // ─── Table ─────────────────────────────────────────────────────────────────
  const sizesOf = (ids: string[], t: GuideKindOfArticle | null, w: GuideWho) => {
    const used = [...ownSizes, ...free.filter((x) => ids.includes(x.product.id)).flatMap((x) => x.sizes)]
    return sortSizes([...(guide ? rows.map((x) => x.size) : []), ...(forStore && t && t !== 'autre' ? storeSizes({ type: t, who: w }, used) : used)])
  }
  function fill(next: { type?: GuideKindOfArticle; who?: GuideWho; fit?: GuideFit }) {
    const t = next.type ?? type, f = next.fit ?? fit ?? 'normal'
    if (!t || (next.type === type && next.type && !edited)) return
    const w = forAll(t) || t === 'autre' ? 'mixte' : next.who ?? who
    const typed = edited && rows.some((r) => Object.values(r.values).some((v) => v.trim()))
    if (typed && !confirm(tx('Remplacer les mesures actuelles ? Les valeurs déjà saisies seront effacées.'))) return
    // Another kind of article: other products look like it, unless the merchant already chose them.
    const ids = !forStore || picked || (t === type && w === who) ? also : t === 'autre' ? free.filter((x) => namedLike(savedName(ownName ?? ''), x)).map((x) => x.product.id) : suitedTo(all, { type: t, who: w }, ownSizes).map((x) => x.product.id)
    setType(t); setWho(w); setFit(f); setAlso(ids); setEdited(false); touch()
    if (t === 'autre') { setColumns([{ key: 'c1', label: '' }]); setRows(sizesOf(ids, t, w).map((size) => ({ size, values: {} }))); return }
    const table = buildGuide({ type: t, who: w, fit: f, sizes: sizesOf(ids, t, w) })
    setColumns(table.columns); setRows(table.rows)
  }
  function choose(ids: string[]) {
    setAlso(ids); touch()
    if (type && type !== 'autre' && !edited) return setRows(buildGuide({ type, who, fit: fit ?? 'normal', sizes: sizesOf(ids, type, who) }).rows)
    // Typed by hand: only the sizes that are missing are added.
    const used = [...ownSizes, ...free.filter((x) => ids.includes(x.product.id)).flatMap((x) => x.sizes)]
    const missing = sortSizes(used).filter((x) => !rows.some((r) => sameSize(r.size, x)))
    if (missing.length) setRows((rs) => [...rs, ...missing.map((size) => ({ size, values: {} }))])
  }
  function toggle(id: string) { setPicked(true); choose(also.includes(id) ? also.filter((x) => x !== id) : [...also, id]) }
  /** A size typed in another language is saved as the products write it, else in French. */
  const savedSize = (size: string) => {
    const fr = sizeText(size.trim(), 'fr')
    return fr === size.trim() ? fr : [...ownSizes, ...free.flatMap((x) => x.sizes)].find((x) => sameSize(x, size))?.trim() ?? fr
  }
  /** « 10 سنوات », « Taille unique »: sizes in words need more room than letters and numbers. */
  const wide = rows.some((r) => sizeText(r.size, lang).length > 5)
  const missingSizes = ownSizes.filter((s) => !rows.some((r) => sameSize(r.size, s)))

  function addColumn() {
    if (columns.length >= SIZE_GUIDE_MAX.columns) { toast.error(tx('{0} mesures au maximum', [SIZE_GUIDE_MAX.columns])); return }
    setColumns((c) => [...c, { key: nextKey(c), label: '' }]); setEdited(true); touch()
  }
  function removeColumn(key: string) {
    setColumns((c) => c.filter((x) => x.key !== key))
    setRows((rs) => rs.map((r) => ({ ...r, values: Object.fromEntries(Object.entries(r.values).filter(([k]) => k !== key)) })))
    setEdited(true); touch()
  }
  function addRows(sizes: string[]) {
    const room = SIZE_GUIDE_MAX.rows - rows.length
    if (room <= 0) { toast.error(tx('{0} tailles au maximum', [SIZE_GUIDE_MAX.rows])); return }
    setRows((rs) => [...rs, ...sizes.slice(0, room).map((size) => ({ size, values: {} }))]); setEdited(true); touch()
  }
  const setCell = (i: number, key: string, v: string) => { setRows((rs) => rs.map((r, j) => (j === i ? { ...r, values: { ...r.values, [key]: v } } : r))); setEdited(true); touch() }

  // What a buyer will read, with the table as it is now.
  const example = useMemo(() => {
    const table = { columns, rows }, fields = finderFields(table)
    if (!fields.length) return null
    const s = SAMPLES[fields[0] === 'foot' ? 'foot' : kindOf(columns[0]) === 'height' ? 'child' : who === 'femme' ? 'femme' : 'adult']
    const a = adviseSize(table, s.body)
    return a.state === 'ok' ? { who: s.text, size: a.size } : null
  }, [columns, rows, who])

  async function upload(files: FileList | null) {
    const f = files?.[0]
    if (!f) return
    setUploading(true)
    try { setImageUrl(await storeApi.uploadImage(f)); touch() }
    catch (e) { toast.error((e as Error).message) }
    finally { setUploading(false); if (fileRef.current) fileRef.current.value = '' }
  }

  async function save() {
    if (!columns.length) { toast.error(tx('Choisissez le type d’article : le tableau se remplit tout seul')); return }
    if (name.trim().length < 2) { toast.error(type === 'autre' ? tx('Donnez un nom à cette catégorie (ex : Ceintures)') : tx('Donnez un nom au guide (ex : T-shirts homme)')); return }
    if (columns.some((c) => !c.label.trim())) { toast.error(tx('Donnez un nom à chaque mesure')); return }
    if (rows.length > SIZE_GUIDE_MAX.rows) { toast.error(tx('{0} tailles au maximum', [SIZE_GUIDE_MAX.rows])); return }
    if (!rows.length) { toast.error(tx('Ajoutez au moins une taille')); return }
    if (rows.some((r) => !r.size.trim())) { toast.error(tx('Chaque ligne doit avoir une taille')); return }
    const dup = rows.find((r, i) => rows.findIndex((x) => sameSize(x.size, r.size)) !== i)
    if (!rows.some((r) => columns.some((c) => (r.values[c.key] ?? '').trim()))) { toast.error(tx('Remplissez au moins une mesure')); return }
    if (dup) { toast.error(tx('Taille « {0} » en double', [sizeText(dup.size.trim(), lang)])); return }
    const body = {
      // A guide of the store says which articles it is for: the next products of that kind take it by themselves.
      appliesTo: forStore ? { type: type ?? 'autre' as const, who } : null,
      name: ownName === null ? autoName : guide && name === guideName(guide.name) ? guide.name : savedName(name),
      columns: columns.map((c) => ({ key: c.key, label: savedLabel(c.label), ...(c.kind && { kind: c.kind }) })),
      rows: rows.map((r) => ({ size: savedSize(r.size), values: Object.fromEntries(columns.map((c) => [c.key, (r.values[c.key] ?? '').trim()]).filter(([, v]) => v)) })),
      howToMeasure: howTo.trim() || null, imageUrl,
    }
    setSaving(true)
    try {
      const g = guide ? await storeApi.updateSizeGuide(guide.id, body) : await storeApi.createSizeGuide(body)
      // One by one: a product that refuses it does not stop the others.
      const attached: string[] = [], detached: string[] = []
      let failed = 0
      const wanted = new Set(forStore ? also : [])
      // The product it was opened from, unless he unticked it in the list.
      if (product?.id && !free.some((x) => x.product.id === product.id)) wanted.add(product.id)
      const has = (id: string) => products.some((p) => p.id === id && p.size_guide_id === g.id)
      for (const id of wanted) {
        if (has(id)) continue
        try { await storeApi.updateProduct(id, { sizeGuideId: g.id }); attached.push(id) } catch { failed++ }
      }
      for (const id of forStore ? first.using : []) {
        if (wanted.has(id)) continue
        try { await storeApi.updateProduct(id, { sizeGuideId: null }); detached.push(id) } catch { failed++ }
      }
      if (failed) toast.error(tx('Le guide est enregistré, mais {0} produit(s) n’ont pas été mis à jour : réessayez depuis leur fiche.', [failed]))
      else toast.success(wanted.size > 1 ? tx('Guide des tailles enregistré pour {0} produits', [wanted.size]) : tx('Guide des tailles enregistré'))
      onSaved(g, attached, detached)
    } catch (e) { toast.error((e as Error).message) }
    finally { setSaving(false) }
  }

  async function remove() {
    if (!guide || !confirm(tx('Supprimer ce guide ? Il sera retiré de tous les produits qui l’utilisent.'))) return
    setSaving(true)
    try { await storeApi.deleteSizeGuide(guide.id); toast.success(tx('Guide supprimé')); onDeleted(guide.id) }
    catch (e) { toast.error((e as Error).message); setSaving(false) }
  }

  // On the page itself, above the top bar of the dashboard.
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={tx('Guide des tailles')}
      style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '24px 12px', overflowY: 'auto' }}>
      <div onClick={close} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)' }} />
      <div style={{ position: 'relative', width: 'min(820px, 100%)', background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 16, padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div>
            <strong style={{ fontSize: 16, color: 'var(--text)', overflowWrap: 'anywhere' }}>{forStore ? tx('Guide de la boutique') : tx('Guide de « {0} »', [product?.name.trim() || tx('ce produit')])}</strong>
            <p style={{ ...muted, fontSize: 12.5, marginTop: 2 }}>{forStore ? tx('Réglé une seule fois : tous les produits de ce type l’utilisent.') : tx('Pour ce produit seulement : le guide de la boutique ne change pas.')}</p>
          </div>
          <button type="button" onClick={close} aria-label={tx('Fermer')} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={18} /></button>
        </div>
        <div role="group" aria-label={tx('Type d’article')}>
          <span style={label}>{tx('1. Quel article ? Le tableau se remplit tout seul.')}</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(102px, 1fr))', gap: 8 }}>
            {TYPES.map((t) => (
              <button key={t.id} type="button" aria-pressed={type === t.id} onClick={() => fill({ type: t.id })}
                style={{ ...choice(type === t.id), padding: '12px 8px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                <span style={{ color: type === t.id ? 'var(--brand)' : 'var(--text-muted)' }}><GuideIcon type={t.id} /></span>
                <strong style={{ fontSize: 13 }}>{tx(t.label)}</strong>
                <span style={{ fontSize: 11, lineHeight: 1.35, color: 'var(--text-muted)' }}>{tx(t.hint)}</span>
              </button>
            ))}
          </div>
        </div>

        {type === 'autre' && forStore && (
          <div>
            <span style={label}>{tx('2. Quelle catégorie ?')}</span>
            <datalist id="sg-names">{NAMES.map((n) => <option key={n} value={guideName(n)} />)}</datalist>
            <input value={name} maxLength={40} placeholder={tx('ex : Ceintures, Bagues, Chapeaux')} style={input} list="sg-names"
              onChange={(e) => { setOwnName(e.target.value); touch() }}
              onBlur={() => { if (!picked && !guide) choose(free.filter((x) => namedLike(savedName(name), x)).map((x) => x.product.id)) }} />
          </div>
        )}

        {type && type !== 'autre' && (
          <div style={{ display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))' }}>
            {!forAll(type) && (
              <div role="group" aria-label={tx('Pour qui ?')}>
                <span style={label}>{tx('2. Pour qui ?')}</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {WHO.map((w) => <button key={w.id} type="button" aria-pressed={who === w.id} onClick={() => who !== w.id && fill({ who: w.id })} style={{ ...chip(who === w.id), padding: '9px 14px' }}>{tx(w.label)}</button>)}
                </div>
              </div>
            )}
            <div role="group" aria-label={tx('Comment taille cet article ?')}>
              <span style={label}>{forAll(type) ? tx('2. Comment taille cet article ?') : tx('3. Comment taille cet article ?')}</span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {FIT.map((f) => <button key={f.id} type="button" aria-pressed={fit === f.id} onClick={() => fit !== f.id && fill({ fit: f.id })} style={{ ...chip(fit === f.id), padding: '9px 14px' }}>{tx(f.label)}</button>)}
              </div>
              <p style={{ ...muted, fontSize: 12, marginTop: 6 }}>{fit ? tx(FIT.find((f) => f.id === fit)!.hint) : tx('Vos propres valeurs : choisir ici remplit de nouveau le tableau.')}</p>
            </div>
          </div>
        )}

        {columns.length > 0 && <div>
          <span style={label}>{tx('Votre tableau : touchez une case pour la corriger')}</span>
          {type && type !== 'autre' && !edited && (
            <p style={{ ...muted, fontSize: 12.5, marginBottom: 8, display: 'flex', gap: 7, color: 'var(--warning)' }}>
              <TriangleAlert size={15} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden /> {tx('Valeurs courantes, remplies par Sellio : comparez-les avec votre article avant d’enregistrer.')}
            </p>
          )}
          <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 10 }}>
            <table style={{ borderCollapse: 'collapse', fontSize: 13, color: 'var(--text)', minWidth: '100%' }}>
              <thead>
                <tr style={{ background: 'var(--bg)' }}>
                  <th style={{ ...th, paddingInlineStart: 32 }}>{optionName(product?.sizeLabel ?? (type === 'chaussures' ? 'Pointure' : 'Taille'), lang)}</th>
                  {columns.map((c) => (
                    <th key={c.key} style={th}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        {c.kind && c.label === KIND_LABEL[c.kind] ? <span style={{ color: 'var(--text)' }}>{columnLabel(c, lang)}</span> : <input value={c.label} list="sg-measures" aria-label={tx('Nom de la mesure')} placeholder={tx('Mesure')} maxLength={SIZE_GUIDE_MAX.label}
                          onChange={(e) => { setColumns((cs) => cs.map((x) => (x.key === c.key ? { ...x, label: e.target.value } : x))); setEdited(true); touch() }}
                          style={{ ...cellInput, width: 156, fontWeight: 600 }} />}
                        <button type="button" onClick={() => removeColumn(c.key)} aria-label={tx('Retirer la mesure « {0} »', [columnLabel(c, lang)])} style={iconBtn}><Trash2 size={13} /></button>
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} style={{ borderTop: '1px solid var(--border)' }}>
                    <td style={td}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                        <button type="button" onClick={() => { setRows((rs) => rs.filter((_, j) => j !== i)); setEdited(true); touch() }} aria-label={tx('Retirer la taille « {0} »', [sizeText(r.size, lang)])} style={iconBtn}><Trash2 size={14} /></button>
                        <input value={sizeText(r.size, lang)} aria-label={tx('Taille')} maxLength={SIZE_GUIDE_MAX.size}
                          onChange={(e) => { setRows((rs) => rs.map((x, j) => (j === i ? { ...x, size: e.target.value } : x))); setEdited(true); touch() }}
                          style={{ ...cellInput, width: wide ? 96 : 58, fontWeight: 600 }} />
                      </span>
                    </td>
                    {columns.map((c) => (
                      <td key={c.key} style={td}>
                        <input inputMode="decimal" value={r.values[c.key] ?? ''} maxLength={SIZE_GUIDE_MAX.value} placeholder={unitText(kindUnit(kindOf(c)), lang)}
                          aria-label={`${c.label ? columnLabel(c, lang) : tx('Mesure')}, ${sizeText(r.size, lang)}`} onChange={(e) => setCell(i, c.key, e.target.value)} style={{ ...cellInput, width: 88 }} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <datalist id="sg-measures">{MEASURES.map((m) => <option key={m[0]} value={columnLabel({ label: m[0] }, lang)} />)}</datalist>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            <button type="button" onClick={() => addRows([''])} style={btn('ghost')}><Plus size={14} /> {tx('Ajouter une taille')}</button>
            {missingSizes.length > 0 && (
              <button type="button" onClick={() => addRows(missingSizes)} style={btn('ghost')}>
                <Plus size={14} /> {tx('Ajouter les tailles du produit ({0})', [sizeList(missingSizes, lang)])}
              </button>
            )}
          </div>
          {example && (
            <p style={{ ...muted, marginTop: 10, padding: '10px 12px', borderRadius: 10, background: 'color-mix(in srgb, var(--brand) 7%, transparent)', color: 'var(--text)', display: 'flex', gap: 8 }}>
              <Sparkles size={16} style={{ flexShrink: 0, marginTop: 2, color: 'var(--brand)' }} aria-hidden />
              <span>{tx('Exemple : pour {0}, la boutique conseillera la taille', [tx(example.who)])} <strong><bdi>{sizeText(example.size, lang)}</bdi></strong></span>
            </p>
          )}
        </div>}

        {free.length > 0 && columns.length > 0 && (
          <div role="group" aria-label={tx('Produits qui utilisent ce guide')}>
            <span style={label}>{tx('Produits qui utilisent ce guide ({0})', [also.length])}</span>
            <p style={{ ...muted, fontSize: 12.5, marginBottom: 8 }}>{tx('Décochez ceux qui ont une coupe différente : vous pourrez leur donner leur propre guide. Vos prochains produits de ce type le prendront tout seuls.')}</p>
            <div style={{ display: 'grid', gap: 6, gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', maxHeight: 260, overflowY: 'auto' }}>
              {listed.map((x) => {
                const on = also.includes(x.product.id)
                return (
                  <button key={x.product.id} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(x.product.id)} style={{ ...choice(on), padding: 8, display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span aria-hidden style={{ width: 20, height: 20, flexShrink: 0, borderRadius: 6, display: 'grid', placeItems: 'center', background: on ? 'var(--brand)' : 'transparent', color: '#fff', border: on ? 'none' : '1.5px solid var(--border)' }}>{on && <Check size={14} />}</span>
                    {x.product.images?.[0] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={x.product.images[0]} alt="" loading="lazy" style={{ width: 38, height: 38, objectFit: 'cover', borderRadius: 8, flexShrink: 0 }} />
                    )}
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: 'block', fontSize: 13, fontWeight: 600, overflowWrap: 'anywhere' }}>{x.product.name}</span>
                      <span style={{ display: 'block', fontSize: 11.5, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sizeList(x.sizes, lang)}</span>
                    </span>
                  </button>
                )
              })}
            </div>
            {!allShown && listed.length < free.length && (
              <button type="button" onClick={() => setAllShown(true)} style={{ ...btn('ghost'), marginTop: 8 }}>{tx('Voir les autres produits sans guide ({0})', [free.length - listed.length])}</button>
            )}
          </div>
        )}

        <details style={{ border: '1px solid var(--border)', borderRadius: 12, padding: '0 14px' }}>
          <summary style={{ cursor: 'pointer', padding: '12px 0', fontSize: 13, fontWeight: 600, color: 'var(--text)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, listStyle: 'none' }}>{tx('Personnaliser : nom, autres mesures, photo (facultatif)')} <ChevronDown size={16} aria-hidden style={{ flexShrink: 0 }} /></summary>
          <div style={{ display: 'grid', gap: 14, paddingBottom: 14 }}>
        {!(type === 'autre' && forStore) && <div>
          <span style={label}>{tx('Nom du guide, visible par vous seul')}</span>
          <input value={name} onChange={(e) => { setOwnName(e.target.value); touch() }} maxLength={40} placeholder={tx('ex : T-shirts homme, Espadrilles')} style={input} />
        </div>}
        <div>
          <button type="button" onClick={addColumn} disabled={columns.length >= SIZE_GUIDE_MAX.columns} style={btn('ghost', columns.length >= SIZE_GUIDE_MAX.columns)}><Plus size={14} /> {tx('Ajouter une mesure')}</button>
        </div>
        <div>
          <span style={label}>{tx('Comment mesurer (facultatif)')}</span>
          <textarea value={howTo} onChange={(e) => { setHowTo(e.target.value); touch() }} rows={3} maxLength={SIZE_GUIDE_MAX.howToMeasure}
            placeholder={tx('ex : Posez le vêtement à plat et mesurez d’une couture à l’autre.')} style={{ ...input, resize: 'vertical' }} />
        </div>

        <div>
          <span style={label}>{tx('Image (facultatif)')}</span>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            {imageUrl && (
              <div style={{ position: 'relative', width: 96, height: 96 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imageUrl} alt="" style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 10, border: '1px solid var(--border)' }} />
                <button type="button" aria-label={tx('Retirer')} onClick={() => { setImageUrl(null); touch() }}
                  style={{ position: 'absolute', top: -6, insetInlineEnd: -6, width: 20, height: 20, borderRadius: 999, border: 'none', background: 'var(--destructive)', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer' }}><X size={12} /></button>
              </div>
            )}
            <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} style={btn('ghost', uploading)}>
              {uploading ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />} {imageUrl ? tx('Changer l’image') : tx('Ajouter une image')}
            </button>
            <input ref={fileRef} type="file" accept={IMAGE_ACCEPT} hidden onChange={(e) => upload(e.target.files)} />
          </div>
        </div>
          </div>
        </details>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between', flexWrap: 'wrap' }}>
          {guide ? <button type="button" onClick={remove} disabled={saving} style={btn('danger', saving)}><Trash2 size={14} /> {tx('Supprimer le guide')}</button> : <span />}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={close} style={btn('ghost')}>{tx('Annuler')}</button>
            <button type="button" onClick={save} disabled={saving || uploading} style={btn('primary', saving || uploading)}>
              {saving && <Loader2 size={14} className="animate-spin" />} {tx('Enregistrer le guide')}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}

const th: React.CSSProperties = { padding: '8px 6px', fontWeight: 600, fontSize: 12, color: 'var(--text-muted)', textAlign: 'start', whiteSpace: 'nowrap' }
const td: React.CSSProperties = { padding: '5px 6px', whiteSpace: 'nowrap' }
const cellInput: React.CSSProperties = { ...input, padding: '6px 8px', fontSize: 13 }
const iconBtn: React.CSSProperties = { background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4, display: 'grid', placeItems: 'center' }
