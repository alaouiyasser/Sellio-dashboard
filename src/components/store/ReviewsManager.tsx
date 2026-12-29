'use client'
// « Avis clients » (Lot C): the store's reviews. Customer reviews arrive « À valider » from the link of the
// delivery-day WhatsApp; the merchant publishes one only when its order is delivered (« Achat vérifié »), hides or
// refuses it. The merchant can also add reviews by hand (published at once, never marked verified), edit, hide,
// delete and reorder them (order on the product page).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ArrowDown, ArrowUp, BadgeCheck, Eye, EyeOff, ImagePlus, Loader2, Pencil, Plus, Star, Trash2, X, Ban } from 'lucide-react'
import { tx, intlLocale } from '@/lib/i18n'
import { storeApi, type Product } from '@/lib/store-api'
import { canPublish, type MerchantReview, type MerchantReviewInput, type ReviewStatus } from '@/lib/store-reviews'
import { btn, card, chip, h2, input, label, muted } from './ui'
import { IMAGE_ACCEPT } from '@/lib/image-file'

const TABS: Array<{ id: ReviewStatus; label: () => string }> = [
  { id: 'pending', label: () => tx('À valider') },
  { id: 'published', label: () => tx('Publiés') },
  { id: 'hidden', label: () => tx('Masqués') },
  { id: 'rejected', label: () => tx('Refusés') },
]
const STAR = '#f59e0b'
const today = () => new Date().toISOString().slice(0, 10)

function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span aria-label={tx('{0} sur 5', [value])} style={{ display: 'inline-flex', gap: 1 }}>
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={size} fill={n <= value ? STAR : 'none'} color={n <= value ? STAR : 'var(--text-tertiary)'} />)}
    </span>
  )
}

export default function ReviewsManager() {
  const [tab, setTab] = useState<ReviewStatus>('pending')
  const [productId, setProductId] = useState('')
  const [all, setAll] = useState<MerchantReview[] | null>(null)
  const [available, setAvailable] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [products, setProducts] = useState<Product[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [editing, setEditing] = useState<MerchantReview | 'new' | null>(null)

  const load = useCallback(async () => {
    try {
      const r = await storeApi.reviews()
      setAll(r.reviews); setAvailable(r.available !== false); setError(null)
    } catch (e) { setError((e as Error).message); setAll([]) }
  }, [])
  useEffect(() => {
    // load() sets state only after its request resolves (never synchronously)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
    storeApi.products().then(setProducts).catch(() => setProducts([]))
  }, [load])

  const names = useMemo(() => new Map(products.map((p) => [p.id, p.name])), [products])
  const counts = useMemo(() => Object.fromEntries(TABS.map((t) => [t.id, (all ?? []).filter((r) => r.status === t.id).length])), [all])
  const shown = useMemo(() => {
    const list = (all ?? []).filter((r) => r.status === tab && (!productId || r.product_id === productId))
    // Product chosen: its order on the page (position), else newest first.
    return productId ? [...list].sort((a, b) => a.position - b.position || b.review_date.localeCompare(a.review_date)) : list
  }, [all, tab, productId])

  const act = async (r: MerchantReview, b: MerchantReviewInput, ok: string) => {
    setBusy(r.id)
    try { await storeApi.updateReview(r.id, b); toast.success(ok); await load() }
    catch (e) { toast.error((e as Error).message) }
    finally { setBusy(null) }
  }
  const remove = async (r: MerchantReview) => {
    if (!confirm(tx('Supprimer définitivement cet avis ?'))) return
    setBusy(r.id)
    try { await storeApi.deleteReview(r.id); toast.success(tx('Avis supprimé')); await load() }
    catch (e) { toast.error((e as Error).message) }
    finally { setBusy(null) }
  }
  const move = async (i: number, d: -1 | 1) => {
    const ids = shown.map((r) => r.id)
    const j = i + d
    if (j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    setBusy(ids[j])
    try { await storeApi.reorderReviews(productId, ids); await load() }
    catch (e) { toast.error((e as Error).message) }
    finally { setBusy(null) }
  }

  if (!available) {
    return <div style={card}><p style={muted}>{tx('Les avis seront disponibles après la prochaine mise à jour de Sellio.')}</p></div>
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div style={{ ...card, display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <h2 style={h2}>{tx('Avis clients')}</h2>
            <p style={muted}>{tx('Vos clients reçoivent un lien d’avis le jour de la livraison. Leurs avis attendent votre validation : vous pouvez les publier une fois la commande livrée.')}</p>
          </div>
          <button type="button" style={btn('primary')} onClick={() => setEditing('new')}><Plus size={15} /> {tx('Ajouter un avis')}</button>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {TABS.map((t) => (
            <button key={t.id} type="button" style={chip(tab === t.id)} onClick={() => setTab(t.id)}>
              {t.label()} {counts[t.id] ? `(${counts[t.id]})` : ''}
            </button>
          ))}
          <select value={productId} onChange={(e) => setProductId(e.target.value)} style={{ ...input, width: 'auto', minWidth: 180, marginInlineStart: 'auto' }} aria-label={tx('Produit')}>
            <option value="">{tx('Tous les produits')}</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        {productId && tab === 'published' && shown.length > 1 && <p style={{ ...muted, fontSize: 12 }}>{tx('Utilisez les flèches pour choisir l’ordre des avis sur la page du produit.')}</p>}
      </div>

      {error && <div style={{ ...card, color: 'var(--destructive)' }}>{error}</div>}
      {all === null ? (
        <div style={{ ...card, display: 'grid', placeItems: 'center' }}><Loader2 className="animate-spin" /></div>
      ) : !shown.length ? (
        <div style={card}><p style={muted}>{tab === 'pending' ? tx('Aucun avis à valider.') : tx('Aucun avis ici.')}</p></div>
      ) : (
        shown.map((r, i) => {
          const publishable = canPublish(r)
          const disabled = busy === r.id
          return (
            <article key={r.id} style={{ ...card, display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <Stars value={r.rating} />
                <strong style={{ fontSize: 14 }}>{r.author_name}</strong>
                {r.city && <span style={{ ...muted, fontSize: 12 }}>{r.city}</span>}
                <span style={{ ...muted, fontSize: 12 }}>{new Date(`${r.review_date}T12:00:00Z`).toLocaleDateString(intlLocale())}</span>
                <span style={{ marginInlineStart: 'auto', fontSize: 11.5, fontWeight: 600, padding: '3px 8px', borderRadius: 999, background: 'var(--separator)', color: 'var(--text-muted)', display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                  {r.source === 'merchant' ? tx('Ajouté par vous') : r.verified ? <><BadgeCheck size={13} color="#15803d" /> {tx('Achat vérifié')}</> : tx('Client')}
                </span>
              </div>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-muted)' }}>{names.get(r.product_id) ?? tx('Produit supprimé')}</div>
              {r.body && <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, whiteSpace: 'pre-line', overflowWrap: 'anywhere', color: 'var(--text)' }}>{r.body}</p>}
              {r.photos.length > 0 && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {r.photos.map((u) => (
                    <a key={u} href={u} target="_blank" rel="noreferrer noopener">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={u} alt="" loading="lazy" style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }} />
                    </a>
                  ))}
                </div>
              )}
              {r.source === 'customer' && r.status === 'pending' && !publishable && (
                <p style={{ ...muted, fontSize: 12 }}>{tx('Commande pas encore livrée : vous pourrez publier cet avis après la livraison.')}</p>
              )}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                {r.status !== 'published' && r.status !== 'rejected' && (
                  <span title={publishable ? undefined : tx('Disponible quand la commande est livrée')} style={{ display: 'inline-flex' }}>
                    <button type="button" disabled={disabled || !publishable} style={btn('primary', disabled || !publishable)}
                      onClick={() => act(r, { status: 'published' }, tx('Avis publié'))}>
                      <Eye size={14} /> {tx('Publier')}
                    </button>
                  </span>
                )}
                {r.status === 'published' && (
                  <button type="button" disabled={disabled} style={btn('ghost', disabled)} onClick={() => act(r, { status: 'hidden' }, tx('Avis masqué'))}><EyeOff size={14} /> {tx('Masquer')}</button>
                )}
                {r.source === 'customer' && r.status === 'pending' && (
                  <button type="button" disabled={disabled} style={btn('ghost', disabled)} onClick={() => act(r, { status: 'rejected' }, tx('Avis refusé'))}><Ban size={14} /> {tx('Refuser')}</button>
                )}
                {r.source === 'merchant' && (
                  <button type="button" disabled={disabled} style={btn('ghost', disabled)} onClick={() => setEditing(r)}><Pencil size={14} /> {tx('Modifier')}</button>
                )}
                <button type="button" disabled={disabled} style={btn('danger', disabled)} onClick={() => remove(r)}><Trash2 size={14} /> {tx('Supprimer')}</button>
                {productId && tab === 'published' && shown.length > 1 && (
                  <span style={{ marginInlineStart: 'auto', display: 'inline-flex', gap: 6 }}>
                    <button type="button" aria-label={tx('Monter')} disabled={!!busy || i === 0} style={btn('ghost', !!busy || i === 0)} onClick={() => move(i, -1)}><ArrowUp size={14} /></button>
                    <button type="button" aria-label={tx('Descendre')} disabled={!!busy || i === shown.length - 1} style={btn('ghost', !!busy || i === shown.length - 1)} onClick={() => move(i, 1)}><ArrowDown size={14} /></button>
                  </span>
                )}
              </div>
            </article>
          )
        })
      )}

      {editing && (
        <ReviewDialog review={editing === 'new' ? null : editing} products={products} defaultProductId={productId}
          onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); await load() }} />
      )}
    </div>
  )
}

const MAX_PHOTOS = 4

function ReviewDialog({ review, products, defaultProductId, onClose, onSaved }: {
  review: MerchantReview | null; products: Product[]; defaultProductId: string; onClose: () => void; onSaved: () => void
}) {
  const [productId, setProductId] = useState(review?.product_id ?? defaultProductId ?? '')
  const [author, setAuthor] = useState(review?.author_name ?? '')
  const [city, setCity] = useState(review?.city ?? '')
  const [rating, setRating] = useState(review?.rating ?? 5)
  const [body, setBody] = useState(review?.body ?? '')
  const [date, setDate] = useState(review?.review_date ?? today())
  const [photos, setPhotos] = useState<string[]>(review?.photos ?? [])
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onClose])

  const upload = async (files: FileList | null) => {
    const list = Array.from(files ?? []).slice(0, MAX_PHOTOS - photos.length)
    if (!list.length) return
    setUploading(true)
    try { for (const f of list) { const u = await storeApi.uploadImage(f); setPhotos((p) => [...p, u].slice(0, MAX_PHOTOS)) } }
    catch (e) { toast.error((e as Error).message) }
    finally { setUploading(false) }
  }
  const save = async () => {
    if (!productId) return toast.error(tx('Choisissez un produit'))
    if (!author.trim()) return toast.error(tx('Indiquez le nom du client'))
    setSaving(true)
    const b: MerchantReviewInput = { authorName: author.trim(), city: city.trim() || null, rating, body: body.trim(), photos, reviewDate: date }
    try {
      if (review) await storeApi.updateReview(review.id, b)
      else await storeApi.createReview({ ...b, productId })
      toast.success(review ? tx('Avis modifié') : tx('Avis ajouté et publié'))
      onSaved()
    } catch (e) { toast.error((e as Error).message) }
    finally { setSaving(false) }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={review ? tx('Modifier l’avis') : tx('Ajouter un avis')} onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.45)', display: 'grid', placeItems: 'center', padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ ...card, width: '100%', maxWidth: 520, maxHeight: '92vh', overflowY: 'auto', display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h2 style={h2}>{review ? tx('Modifier l’avis') : tx('Ajouter un avis')}</h2>
          <button type="button" aria-label={tx('Fermer')} onClick={onClose} style={{ ...btn('ghost'), padding: 8 }}><X size={16} /></button>
        </div>
        <div>
          <span style={label}>{tx('Produit')} *</span>
          <select value={productId} onChange={(e) => setProductId(e.target.value)} disabled={!!review} style={input}>
            <option value="" disabled>{tx('Choisissez un produit')}</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)' }}>
          <div><span style={label}>{tx('Nom du client')} *</span><input value={author} maxLength={60} onChange={(e) => setAuthor(e.target.value)} style={input} /></div>
          <div><span style={label}>{tx('Ville')}</span><input value={city} maxLength={60} onChange={(e) => setCity(e.target.value)} style={input} /></div>
        </div>
        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', alignItems: 'end' }}>
          <div>
            <span style={label}>{tx('Note')}</span>
            <div role="radiogroup" aria-label={tx('Note')} style={{ display: 'flex', gap: 2 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={tx('{0} sur 5', [n])} onClick={() => setRating(n)}
                  style={{ padding: 2, border: 'none', background: 'none', cursor: 'pointer' }}>
                  <Star size={24} fill={n <= rating ? STAR : 'none'} color={n <= rating ? STAR : 'var(--text-tertiary)'} />
                </button>
              ))}
            </div>
          </div>
          <div><span style={label}>{tx('Date')}</span><input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} style={input} /></div>
        </div>
        <div>
          <span style={label}>{tx('Avis')}</span>
          <textarea value={body} maxLength={1500} rows={4} onChange={(e) => setBody(e.target.value)} style={{ ...input, resize: 'vertical' }} />
        </div>
        <div>
          <span style={label}>{tx('Photos ({0} au maximum)', [MAX_PHOTOS])}</span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {photos.map((u) => (
              <div key={u} style={{ position: 'relative' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={u} alt="" style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 8 }} />
                <button type="button" aria-label={tx('Retirer la photo')} onClick={() => setPhotos((p) => p.filter((x) => x !== u))}
                  style={{ position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 999, border: 'none', background: '#111', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer' }}><X size={12} /></button>
              </div>
            ))}
            {photos.length < MAX_PHOTOS && (
              <label style={{ width: 64, height: 64, borderRadius: 8, border: '1.5px dashed var(--border)', display: 'grid', placeItems: 'center', cursor: 'pointer' }}>
                {uploading ? <Loader2 size={18} className="animate-spin" /> : <ImagePlus size={18} />}
                <input type="file" accept={IMAGE_ACCEPT} multiple hidden onChange={(e) => { void upload(e.target.files); e.target.value = '' }} />
              </label>
            )}
          </div>
        </div>
        <p style={{ ...muted, fontSize: 12 }}>{tx('Les avis ajoutés par vous sont publiés tout de suite, sans le badge « Achat vérifié ».')}</p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" style={btn('ghost')} onClick={onClose}>{tx('Annuler')}</button>
          <button type="button" style={btn('primary', saving || uploading)} disabled={saving || uploading} onClick={save}>
            {saving && <Loader2 size={14} className="animate-spin" />} {tx('Enregistrer')}
          </button>
        </div>
      </div>
    </div>
  )
}
