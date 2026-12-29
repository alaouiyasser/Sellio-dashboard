'use client'
// The home banners (lib/store-banners.ts) at the top of a boutique: the merchant's photos, full width, one after the
// other. A finger swipes them, the dots and arrows choose one, they move on by themselves every few seconds while
// the slider is in view and nobody touches it. Nothing moves by itself with « reduce motion ». The first photo is the
// page's main image (fetched first).
import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { SLIDE_MS, bannerHref, type Banner } from '@/lib/store-banners'
import StoreImg from './StoreImg'
import { btnStyle, type Look } from './kit'
import { EditText, useStoreEdit } from './edit'

export default function HeroSlider({ l, banners, categoryIds, productSlugs }: {
  l: Look; banners: Banner[]; categoryIds: ReadonlySet<string>; productSlugs: ReadonlySet<string>
}) {
  const track = useRef<HTMLDivElement>(null)
  const slides = useRef<Array<HTMLDivElement | null>>([])
  const [active, setActive] = useState(0)
  const [visible, setVisible] = useState(false)
  const [held, setHeld] = useState(false)
  // The dashboard's editor: the slides stay still while the merchant writes on them.
  const editing = useStoreEdit() !== null
  const many = banners.length > 1

  // Which slide is in view (swipe, arrows, dots or the timer).
  useEffect(() => {
    const root = track.current
    if (!root || !many) return
    const io = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting && e.intersectionRatio >= 0.6) setActive(Number((e.target as HTMLElement).dataset.i))
    }, { root, threshold: [0.6] })
    slides.current.forEach((s) => s && io.observe(s))
    return () => io.disconnect()
  }, [many, banners.length])
  // In view on the page: the timer runs only then (and never scrolls the page itself).
  useEffect(() => {
    const el = track.current
    if (!el || !many) return
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.5 })
    io.observe(el)
    return () => io.disconnect()
  }, [many])
  const go = (i: number) => slides.current[(i + banners.length) % banners.length]?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' })
  useEffect(() => {
    if (!many || !visible || held || editing || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const t = window.setTimeout(() => go(active + 1), SLIDE_MS)
    return () => window.clearTimeout(t)
    // go only reads refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, many, visible, held, editing])

  const rtl = l.dir === 'rtl'
  const arrow = (side: 'prev' | 'next') => (
    <button type="button" className="sf-slider-arrow" aria-label={side === 'prev' ? l.tr('Bannière précédente') : l.tr('Bannière suivante')}
      onClick={() => go(side === 'prev' ? active - 1 : active + 1)}
      style={{ position: 'absolute', top: '50%', [side === 'prev' ? 'insetInlineStart' : 'insetInlineEnd']: 14, transform: 'translateY(-50%)', width: 42, height: 42, borderRadius: 999, border: 'none', background: 'rgba(255,255,255,.9)', color: '#111', cursor: 'pointer', placeItems: 'center', boxShadow: '0 4px 14px rgba(0,0,0,.18)', zIndex: 2 }}>
      {(side === 'prev') !== rtl ? <ChevronLeft size={22} /> : <ChevronRight size={22} />}
    </button>
  )
  return (
    <section aria-roledescription="carousel" aria-label={l.tr('Bannières')} style={{ position: 'relative' }}
      onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onTouchStart={() => setHeld(true)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <div ref={track} className="sf-slider" style={{ display: 'flex', overflowX: many ? 'auto' : 'hidden', scrollSnapType: 'x mandatory', scrollbarWidth: 'none' }}>
        {banners.map((b, i) => {
          const href = bannerHref(l.base, b, categoryIds, productSlugs)
          // In the editor every slide shows its 3 texts (empty ones as a faded hint), to be written in place.
          const words = editing || !!(b.title || b.text || b.cta)
          return (
            <div key={i} ref={(el) => { slides.current[i] = el }} data-i={i} role="group" aria-roledescription="slide" aria-label={l.tr('Bannière {0} sur {1}', [i + 1, banners.length])}
              style={{ position: 'relative', flex: '0 0 100%', scrollSnapAlign: 'start', minHeight: 'clamp(340px, 62vh, 620px)', display: 'flex', alignItems: 'flex-end', overflow: 'hidden', background: l.c.secondary, color: '#fff' }}>
              <StoreImg src={b.image_url} alt={b.title} spot="hero" priority={i === 0} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
              {words && <div aria-hidden style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,0,0,0) 30%, rgba(0,0,0,.62) 100%)' }} />}
              {!words && <a href={href} aria-label={l.tr('Voir')} style={{ position: 'absolute', inset: 0 }} />}
              {words && (
                <div className="sf-wrap" style={{ position: 'relative', width: '100%', padding: '0 20px 54px', textShadow: '0 2px 14px rgba(0,0,0,.35)',
                  textAlign: l.theme === 'elegance' ? 'center' : 'start' }}>
                  {(b.title || editing) && <h2 data-sf-slide="" style={{ margin: '0 0 10px', fontSize: 'clamp(28px, 6vw, 54px)', lineHeight: 1.05, fontWeight: l.theme === 'elegance' ? 400 : 900,
                    fontStyle: l.theme === 'elegance' && l.lang !== 'ar' ? 'italic' : 'normal', textTransform: l.theme === 'impact' ? 'uppercase' : 'none', maxWidth: 720, marginInline: l.theme === 'elegance' ? 'auto' : undefined }}><EditText k={`banner:${i}:title`} value={b.title} placeholder="Titre de la bannière" max={80} /></h2>}
                  {(b.text || editing) && <p data-sf-slide="" style={{ margin: '0 0 20px', fontSize: 'clamp(15px, 2.2vw, 19px)', opacity: 0.92, maxWidth: 560, marginInline: l.theme === 'elegance' ? 'auto' : undefined }}><EditText k={`banner:${i}:text`} value={b.text} placeholder="Une phrase sous le titre" max={120} /></p>}
                  <a href={href} data-sf-btn="" data-sf-slide="" style={btnStyle(l, { textShadow: 'none' })}><EditText k={`banner:${i}:cta`} value={b.cta || l.tr('Découvrir')} placeholder="Texte du bouton" max={30} /></a>
                </div>
              )}
            </div>
          )
        })}
      </div>
      {many && <>{arrow('prev')}{arrow('next')}</>}
      {many && (
        <div style={{ position: 'absolute', insetInline: 0, bottom: 18, display: 'flex', justifyContent: 'center', gap: 8, zIndex: 2 }}>
          {banners.map((_, i) => (
            <button key={i} type="button" onClick={() => go(i)} aria-label={l.tr('Bannière {0} sur {1}', [i + 1, banners.length])} aria-current={i === active}
              style={{ width: i === active ? 26 : 8, height: 8, borderRadius: 999, border: 'none', padding: 0, cursor: 'pointer', background: i === active ? '#fff' : 'rgba(255,255,255,.55)', transition: 'width .3s ease, background .3s ease' }} />
          ))}
        </div>
      )}
    </section>
  )
}
