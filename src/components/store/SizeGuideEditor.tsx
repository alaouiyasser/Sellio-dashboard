'use client'
// Size guide editor (modal, opened from the product editor). A guide belongs to the store and can be
// attached to many products. Rows = sizes, columns = measurements in cm. Presets only give the
// measurements and the sizes; the values are the merchant's own (nothing is made up).
// Guide content is buyer-facing, so the preset labels are French like the storefront; the editor
// itself follows the dashboard language (tx).
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ImagePlus, Loader2, Plus, Trash2, X } from 'lucide-react'
import {
  SIZE_GUIDE_MAX, SIZE_GUIDE_PRESETS, storeApi,
  type SizeGuide, type SizeGuideColumn, type SizeGuidePreset, type SizeGuideRow,
} from '@/lib/store-api'
import { tx } from '@/lib/i18n'
import { btn, chip, input, label, muted } from './ui'

/** Next free column key (c1, c2…): a renamed column keeps its key, so its values follow it. */
const nextKey = (cols: SizeGuideColumn[]) => `c${cols.reduce((m, c) => Math.max(m, Number(c.key.replace(/\D/g, '')) || 0), 0) + 1}`
const sameSize = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export default function SizeGuideEditor({ guide, sizeLabel, productSizes, onSaved, onDeleted, onClose }: {
  /** null = new guide */
  guide: SizeGuide | null
  /** Name of the product's size option (« Taille », « Pointure »): header of the first column. */
  sizeLabel: string
  /** Values of the product's size option: the rows of a new guide. */
  productSizes: string[]
  onSaved: (g: SizeGuide) => void; onDeleted: (id: string) => void; onClose: () => void
}) {
  const [name, setName] = useState(guide?.name ?? '')
  const [columns, setColumns] = useState<SizeGuideColumn[]>(guide?.columns ?? [])
  const [rows, setRows] = useState<SizeGuideRow[]>(guide?.rows ?? productSizes.map((size) => ({ size, values: {} })))
  const [howTo, setHowTo] = useState(guide?.how_to_measure ?? '')
  const [imageUrl, setImageUrl] = useState<string | null>(guide?.image_url ?? null)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [dirty, setDirty] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const closeRef = useRef<() => void>(() => {})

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

  const hasValues = rows.some((r) => Object.values(r.values).some((v) => v.trim()))
  const missingSizes = productSizes.filter((s) => !rows.some((r) => sameSize(r.size, s)))

  function applyPreset(p: SizeGuidePreset) {
    if (hasValues && !confirm(tx('Remplacer les mesures actuelles ? Les valeurs déjà saisies seront effacées.'))) return
    setColumns(p.columns.map((l, i) => ({ key: `c${i + 1}`, label: l })))
    setRows((productSizes.length ? productSizes : p.sizes).map((size) => ({ size, values: {} })))
    if (!name.trim()) setName(p.name)
    touch()
  }

  function addColumn() {
    if (columns.length >= SIZE_GUIDE_MAX.columns) { toast.error(tx('{0} mesures au maximum', [SIZE_GUIDE_MAX.columns])); return }
    setColumns((c) => [...c, { key: nextKey(c), label: '' }]); touch()
  }
  function removeColumn(key: string) {
    setColumns((c) => c.filter((x) => x.key !== key))
    setRows((rs) => rs.map((r) => ({ ...r, values: Object.fromEntries(Object.entries(r.values).filter(([k]) => k !== key)) })))
    touch()
  }
  function addRows(sizes: string[]) {
    const room = SIZE_GUIDE_MAX.rows - rows.length
    if (room <= 0) { toast.error(tx('{0} tailles au maximum', [SIZE_GUIDE_MAX.rows])); return }
    setRows((rs) => [...rs, ...sizes.slice(0, room).map((size) => ({ size, values: {} }))]); touch()
  }
  const setCell = (i: number, key: string, v: string) => { setRows((rs) => rs.map((r, j) => (j === i ? { ...r, values: { ...r.values, [key]: v } } : r))); touch() }

  async function upload(files: FileList | null) {
    const f = files?.[0]
    if (!f) return
    setUploading(true)
    try { setImageUrl(await storeApi.uploadImage(f)); touch() }
    catch (e) { toast.error((e as Error).message) }
    finally { setUploading(false); if (fileRef.current) fileRef.current.value = '' }
  }

  async function save() {
    if (name.trim().length < 2) { toast.error(tx('Donnez un nom au guide (ex : T-shirts homme)')); return }
    if (!columns.length) { toast.error(tx('Choisissez un modèle ou ajoutez au moins une mesure')); return }
    if (columns.some((c) => !c.label.trim())) { toast.error(tx('Donnez un nom à chaque mesure')); return }
    if (!rows.length) { toast.error(tx('Ajoutez au moins une taille')); return }
    if (rows.some((r) => !r.size.trim())) { toast.error(tx('Chaque ligne doit avoir une taille')); return }
    const dup = rows.find((r, i) => rows.findIndex((x) => sameSize(x.size, r.size)) !== i)
    if (dup) { toast.error(tx('Taille « {0} » en double', [dup.size.trim()])); return }
    const body = {
      name: name.trim(),
      columns: columns.map((c) => ({ key: c.key, label: c.label.trim() })),
      rows: rows.map((r) => ({ size: r.size.trim(), values: Object.fromEntries(columns.map((c) => [c.key, (r.values[c.key] ?? '').trim()]).filter(([, v]) => v)) })),
      howToMeasure: howTo.trim() || null, imageUrl,
    }
    setSaving(true)
    try {
      const g = guide ? await storeApi.updateSizeGuide(guide.id, body) : await storeApi.createSizeGuide(body)
      toast.success(tx('Guide des tailles enregistré'))
      onSaved(g)
    } catch (e) { toast.error((e as Error).message) }
    finally { setSaving(false) }
  }

  async function remove() {
    if (!guide || !confirm(tx('Supprimer ce guide ? Il sera retiré de tous les produits qui l’utilisent.'))) return
    setSaving(true)
    try { await storeApi.deleteSizeGuide(guide.id); toast.success(tx('Guide supprimé')); onDeleted(guide.id) }
    catch (e) { toast.error((e as Error).message); setSaving(false) }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={tx('Guide des tailles')}
      style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '24px 12px', overflowY: 'auto' }}>
      <div onClick={close} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)' }} />
      <div style={{ position: 'relative', width: 'min(820px, 100%)', background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 16, padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <strong style={{ fontSize: 16, color: 'var(--text)' }}>{guide ? tx('Modifier le guide des tailles') : tx('Nouveau guide des tailles')}</strong>
          <button type="button" onClick={close} aria-label={tx('Fermer')} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={18} /></button>
        </div>
        <p style={muted}>{tx('Réutilisable : un même guide peut servir à plusieurs produits. Les mesures sont en cm ; le texte du guide est affiché en français sur la boutique.')}</p>

        <div>
          <span style={label}>{tx('Nom du guide')}</span>
          <input value={name} onChange={(e) => { setName(e.target.value); touch() }} maxLength={40} placeholder={tx('ex : T-shirts homme, Espadrilles')} style={input} />
        </div>

        <div>
          <span style={label}>{tx('Partir d’un modèle')}</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {SIZE_GUIDE_PRESETS.map((p) => <button key={p.id} type="button" onClick={() => applyPreset(p)} style={chip(false)}>{tx(p.label)}</button>)}
          </div>
          <p style={{ ...muted, fontSize: 12, marginTop: 6 }}>{tx('Le modèle remplit les mesures et les tailles. Les valeurs restent vides : mesurez vos articles et saisissez-les.')}</p>
        </div>

        <div>
          <span style={label}>{tx('Tableau ({0} tailles × {1} mesures, en cm)', [rows.length, columns.length])}</span>
          <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 10 }}>
            <table style={{ borderCollapse: 'collapse', fontSize: 13, color: 'var(--text)', minWidth: '100%' }}>
              <thead>
                <tr style={{ background: 'var(--bg)' }}>
                  <th style={{ ...th, paddingInlineStart: 32 }}>{sizeLabel}</th>
                  {columns.map((c) => (
                    <th key={c.key} style={th}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <input value={c.label} aria-label={tx('Nom de la mesure')} placeholder={tx('Mesure')} maxLength={SIZE_GUIDE_MAX.label}
                          onChange={(e) => { setColumns((cs) => cs.map((x) => (x.key === c.key ? { ...x, label: e.target.value } : x))); touch() }}
                          style={{ ...cellInput, width: 120, fontWeight: 600 }} />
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
                        <button type="button" onClick={() => { setRows((rs) => rs.filter((_, j) => j !== i)); touch() }} aria-label={tx('Retirer la taille « {0} »', [r.size])} style={iconBtn}><Trash2 size={14} /></button>
                        <input value={r.size} aria-label={tx('Taille')} maxLength={SIZE_GUIDE_MAX.size}
                          onChange={(e) => { setRows((rs) => rs.map((x, j) => (j === i ? { ...x, size: e.target.value } : x))); touch() }}
                          style={{ ...cellInput, width: 70, fontWeight: 600 }} />
                      </span>
                    </td>
                    {columns.map((c) => (
                      <td key={c.key} style={td}>
                        <input inputMode="decimal" value={r.values[c.key] ?? ''} maxLength={SIZE_GUIDE_MAX.value} placeholder="cm"
                          aria-label={`${c.label || tx('Mesure')} — ${r.size}`} onChange={(e) => setCell(i, c.key, e.target.value)} style={{ ...cellInput, width: 120 }} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            <button type="button" onClick={() => addRows([''])} style={btn('ghost')}><Plus size={14} /> {tx('Ajouter une taille')}</button>
            <button type="button" onClick={addColumn} disabled={columns.length >= SIZE_GUIDE_MAX.columns} style={btn('ghost', columns.length >= SIZE_GUIDE_MAX.columns)}><Plus size={14} /> {tx('Ajouter une mesure')}</button>
            {missingSizes.length > 0 && (
              <button type="button" onClick={() => addRows(missingSizes)} style={btn('ghost')}>
                <Plus size={14} /> {tx('Ajouter les tailles du produit ({0})', [missingSizes.join(', ')])}
              </button>
            )}
          </div>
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
    </div>
  )
}

const th: React.CSSProperties = { padding: '8px 8px', fontWeight: 600, fontSize: 12, color: 'var(--text-muted)', textAlign: 'start', whiteSpace: 'nowrap' }
const td: React.CSSProperties = { padding: '5px 8px', whiteSpace: 'nowrap' }
const cellInput: React.CSSProperties = { ...input, padding: '6px 8px', fontSize: 13 }
const iconBtn: React.CSSProperties = { background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4, display: 'grid', placeItems: 'center' }
