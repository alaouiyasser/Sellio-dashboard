'use client'
// Reviews on the store (Lot C): the product's average + list with photos (lightbox), the « Avis clients » home
// section, and the stars + count of product cards. Only published reviews ever reach the page (API).
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { BadgeCheck, ChevronLeft, ChevronRight, X } from 'lucide-react'
import Stars from './Stars'
import { Block, productHref, type Look } from './kit'
import { fmtRating, fmtReviewDate, ratingOf, reviewsCountLabel, type HomeReview, type PublicReview } from '@/lib/store-reviews'

const PAGE = 6

/** "4,5 (12 avis)" next to a product's name or on its card. Nothing without a review. */
export function RatingLine({ rating, size = 14, href }: { rating: unknown; size?: number; href?: string }) {
  const r = ratingOf(rating)
  if (!r) return null
  const inner = (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: size - 1, lineHeight: 1 }}>
      <Stars value={r.avg} size={size} />
      <span style={{ fontWeight: 600 }}>{fmtRating(r.avg)}</span>
      <span style={{ opacity: 0.7 }}>({reviewsCountLabel(r.count)})</span>
    </span>
  )
  return href ? <a href={href} style={{ color: 'inherit', textDecoration: 'none' }}>{inner}</a> : inner
}

function ReviewCard({ l, r, onPhoto, product }: { l: Look; r: PublicReview; onPhoto: (photos: string[], i: number) => void; product?: { name: string; slug: string } }) {
  return (
    <article style={{ border: `1px solid ${l.s.text}1f`, borderRadius: Math.max(l.t.radius, 8), padding: 16, display: 'grid', gap: 8, background: l.c.background, color: l.s.text, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <Stars value={r.rating} size={15} />
        <span style={{ fontSize: 12, opacity: 0.65 }}>{fmtReviewDate(r.review_date)}</span>
      </div>
      {product && <Link href={productHref(l, product)} style={{ fontSize: 13, fontWeight: 700, color: 'inherit' }}>{product.name}</Link>}
      {r.body && <p style={{ margin: 0, lineHeight: 1.6, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{r.body}</p>}
      {r.photos.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {r.photos.map((u, i) => (
            <button key={u} type="button" onClick={() => onPhoto(r.photos, i)} aria-label={`Voir la photo ${i + 1} de l’avis`}
              style={{ padding: 0, border: 'none', background: 'none', cursor: 'zoom-in', borderRadius: 6, overflow: 'hidden', width: 64, height: 64 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u} alt="" loading="lazy" decoding="async" style={{ width: 64, height: 64, objectFit: 'cover', display: 'block' }} />
            </button>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 13 }}>
        <strong>{r.author_name}</strong>
        {r.city && <span style={{ opacity: 0.7 }}>{r.city}</span>}
        {r.verified && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#15803d', fontWeight: 600, fontSize: 12 }}>
            <BadgeCheck size={14} aria-hidden="true" /> Achat vérifié
          </span>
        )}
      </div>
    </article>
  )
}

/** Full-screen photo viewer: arrows / swipe-free buttons, Escape closes, focus stays inside. */
export function Lightbox({ photos, index, onClose }: { photos: string[]; index: number; onClose: () => void }) {
  const [i, setI] = useState(index)
  const go = useCallback((d: number) => setI((x) => (x + d + photos.length) % photos.length), [photos.length])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', key)
    return () => { window.removeEventListener('keydown', key); document.body.style.overflow = prev }
  }, [go, onClose])
  const btn = { position: 'absolute' as const, background: 'rgba(0,0,0,0.55)', color: '#fff', border: 'none', borderRadius: 999, width: 44, height: 44, display: 'grid', placeItems: 'center', cursor: 'pointer' }
  return (
    <div role="dialog" aria-modal="true" aria-label="Photo de l’avis" onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(0,0,0,0.9)', display: 'grid', placeItems: 'center', padding: 16 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photos[i]} alt="" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '100%', maxHeight: '85vh', objectFit: 'contain', borderRadius: 8 }} />
      <button type="button" autoFocus aria-label="Fermer" onClick={onClose} style={{ ...btn, top: 14, right: 14 }}><X size={22} /></button>
      {photos.length > 1 && (
        <>
          <button type="button" aria-label="Photo précédente" onClick={(e) => { e.stopPropagation(); go(-1) }} style={{ ...btn, left: 10, top: '50%', transform: 'translateY(-50%)' }}><ChevronLeft size={24} /></button>
          <button type="button" aria-label="Photo suivante" onClick={(e) => { e.stopPropagation(); go(1) }} style={{ ...btn, right: 10, top: '50%', transform: 'translateY(-50%)' }}><ChevronRight size={24} /></button>
          <div style={{ position: 'absolute', bottom: 18, left: 0, right: 0, textAlign: 'center', color: '#fff', fontSize: 13 }}>{i + 1} / {photos.length}</div>
        </>
      )}
    </div>
  )
}

function useLightbox() {
  const [box, setBox] = useState<{ photos: string[]; i: number } | null>(null)
  const open = (photos: string[], i: number) => setBox({ photos, i })
  const node = box && <Lightbox photos={box.photos} index={box.i} onClose={() => setBox(null)} />
  return { open, node }
}

/** Product page: average, distribution and the list (6 at a time). Nothing when the product has no review. */
export function ProductReviews({ l, rating, reviews }: { l: Look; rating: unknown; reviews: PublicReview[] | undefined }) {
  const r = ratingOf(rating)
  const list = reviews ?? []
  const [shown, setShown] = useState(PAGE)
  const box = useLightbox()
  if (!r || !list.length) return null
  const dist = [5, 4, 3, 2, 1].map((n) => ({ n, c: list.filter((x) => x.rating === n).length }))
  return (
    <Block l={l} id="avis" title="Avis clients">
      <div className="sf-reviews">
        <div style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <span style={{ fontSize: 40, fontWeight: 800, lineHeight: 1 }}>{fmtRating(r.avg)}</span>
            <span style={{ opacity: 0.7 }}>sur 5</span>
          </div>
          <Stars value={r.avg} size={20} />
          <div style={{ fontSize: 14, opacity: 0.75 }}>{reviewsCountLabel(r.count)}</div>
          <div style={{ display: 'grid', gap: 4, marginTop: 4 }}>
            {dist.map(({ n, c }) => (
              <div key={n} style={{ display: 'grid', gridTemplateColumns: '14px 1fr 28px', alignItems: 'center', gap: 8, fontSize: 12 }}>
                <span>{n}</span>
                <span style={{ height: 6, borderRadius: 3, background: `${l.s.text}1a`, overflow: 'hidden' }}>
                  <span style={{ display: 'block', height: '100%', width: `${list.length ? (c / list.length) * 100 : 0}%`, background: '#f59e0b' }} />
                </span>
                <span style={{ opacity: 0.7, textAlign: 'right' }}>{c}</span>
              </div>
            ))}
          </div>
        </div>
        <div style={{ display: 'grid', gap: 12, minWidth: 0 }}>
          {list.slice(0, shown).map((x) => <ReviewCard key={x.id} l={l} r={x} onPhoto={box.open} />)}
          {shown < list.length && (
            <button type="button" onClick={() => setShown((n) => n + PAGE)}
              style={{ font: 'inherit', fontWeight: 600, cursor: 'pointer', padding: '10px 16px', borderRadius: Math.max(l.t.radius, 6), border: `1.5px solid ${l.s.text}33`, background: 'transparent', color: 'inherit', justifySelf: 'start' }}>
              Voir plus d’avis
            </button>
          )}
        </div>
      </div>
      {box.node}
    </Block>
  )
}

/** « Avis clients » section of the home page (stores.sections.reviews). Nothing without published reviews. */
export function HomeReviews({ l, reviews }: { l: Look; reviews: HomeReview[] | undefined }) {
  const box = useLightbox()
  if (!reviews?.length) return null
  return (
    <Block l={l} id="avis-clients" title="Avis clients" tinted>
      <div className="sf-review-grid">
        {reviews.map((r) => <ReviewCard key={r.id} l={l} r={r} onPhoto={box.open} product={r.product} />)}
      </div>
      {box.node}
    </Block>
  )
}
