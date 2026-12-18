'use client'
// Customer review page (Lot C): <slug>.sellioagency.store/avis/<token>, the link of the delivery-day WhatsApp.
// No login: the token is the key. In the buyer's language (FR / EN / AR, l.tr), mobile first. Loaded from the browser (same-origin /storefront-api
// rewrite) so the API's per-IP limits see the buyer's own IP. Reviews are saved 'pending': the merchant publishes them.
import { useEffect, useRef, useState } from 'react'
import { Camera, CheckCircle2, Loader2, X } from 'lucide-react'
import { API_BASE } from '@/lib/auth-client'
import { compressImage } from '@/lib/store-api'
import { REVIEW_PHOTOS_MAX, REVIEW_TEXT_MAX, looksLikeSpam, type ReviewPageData } from '@/lib/store-reviews'
import { Block, btnStyle, homeHref, lookOf, type Look } from './kit'
import type { PublicStore } from '@/lib/storefront'
import { STAR_COLOR } from './Stars'
import { useStoreLang } from './lang'
import { fill } from '@/lib/store-i18n'

const url = (slug: string, token: string, path = '') =>
  `${API_BASE ? `${API_BASE}/s` : '/storefront-api'}/${encodeURIComponent(slug)}/avis/${encodeURIComponent(token)}${path}`

interface Draft { on: boolean; rating: number; body: string; photos: string[]; uploading: number }
const empty = (): Draft => ({ on: false, rating: 0, body: '', photos: [], uploading: 0 })
/** French keys, shown through l.tr(). */
const LABELS = ['', 'Décevant', 'Moyen', 'Bien', 'Très bien', 'Excellent']

export default function ReviewForm({ store, base, token }: { store: PublicStore; base: string; token: string }) {
  const l = lookOf(store, base, useStoreLang().lang)
  const slug = store.slug
  const [data, setData] = useState<ReviewPageData | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [author, setAuthor] = useState('')
  const [city, setCity] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState(false)

  useEffect(() => {
    let alive = true
    fetch(url(slug, token), { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json().catch(() => null)
        if (!alive) return
        if (r.status === 404) return setLoadError('Ce lien n’est pas valide. Vérifiez le lien reçu sur WhatsApp.')
        if (!r.ok || !d?.ok) return setLoadError(d?.message || 'Page indisponible, réessayez dans un instant.')
        setData(d)
        setAuthor(d.prefill?.authorName ?? '')
        setCity(d.prefill?.city ?? '')
        const open = (d.items as ReviewPageData['items']).filter((i) => !i.reviewed)
        setDrafts(Object.fromEntries(open.map((i) => [i.productId, { ...empty(), on: open.length === 1 }])))
      })
      .catch(() => alive && setLoadError('Page indisponible, vérifiez votre connexion.'))
    return () => { alive = false }
  }, [slug, token])

  /** Patch of one product's draft; a function patch reads the latest draft (uploads finishing one after another). */
  const set = (id: string, patch: Partial<Draft> | ((d: Draft) => Partial<Draft>)) =>
    setDrafts((x) => ({ ...x, [id]: { ...x[id], ...(typeof patch === 'function' ? patch(x[id]) : patch) } }))

  // Messages are kept in French (the API's wording) and shown in the buyer's language (l.api).
  if (loadError) return <Message l={l} title={l.tr('Lien invalide')} text={l.api(loadError)} />
  if (!data) return <Block l={l} narrow><div style={{ display: 'grid', placeItems: 'center', padding: 60 }}><Loader2 className="animate-spin" aria-label={l.tr('Chargement')} /></div></Block>
  if (data.state !== 'open') return <Message l={l} title={l.tr('Avis indisponible')} text={l.api(data.message ?? '')} />
  if (done) return <Message l={l} ok title={l.tr('Merci pour votre avis')} text={l.tr('Votre avis a bien été envoyé à {0}. Il sera publié après vérification.', [data.storeName])} />

  const open = data.items.filter((i) => !i.reviewed)
  if (!open.length) return <Message l={l} ok title={l.tr('Merci')} text={l.tr('Vous avez déjà donné votre avis sur les produits de cette commande.')} />
  const chosen = open.filter((i) => drafts[i.productId]?.on)
  const busy = Object.values(drafts).some((d) => d.uploading > 0)

  const submit = async () => {
    setError(null)
    if (author.trim().length < 2) return setError('Indiquez votre prénom.')
    if (!chosen.length) return setError('Choisissez au moins un produit.')
    for (const i of chosen) {
      const d = drafts[i.productId]
      if (!d.rating) return setError(fill('Choisissez une note pour « {0} ».', [i.name]))
      if (looksLikeSpam(d.body)) return setError('Votre avis ne doit pas contenir de lien ni de numéro de téléphone.')
    }
    setSending(true)
    try {
      const r = await fetch(url(slug, token), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ authorName: author.trim(), city: city.trim(), reviews: chosen.map((i) => ({ productId: i.productId, rating: drafts[i.productId].rating, body: drafts[i.productId].body.trim(), photos: drafts[i.productId].photos })) }),
      })
      const d = await r.json().catch(() => null)
      if (!r.ok || !d?.ok) setError(d?.message || 'Envoi impossible, réessayez.')
      else { setDone(true); window.scrollTo({ top: 0, behavior: 'smooth' }) }
    } catch { setError('Envoi impossible, vérifiez votre connexion.') } finally { setSending(false) }
  }

  return (
    <Block l={l} narrow>
      <h1 style={{ fontSize: 24, fontWeight: 800, lineHeight: 1.25, margin: '0 0 6px' }}>{l.tr('Votre avis sur votre commande')}</h1>
      <p style={{ margin: '0 0 22px', opacity: 0.75, lineHeight: 1.5 }}>{l.tr('{0} vous remercie. Votre avis aide les autres clients à choisir.', [data.storeName])}</p>

      <div style={{ display: 'grid', gap: 14 }}>
        {open.map((i) => {
          const d = drafts[i.productId] ?? empty()
          return (
            <section key={i.productId} style={{ border: `1.5px solid ${d.on ? l.s.accentUi : `${l.s.text}22`}`, borderRadius: Math.max(l.t.radius, 10), padding: 14 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }}>
                <input type="checkbox" checked={d.on} onChange={(e) => set(i.productId, { on: e.target.checked })} style={{ width: 20, height: 20, accentColor: l.s.accentUi, flexShrink: 0 }} />
                {i.image
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={i.image} alt="" style={{ width: 52, height: 52, objectFit: 'cover', borderRadius: 8, flexShrink: 0 }} />
                  : <span style={{ width: 52, height: 52, borderRadius: 8, background: `${l.s.text}11`, flexShrink: 0 }} />}
                <span style={{ fontWeight: 700, lineHeight: 1.3, overflowWrap: 'anywhere' }}>{i.name}</span>
              </label>
              {d.on && (
                <div style={{ display: 'grid', gap: 12, marginTop: 14 }}>
                  <StarPicker l={l} value={d.rating} onChange={(rating) => set(i.productId, { rating })} />
                  <div>
                    <label htmlFor={`b-${i.productId}`} style={{ fontWeight: 600, fontSize: 14, display: 'block', marginBottom: 6 }}>{l.tr('Votre avis (facultatif)')}</label>
                    <textarea id={`b-${i.productId}`} className="sf-input" rows={4} maxLength={REVIEW_TEXT_MAX} value={d.body}
                      onChange={(e) => set(i.productId, { body: e.target.value })} placeholder={l.tr('Qualité, taille, livraison…')} style={{ resize: 'vertical' }} />
                    <div style={{ fontSize: 12, opacity: 0.6, textAlign: 'end', marginTop: 4 }}><span dir="ltr">{d.body.length} / {REVIEW_TEXT_MAX}</span></div>
                  </div>
                  <Photos l={l} slug={slug} token={token} draft={d} onChange={(patch) => set(i.productId, patch)} onError={setError} />
                </div>
              )}
            </section>
          )
        })}
      </div>

      <div style={{ display: 'grid', gap: 12, marginTop: 20, gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)' }}>
        <div>
          <label htmlFor="rv-author" style={{ fontWeight: 600, fontSize: 14, display: 'block', marginBottom: 6 }}>{l.tr('Prénom affiché')}</label>
          <input id="rv-author" className="sf-input" maxLength={60} value={author} onChange={(e) => setAuthor(e.target.value)} autoComplete="given-name" />
        </div>
        <div>
          <label htmlFor="rv-city" style={{ fontWeight: 600, fontSize: 14, display: 'block', marginBottom: 6 }}>{l.tr('Ville (facultatif)')}</label>
          <input id="rv-city" className="sf-input" maxLength={60} value={city} onChange={(e) => setCity(e.target.value)} autoComplete="address-level2" />
        </div>
      </div>
      <p style={{ fontSize: 12, opacity: 0.6, margin: '8px 0 0' }}>{l.tr('Seuls ce prénom et cette ville seront visibles, jamais votre numéro.')}</p>

      {error && <div role="alert" style={{ marginTop: 16, color: '#dc2626', fontWeight: 600, fontSize: 14 }}>{l.api(error)}</div>}
      <button type="button" onClick={submit} disabled={sending || busy} style={btnStyle(l, { width: '100%', marginTop: 18 })}>
        {sending ? <Loader2 size={18} className="animate-spin" /> : null} {l.tr('Envoyer mon avis')}
      </button>
    </Block>
  )
}

function StarPicker({ l, value, onChange }: { l: Look; value: number; onChange: (n: number) => void }) {
  return (
    <div>
      <div role="radiogroup" aria-label={l.tr('Note')} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={l.tr('{0} sur 5', [n])} onClick={() => onChange(n)}
            style={{ padding: 4, border: 'none', background: 'none', cursor: 'pointer', lineHeight: 0 }}>
            <svg width={34} height={34} viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.2 6.6L12 17.4l-5.8 3.2 1.2-6.6-4.9-4.6 6.6-.8z" fill={n <= value ? STAR_COLOR : '#d4d4d8'} />
            </svg>
          </button>
        ))}
        <span style={{ marginInlineStart: 8, fontSize: 14, fontWeight: 600, minWidth: 70 }}>{LABELS[value] ? l.tr(LABELS[value]) : ''}</span>
      </div>
    </div>
  )
}

function Photos({ l, slug, token, draft, onChange, onError }: {
  l: Look; slug: string; token: string; draft: Draft; onChange: (p: Partial<Draft> | ((d: Draft) => Partial<Draft>)) => void; onError: (e: string | null) => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  const room = REVIEW_PHOTOS_MAX - draft.photos.length - draft.uploading
  const pick = async (files: FileList | null) => {
    const list = Array.from(files ?? []).slice(0, Math.max(0, room))
    if (!list.length) return
    onError(null)
    onChange((d) => ({ uploading: d.uploading + list.length }))
    for (const f of list) {
      try {
        if (!/^image\//.test(f.type) && !/\.(heic|heif)$/i.test(f.name)) throw new Error('Choisissez une photo (JPG, PNG, WebP ou HEIC).')
        // Compressed in the browser when it can (≤ 1 MB); the API re-encodes every photo anyway.
        const blob = await compressImage(f).catch(() => f)
        const fd = new FormData()
        fd.append('file', blob, 'photo')
        const r = await fetch(url(slug, token, '/photos'), { method: 'POST', body: fd })
        const d = await r.json().catch(() => null)
        if (!r.ok || !d?.url) throw new Error(d?.message || 'Photo non envoyée, réessayez.')
        const added = String(d.url)
        onChange((x) => ({ photos: [...x.photos, added].slice(0, REVIEW_PHOTOS_MAX) }))
      } catch (e) {
        onError(e instanceof Error ? e.message : 'Photo non envoyée, réessayez.')
      } finally {
        onChange((x) => ({ uploading: Math.max(0, x.uploading - 1) }))
      }
    }
  }
  return (
    <div>
      <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>{l.tr('Photos (facultatif, {0} au maximum)', [REVIEW_PHOTOS_MAX])}</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {draft.photos.map((u) => (
          <div key={u} style={{ position: 'relative', width: 72, height: 72 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={u} alt="" style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 8 }} />
            <button type="button" aria-label={l.tr('Retirer la photo')} onClick={() => onChange({ photos: draft.photos.filter((x) => x !== u) })}
              style={{ position: 'absolute', top: -8, insetInlineEnd: -8, width: 26, height: 26, borderRadius: 999, border: 'none', background: '#111', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer' }}>
              <X size={14} />
            </button>
          </div>
        ))}
        {Array.from({ length: draft.uploading }).map((_, i) => (
          <div key={`u${i}`} style={{ width: 72, height: 72, borderRadius: 8, background: `${l.s.text}11`, display: 'grid', placeItems: 'center' }}><Loader2 size={18} className="animate-spin" /></div>
        ))}
        {room > 0 && (
          <button type="button" onClick={() => ref.current?.click()}
            style={{ width: 72, height: 72, borderRadius: 8, border: `1.5px dashed ${l.s.text}55`, background: 'transparent', color: 'inherit', cursor: 'pointer', display: 'grid', placeItems: 'center', gap: 2, fontSize: 11 }}>
            <Camera size={20} /> {l.tr('Ajouter')}
          </button>
        )}
      </div>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple hidden onChange={(e) => { void pick(e.target.files); e.target.value = '' }} />
    </div>
  )
}

function Message({ l, title, text, ok }: { l: Look; title: string; text: string; ok?: boolean }) {
  return (
    <Block l={l} narrow>
      <div style={{ textAlign: 'center', padding: '30px 0', display: 'grid', gap: 12, justifyItems: 'center' }}>
        {ok && <CheckCircle2 size={44} color="#16a34a" aria-hidden="true" />}
        <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>{title}</h1>
        <p style={{ margin: 0, lineHeight: 1.6, opacity: 0.8, maxWidth: 460 }}>{text}</p>
        <a href={homeHref(l)} data-sf-btn="" style={btnStyle(l, { marginTop: 8 })}>{l.tr('Voir la boutique')}</a>
      </div>
    </Block>
  )
}
