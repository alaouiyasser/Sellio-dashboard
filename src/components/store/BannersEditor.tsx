'use client'
// Ma boutique → Apparence → « Bannières d’accueil »: up to 6 slides at the top of the boutique (lib/store-banners.ts),
// each the merchant's own photo with a title, a short line and a button that opens the catalogue, a category or a
// product. With at least one slide they replace the single hero photo; with none, the hero stays as it is.
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Trash2 } from 'lucide-react'
import { tx } from '@/lib/i18n'
import { BANNERS_MAX, BANNER_LIMITS, parseTarget, targetOf, type Banner } from '@/lib/store-banners'
import type { Category, Product } from '@/lib/store-api'
import { btn, input, label, muted } from './ui'
import { IMAGE_ACCEPT } from '@/lib/image-file'

export default function BannersEditor({ value, onChange, categories, products, upload, narrow = false }: {
  value: Banner[]; onChange: (v: Banner[]) => void; categories: Category[]; products: Product[]
  /** A narrow column (the store editor's side panel): photo above its fields. */
  narrow?: boolean
  /** Uploads a photo to the merchant's Sellio images (storeApi.uploadImage) and answers its URL. */
  upload: (f: File) => Promise<string>
}) {
  const file = useRef<HTMLInputElement>(null)
  /** null: a new slide; a number: the slide whose photo is being replaced. */
  const [replacing, setReplacing] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const pick = (i: number | null) => { setReplacing(i); file.current?.click() }
  async function onFile(f: File | undefined) {
    if (!f) return
    setBusy(true)
    try {
      const url = await upload(f)
      if (replacing === null) onChange([...value, { image_url: url, title: '', text: '', cta: '', target: 'catalog' }].slice(0, BANNERS_MAX))
      else onChange(value.map((b, i) => (i === replacing ? { ...b, image_url: url } : b)))
    } catch (e) { toast.error((e as Error).message) }
    finally { setBusy(false); if (file.current) file.current.value = '' }
  }
  const patch = (i: number, p: Partial<Banner>) => onChange(value.map((b, j) => (j === i ? { ...b, ...p } : b)))
  const move = (i: number, by: number) => {
    const j = i + by
    if (j < 0 || j >= value.length) return
    const next = [...value]; [next[i], next[j]] = [next[j], next[i]]; onChange(next)
  }
  const tops = categories.filter((c) => !c.parent_id).sort((a, b) => a.position - b.position)
  const subs = (id: string) => categories.filter((c) => c.parent_id === id).sort((a, b) => a.position - b.position)
  const active = products.filter((p) => p.status === 'active')
  return (
    <div style={{ marginTop: 16 }} data-preview="hero">
      <span style={label}>{tx('Bannières d’accueil')}</span>
      <p style={{ ...muted, fontSize: 12, margin: '0 0 10px' }}>{tx('Jusqu’à {0} grandes photos qui défilent en haut de la boutique, chacune avec un titre et un bouton. Elles remplacent la photo d’accueil. Photo large conseillée (1600 × 900).', [BANNERS_MAX])}</p>
      <div style={{ display: 'grid', gap: 12 }}>
        {value.map((b, i) => (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 150px) minmax(0, 1fr)', gap: 12, padding: 10, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)' }}>
            <button type="button" onClick={() => pick(i)} title={tx('Changer la photo')} style={{ padding: 0, border: 'none', background: 'none', cursor: 'pointer', position: 'relative', alignSelf: 'start' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={b.image_url} alt="" style={{ width: '100%', aspectRatio: '16 / 10', objectFit: 'cover', borderRadius: 8, display: 'block' }} />
              <span style={{ position: 'absolute', insetInlineStart: 6, top: 6, fontSize: 11, fontWeight: 700, padding: '2px 7px', borderRadius: 999, background: 'rgba(0,0,0,.6)', color: '#fff' }}>{i + 1}</span>
            </button>
            <div style={{ display: 'grid', gap: 8, minWidth: 0 }}>
              <input value={b.title} maxLength={BANNER_LIMITS.title} onChange={(e) => patch(i, { title: e.target.value })} placeholder={tx('Titre (ex. Nouvelle collection)')} style={input} aria-label={tx('Titre')} />
              <input value={b.text} maxLength={BANNER_LIMITS.text} onChange={(e) => patch(i, { text: e.target.value })} placeholder={tx('Une ligne (ex. Livraison partout au Maroc)')} style={input} aria-label={tx('Texte')} />
              <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
                <input value={b.cta} maxLength={BANNER_LIMITS.cta} onChange={(e) => patch(i, { cta: e.target.value })} placeholder={tx('Bouton (ex. Découvrir)')} style={input} aria-label={tx('Texte du bouton')} />
                <select value={b.target} onChange={(e) => patch(i, { target: e.target.value })} style={input} aria-label={tx('Le bouton ouvre')}>
                  <option value={targetOf({ kind: 'catalog' })}>{tx('Tous les produits')}</option>
                  {tops.length > 0 && (
                    <optgroup label={tx('Catégorie')}>
                      {tops.flatMap((c) => [
                        <option key={c.id} value={targetOf({ kind: 'category', id: c.id })}>{c.name}</option>,
                        ...subs(c.id).map((k) => <option key={k.id} value={targetOf({ kind: 'category', id: k.id })}>{`${c.name} › ${k.name}`}</option>),
                      ])}
                    </optgroup>
                  )}
                  {active.length > 0 && (
                    <optgroup label={tx('Produit')}>
                      {active.map((p) => <option key={p.id} value={targetOf({ kind: 'product', slug: p.slug })}>{p.name}</option>)}
                    </optgroup>
                  )}
                  {/* A category or product removed since: still shown, the store's button goes to the catalogue. */}
                  {parseTarget(b.target).kind !== 'catalog' && ![...categories.map((c) => `category:${c.id}`), ...active.map((p) => `product:${p.slug}`)].includes(b.target) && (
                    <option value={b.target}>{tx('Plus dans la boutique (ouvre tous les produits)')}</option>
                  )}
                </select>
              </div>
              <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={tx('Monter')} style={btn('ghost', i === 0)}><ArrowUp size={14} /></button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === value.length - 1} aria-label={tx('Descendre')} style={btn('ghost', i === value.length - 1)}><ArrowDown size={14} /></button>
                <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label={tx('Supprimer')} style={btn('ghost')}><Trash2 size={14} /></button>
              </div>
            </div>
          </div>
        ))}
      </div>
      {value.length < BANNERS_MAX && (
        <button type="button" onClick={() => pick(null)} disabled={busy} style={{ ...btn('ghost', busy), marginTop: 10 }}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />} {tx('Ajouter une bannière')}
        </button>
      )}
      <input ref={file} type="file" accept={IMAGE_ACCEPT} hidden onChange={(e) => onFile(e.target.files?.[0])} />
    </div>
  )
}
