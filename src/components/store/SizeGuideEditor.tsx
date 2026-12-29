'use client'
// Size guide editor (modal, opened from a product, a pack or the list of products). The merchant says what the article is,
// who wears it and how it runs: the table fills itself (lib/size-guide.ts) with usual values to check, and the same guide
// goes to every similar product at once. Every cell stays editable; the rest (name, own measurements, photo) is folded.
// Guide content is buyer-facing, so what we write in it is French like the storefront, which translates it.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { toast } from 'sonner'
import { Check, ChevronDown, ImagePlus, Loader2, Plus, Sparkles, Trash2, TriangleAlert, X } from 'lucide-react'
import { SIZE_GUIDE_MAX, storeApi, type Product, type SizeGuide, type SizeGuideColumn, type SizeGuideRow } from '@/lib/store-api'
import {
  adviseSize, buildGuide, finderFields, guessGuide, kindOf, kindUnit, sizesFit, sortSizes, withoutGuide, KIND_LABEL,
  type BodyInput, type GuideFit, type GuideType, type GuideWho,
} from '@/lib/size-guide'
import { isSizeOption } from '@/lib/storefront'
import { tx } from '@/lib/i18n'
import GuideIcon from './GuideIcon'
import { btn, chip, choice, input, label, muted } from './ui'

/** Next free column key (c1, c2…): a renamed column keeps its key, so its values follow it. */
const nextKey = (cols: SizeGuideColumn[]) => `c${cols.reduce((m, c) => Math.max(m, Number(c.key.replace(/\D/g, '')) || 0), 0) + 1}`
const sameSize = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

const TYPES: Array<{ id: GuideType | 'autre'; label: string; hint: string; name: string }> = [
  { id: 'haut', label: 'Haut', hint: 'T-shirt, pull, veste', name: 'Hauts' },
  { id: 'bas', label: 'Pantalon', hint: 'Jean, jogging, short', name: 'Pantalons' },
  { id: 'robe', label: 'Robe', hint: 'Robe, abaya, djellaba', name: 'Robes' },
  { id: 'ensemble', label: 'Ensemble', hint: 'Survêtement, pyjama', name: 'Ensembles' },
  { id: 'chaussures', label: 'Chaussures', hint: 'Baskets, sandales', name: 'Chaussures' },
  { id: 'enfant', label: 'Enfant', hint: 'Tailles par âge', name: 'Enfants' },
  { id: 'autre', label: 'Autre', hint: 'Mes propres mesures', name: 'Guide' },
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

type Kind = GuideType | 'autre'
const guideName = (type: Kind, who: GuideWho, fit: GuideFit) => {
  const base = TYPES.find((t) => t.id === type)!.name
  const whom = type === 'enfant' || type === 'autre' || who === 'mixte' ? '' : ` ${who}`
  return `${base}${whom}${fit === 'small' ? ' (taille petit)' : fit === 'large' ? ' (taille grand)' : ''}`
}

export default function SizeGuideEditor({ guide, product, sizeLabel, productSizes, products, onSaved, onDeleted, onClose }: {
  /** null = new guide */
  guide: SizeGuide | null
  /** The product it was opened from; id null = not saved yet (its own form attaches the guide). */
  product: { id: string | null; name: string }
  /** Name of the product's size option (« Taille », « Pointure »): header of the first column. */
  sizeLabel: string
  /** Values of the product's size option: the rows of a new guide. */
  productSizes: string[]
  /** The store's products: the ones without a guide can receive this one in the same save. */
  products: Product[]
  /** attached: the products that now use the guide. */
  onSaved: (g: SizeGuide, attached: string[]) => void; onDeleted: (id: string) => void; onClose: () => void
}) {
  // A new guide opens already filled when the product's name says what it is.
  const [start] = useState(() => {
    const guess = guide ? null : guessGuide(product.name, sizeLabel, productSizes)
    const like = guess ? withoutGuide(products, isSizeOption).filter((x) => x.product.id !== product.id && x.guess?.type === guess.type && x.guess.who === guess.who && sizesFit(guess.type, guess.who, productSizes, x.sizes)) : []
    const sizes = like.reduce((all, x) => [...all, ...x.sizes], productSizes)
    return { guess, also: like.map((x) => x.product.id), table: guess && buildGuide({ ...guess, fit: 'normal', sizes }) }
  })
  const [type, setType] = useState<Kind | null>(start.guess?.type ?? null)
  const [who, setWho] = useState<GuideWho>(start.guess?.who ?? 'mixte')
  const [fit, setFit] = useState<GuideFit>('normal')
  /** Other products that receive the guide. */
  const [also, setAlso] = useState<string[]>(start.also)
  const [allShown, setAllShown] = useState(false)
  const [ownName, setOwnName] = useState<string | null>(guide?.name ?? null)
  const [taken, setTaken] = useState<string[]>([])
  const [columns, setColumns] = useState<SizeGuideColumn[]>(guide?.columns ?? start.table?.columns ?? [])
  const [rows, setRows] = useState<SizeGuideRow[]>(guide?.rows ?? start.table?.rows ?? sortSizes(productSizes).map((size) => ({ size, values: {} })))
  /** The merchant typed in the table: it is never refilled without asking. */
  const [edited, setEdited] = useState(!!guide)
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

  // The name is only for the merchant's list: written for him, never twice the same.
  const autoName = useMemo(() => {
    const base = type ? guideName(type, who, fit) : ''
    let n = base
    for (let i = 2; n && taken.includes(n.toLowerCase()); i++) n = `${base} ${i}`
    return n
  }, [type, who, fit, taken])
  const name = ownName ?? autoName

  // ─── Products that can receive it ──────────────────────────────────────────
  const others = useMemo(() => withoutGuide(products, isSizeOption).filter((x) => x.product.id !== product.id), [products, product.id])
  const similar = (t: Kind | null, w: GuideWho) => (!t || t === 'autre' ? [] : others.filter((x) => x.guess?.type === t && x.guess.who === w && sizesFit(t, w, productSizes, x.sizes)).map((x) => x.product.id))
  // Those that look like it first; the others are one tap away.
  const listed = useMemo(() => {
    const near = (x: (typeof others)[number]) => also.includes(x.product.id) || (type && x.guess?.type === type)
    const first = others.filter(near)
    return allShown ? [...first, ...others.filter((x) => !near(x))] : first
  }, [others, also, type, allShown])

  // ─── Table ─────────────────────────────────────────────────────────────────
  const sizesOf = (ids: string[]) => {
    const extra = others.filter((x) => ids.includes(x.product.id)).flatMap((x) => x.sizes)
    return [...(guide ? guide.rows.map((r) => r.size) : []), ...productSizes, ...extra]
  }
  function fill(next: { type?: Kind; who?: GuideWho; fit?: GuideFit }) {
    const t = next.type ?? type, w = next.who ?? who, f = next.fit ?? fit
    if (!t || (next.type === type && next.type && !edited)) return
    const typed = edited && rows.some((r) => Object.values(r.values).some((v) => v.trim()))
    if (typed && !confirm(tx('Remplacer les mesures actuelles ? Les valeurs déjà saisies seront effacées.'))) return
    // Another kind of article: other products look like it. A new guide only: an existing one is not spread by itself.
    const ids = guide || (t === type && w === who) ? also : similar(t, w)
    setType(t); setWho(w); setFit(f); setAlso(ids); setEdited(false); touch()
    if (t === 'autre') { setColumns([{ key: 'c1', label: '' }]); setRows(sortSizes(sizesOf(ids)).map((size) => ({ size, values: {} }))); return }
    const table = buildGuide({ type: t, who: w, fit: f, sizes: sizesOf(ids) })
    setColumns(table.columns); setRows(table.rows)
  }
  function toggle(id: string) {
    const ids = also.includes(id) ? also.filter((x) => x !== id) : [...also, id]
    setAlso(ids); touch()
    const filled = type && type !== 'autre' ? buildGuide({ type, who, fit, sizes: sizesOf(ids) }).rows : null
    if (filled && !edited) return setRows(filled)
    // Typed by hand: only the sizes that are missing are added.
    const missing = sortSizes(sizesOf(ids)).filter((s) => !rows.some((r) => sameSize(r.size, s)))
    if (missing.length) setRows((rs) => [...rs, ...missing.map((size) => ({ size, values: {} }))])
  }
  const missingSizes = productSizes.filter((s) => !rows.some((r) => sameSize(r.size, s)))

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
    if (name.trim().length < 2) { toast.error(tx('Donnez un nom au guide (ex : T-shirts homme)')); return }
    if (columns.some((c) => !c.label.trim())) { toast.error(tx('Donnez un nom à chaque mesure')); return }
    if (rows.length > SIZE_GUIDE_MAX.rows) { toast.error(tx('{0} tailles au maximum', [SIZE_GUIDE_MAX.rows])); return }
    if (!rows.length) { toast.error(tx('Ajoutez au moins une taille')); return }
    if (rows.some((r) => !r.size.trim())) { toast.error(tx('Chaque ligne doit avoir une taille')); return }
    const dup = rows.find((r, i) => rows.findIndex((x) => sameSize(x.size, r.size)) !== i)
    if (!rows.some((r) => columns.some((c) => (r.values[c.key] ?? '').trim()))) { toast.error(tx('Remplissez au moins une mesure')); return }
    if (dup) { toast.error(tx('Taille « {0} » en double', [dup.size.trim()])); return }
    const body = {
      name: name.trim(),
      columns: columns.map((c) => ({ key: c.key, label: c.label.trim(), ...(c.kind && { kind: c.kind }) })),
      rows: rows.map((r) => ({ size: r.size.trim(), values: Object.fromEntries(columns.map((c) => [c.key, (r.values[c.key] ?? '').trim()]).filter(([, v]) => v)) })),
      howToMeasure: howTo.trim() || null, imageUrl,
    }
    setSaving(true)
    try {
      const g = guide ? await storeApi.updateSizeGuide(guide.id, body) : await storeApi.createSizeGuide(body)
      // One by one: a product that refuses it does not stop the others.
      const attached: string[] = []
      let failed = 0
      for (const id of [...(product.id ? [product.id] : []), ...also]) {
        try { await storeApi.updateProduct(id, { sizeGuideId: g.id }); attached.push(id) } catch { failed++ }
      }
      if (failed) toast.error(tx('Le guide est enregistré, mais {0} produit(s) ne l’ont pas reçu : réessayez depuis leur fiche.', [failed]))
      else toast.success(attached.length > 1 ? tx('Guide des tailles enregistré sur {0} produits', [attached.length]) : tx('Guide des tailles enregistré'))
      onSaved(g, attached)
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
          <strong style={{ fontSize: 16, color: 'var(--text)' }}>{guide ? tx('Modifier le guide des tailles') : tx('Nouveau guide des tailles')}</strong>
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

        {type && type !== 'autre' && (
          <div style={{ display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))' }}>
            {type !== 'enfant' && type !== 'chaussures' && (
              <div role="group" aria-label={tx('Pour qui ?')}>
                <span style={label}>{tx('2. Pour qui ?')}</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {WHO.map((w) => <button key={w.id} type="button" aria-pressed={who === w.id} onClick={() => who !== w.id && fill({ who: w.id })} style={{ ...chip(who === w.id), padding: '9px 14px' }}>{tx(w.label)}</button>)}
                </div>
              </div>
            )}
            <div role="group" aria-label={tx('Comment taille cet article ?')}>
              <span style={label}>{type === 'enfant' || type === 'chaussures' ? tx('2. Comment taille cet article ?') : tx('3. Comment taille cet article ?')}</span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {FIT.map((f) => <button key={f.id} type="button" aria-pressed={fit === f.id} onClick={() => fit !== f.id && fill({ fit: f.id })} style={{ ...chip(fit === f.id), padding: '9px 14px' }}>{tx(f.label)}</button>)}
              </div>
              <p style={{ ...muted, fontSize: 12, marginTop: 6 }}>{tx(FIT.find((f) => f.id === fit)!.hint)}</p>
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
                  <th style={{ ...th, paddingInlineStart: 32 }}>{sizeLabel}</th>
                  {columns.map((c) => (
                    <th key={c.key} style={th}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        {c.kind && c.label === KIND_LABEL[c.kind] ? <span style={{ color: 'var(--text)' }}>{tx(c.label)}</span> : <input value={c.label} aria-label={tx('Nom de la mesure')} placeholder={tx('Mesure')} maxLength={SIZE_GUIDE_MAX.label}
                          onChange={(e) => { setColumns((cs) => cs.map((x) => (x.key === c.key ? { ...x, label: e.target.value } : x))); setEdited(true); touch() }}
                          style={{ ...cellInput, width: 120, fontWeight: 600 }} />}
                        <button type="button" onClick={() => removeColumn(c.key)} aria-label={tx('Retirer la mesure « {0} »', [c.label])} style={iconBtn}><Trash2 size={13} /></button>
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
                        <button type="button" onClick={() => { setRows((rs) => rs.filter((_, j) => j !== i)); setEdited(true); touch() }} aria-label={tx('Retirer la taille « {0} »', [r.size])} style={iconBtn}><Trash2 size={14} /></button>
                        <input value={r.size} aria-label={tx('Taille')} maxLength={SIZE_GUIDE_MAX.size}
                          onChange={(e) => { setRows((rs) => rs.map((x, j) => (j === i ? { ...x, size: e.target.value } : x))); setEdited(true); touch() }}
                          style={{ ...cellInput, width: 58, fontWeight: 600 }} />
                      </span>
                    </td>
                    {columns.map((c) => (
                      <td key={c.key} style={td}>
                        <input inputMode="decimal" value={r.values[c.key] ?? ''} maxLength={SIZE_GUIDE_MAX.value} placeholder={kindUnit(kindOf(c))}
                          aria-label={`${c.label ? tx(c.label) : tx('Mesure')}, ${r.size}`} onChange={(e) => setCell(i, c.key, e.target.value)} style={{ ...cellInput, width: 88 }} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            <button type="button" onClick={() => addRows([''])} style={btn('ghost')}><Plus size={14} /> {tx('Ajouter une taille')}</button>
            {missingSizes.length > 0 && (
              <button type="button" onClick={() => addRows(missingSizes)} style={btn('ghost')}>
                <Plus size={14} /> {tx('Ajouter les tailles du produit ({0})', [missingSizes.join(', ')])}
              </button>
            )}
          </div>
          {example && (
            <p style={{ ...muted, marginTop: 10, padding: '10px 12px', borderRadius: 10, background: 'color-mix(in srgb, var(--brand) 7%, transparent)', color: 'var(--text)', display: 'flex', gap: 8 }}>
              <Sparkles size={16} style={{ flexShrink: 0, marginTop: 2, color: 'var(--brand)' }} aria-hidden />
              <span>{tx('Exemple : pour {0}, la boutique conseillera la taille', [tx(example.who)])} <strong><bdi>{example.size}</bdi></strong></span>
            </p>
          )}
        </div>}

        {others.length > 0 && columns.length > 0 && (
          <div role="group" aria-label={tx('Utiliser aussi pour')}>
            <span style={label}>{tx('Utiliser aussi pour ({0} choisis)', [also.length])}</span>
            <p style={{ ...muted, fontSize: 12.5, marginBottom: 8 }}>{tx('Ces produits n’ont pas encore de guide. Cochez ceux qui taillent pareil.')}</p>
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
                      <span style={{ display: 'block', fontSize: 11.5, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.sizes.join(', ')}</span>
                    </span>
                  </button>
                )
              })}
            </div>
            {!allShown && listed.length < others.length && (
              <button type="button" onClick={() => setAllShown(true)} style={{ ...btn('ghost'), marginTop: 8 }}>{tx('Voir les autres produits sans guide ({0})', [others.length - listed.length])}</button>
            )}
          </div>
        )}

        <details style={{ border: '1px solid var(--border)', borderRadius: 12, padding: '0 14px' }}>
          <summary style={{ cursor: 'pointer', padding: '12px 0', fontSize: 13, fontWeight: 600, color: 'var(--text)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, listStyle: 'none' }}>{tx('Personnaliser : nom, autres mesures, photo (facultatif)')} <ChevronDown size={16} aria-hidden style={{ flexShrink: 0 }} /></summary>
          <div style={{ display: 'grid', gap: 14, paddingBottom: 14 }}>
        <div>
          <span style={label}>{tx('Nom du guide, visible par vous seul')}</span>
          <input value={name} onChange={(e) => { setOwnName(e.target.value); touch() }} maxLength={40} placeholder={tx('ex : T-shirts homme, Espadrilles')} style={input} />
        </div>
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
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => upload(e.target.files)} />
          </div>
        </div>
          </div>
        </details>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between', flexWrap: 'wrap' }}>
          {guide ? <button type="button" onClick={remove} disabled={saving} style={btn('danger', saving)}><Trash2 size={14} /> {tx('Supprimer le guide')}</button> : <span />}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={close} style={btn('ghost')}>{tx('Annuler')}</button>
            <button type="button" onClick={save} disabled={saving || uploading} style={btn('primary', saving || uploading)}>
              {saving && <Loader2 size={14} className="animate-spin" />} {also.length > 0 ? tx('Enregistrer pour {0} produits', [also.length + 1]) : tx('Enregistrer le guide')}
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
