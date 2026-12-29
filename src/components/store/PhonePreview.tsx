'use client'
import type { Banner } from '@/lib/store-banners'
import { useEffect, useRef } from 'react'
// Live phone preview of the store while the merchant fills the wizard. It only shows what the
// merchant entered (no invented products, reviews or counters): empty parts show a placeholder.
import { Banknote, ChevronDown, CircleCheck, House, ImageIcon, Loader2, MapPin, MessageCircle, Plus, Ruler, Search, ShoppingBag, Sparkles, Truck } from 'lucide-react'
import { fontCss, type Category, type Colors, type Product, type SiteType, type StoreProfile, type ThemeId } from '@/lib/store-api'
import { BLOCK_TITLES, benefitItems, howToUseTips, sizeGuideHelp, sizeGuideIntro, type BenefitKey } from '@/lib/store-blocks'
import { featuredProducts, isSizeOption, newArrivals } from '@/lib/storefront'
import { tx } from '@/lib/i18n'
import { THEME, readable } from '@/lib/store-theme'
import { onColor, resolveColors } from '@/lib/store-contrast'
import { priceView } from '@/lib/store-price'
import { HERO_DEFAULT, heroImageOf, heroOverlay, type Hero } from '@/lib/store-hero'
import type { Announcement } from '@/lib/store-extras'
import { IMAGE_DISPLAY_DEFAULT, photoFrame, type ImageDisplay, type PhotoSpot } from '@/lib/store-photos'
import { announcementBand } from '@/components/storefront/kit'

export { readable }

export interface PreviewData {
  name: string; logoUrl: string | null; siteType: SiteType; theme: ThemeId; colors: Colors; font: string | null
  city: string; deliveryText: string; returnText: string; sections: Record<string, boolean>; whatsapp: string
  /** Niche: picks the wording of the generic blocks (size guide, how to use), as on the public store. */
  profile?: StoreProfile
  /** Boutique hero: background image + overlay (stores.hero). Absent = the default (dark, 35 %, first product photo). */
  hero?: Hero
  /** Announcement bar above the header (stores.announcement), as on the public store (kit.tsx AnnouncementBar). */
  announcement?: Announcement
  /** How product photos are framed (stores.image_display). Absent = the default (theme frame, whole photo). */
  imageDisplay?: ImageDisplay
  /** Home slides (stores.banners): the first one takes the hero's place, as on the public store (HeroSlider). */
  banners?: Banner[]
}

/** Edit mode of the « Vos catégories » row (categories step): tiles are buttons, a + tile adds one,
 *  and the niche examples show (faded) with « Utiliser ces catégories » while there are none. */
export interface CategoryEdit {
  selectedId: string | null; adding: boolean; busy: boolean
  /** Names of the niche examples (already in the dashboard language), or [] when the niche has none. */
  examples: string[]
  onSelect: (id: string) => void; onAdd: () => void; onUseExamples: () => void
}

const fmt = (n: number) => `${Math.round(Number(n) || 0)} DH`
const BENEFIT_ICON: Record<BenefitKey, typeof Banknote> = { cod: Banknote, whatsapp: CircleCheck, delivery: House }

/** The part of the store the merchant is editing: the phone scrolls to it and outlines it.
 *  `id` is a data-pv value below ('top' = the header); `n` changes on every edit, so a second
 *  click on the same field scrolls again. */
export interface PreviewFocus { id: string; n: number }

/** Scrolls the phone's screen to the block being edited and outlines it for a moment. Missing block
 *  (section off, nothing to show yet) = nothing moves. */
function useScrollToFocus(focus: PreviewFocus | null | undefined) {
  const screen = useRef<HTMLDivElement>(null)
  const phone = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = screen.current
    if (!focus || !box) return
    if (focus.id === 'top') { box.scrollTo({ top: 0, behavior: 'smooth' }); return }
    const el = phone.current?.querySelector<HTMLElement>(`[data-pv="${focus.id}"]`)
    if (!el) return
    // Inside the scrolling screen: bring it near the top. The WhatsApp button floats over the screen: only outline it.
    if (box.contains(el)) box.scrollTo({ top: Math.max(0, el.offsetTop - 8), behavior: 'smooth' })
    el.classList.remove('pv-focus')
    void el.offsetWidth // restart the outline animation
    el.classList.add('pv-focus')
    const t = setTimeout(() => el.classList.remove('pv-focus'), 1600)
    return () => clearTimeout(t)
  }, [focus])
  return { screen, phone }
}

export default function PhonePreview({ d: data, products, categories, edit, focus }: { d: PreviewData; products: Product[]; categories: Category[]; edit?: CategoryEdit; focus?: PreviewFocus | null }) {
  const { screen, phone } = useScrollToFocus(focus)
  // « Conversion » is drawn with the Essentiel look (as on the public store, lib/storefront.ts themeOf), with its own
  // bolder buttons and a « Commander » button on each product card.
  const conversion = data.theme === 'conversion'
  const d: PreviewData = conversion ? { ...data, theme: 'essentiel' } : data
  const c = d.colors
  // The colours to write with, guarded for contrast exactly as on the public store (components/storefront/kit.tsx).
  const s = resolveColors(c)
  const hero = d.hero ?? HERO_DEFAULT
  const on = (k: string) => !!d.sections[k]
  const font = fontCss(d.font)
  const t = THEME[data.theme]
  const first = products[0]
  const landing = d.siteType === 'landing'
  const tops = categories.filter((x) => !x.parent_id).sort((a, b) => a.position - b.position)
  const niche = d.profile ?? 'autre'
  const hasWa = !!d.whatsapp.trim()
  const annOn = !!d.announcement?.enabled && !!d.announcement.text.trim()
  // Same rules as the public store (lib/storefront.ts): featured = the merchant's first products,
  // shown once there are more than that; new arrivals = newest first, from the creation dates.
  const featured = featuredProducts(products)
  const fresh = newArrivals(products)
  const sizeValues = [...new Set(products.flatMap((p) => (p.option_defs ?? []).filter((o) => isSizeOption(o.name)).flatMap((o) => o.values)))].slice(0, 10)

  const btnEl = (children: React.ReactNode) => (
    <div style={{
      background: c.button, color: s.onButton, textAlign: 'center', fontWeight: t.btnWeight, fontSize: t.btnSize,
      padding: t.btnPad, borderRadius: t.radius, textTransform: t.upper ? 'uppercase' : 'none', letterSpacing: t.upper ? 0.5 : 0,
      boxShadow: d.theme === 'impact' ? `0 6px 16px ${c.button}55` : conversion ? `0 5px 14px ${c.button}40` : 'none',
      border: d.theme === 'elegance' ? `1px solid ${s.text}` : s.buttonEdge ? `1.5px solid ${s.buttonEdge}` : 'none',
    }}>{children}</div>
  )

  /** Same price rules as the public store (lib/store-price.ts); `fg` forces the colour (hero band). */
  const priceEl = (p: Product, size: number, fg?: string) => {
    const v = priceView({ price: p.price, compare_at_price: p.compare_at_price, variants: p.variants ?? p.store_variants })
    const text = fg ?? s.text
    return (
      <div style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0 5px', fontSize: size, fontWeight: 800, color: fg ?? s.accent }}>
        <span>{v.from && <span style={{ fontWeight: 400, fontSize: size * 0.8, color: text }}>{tx('À partir de')} </span>}{fmt(v.price)}</span>
        {v.compareAt !== null && <s style={{ opacity: 0.7, fontWeight: 400, fontSize: size * 0.85, color: text }}>{fmt(v.compareAt)}</s>}
        {v.percentOff !== null && (
          <span style={{ alignSelf: 'center', fontSize: Math.max(8, size * 0.72), lineHeight: 1, padding: '2px 4px', borderRadius: d.theme === 'elegance' ? 0 : 999, background: fg ?? s.badge, color: fg ? onColor(fg) : s.onBadge }}>-{v.percentOff}%</span>
        )}
      </div>
    )
  }

  const title = (text: string, Icon?: typeof Banknote) => (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 5, marginBottom: 8, fontSize: d.theme === 'impact' ? 12.5 : 12,
      fontWeight: d.theme === 'elegance' ? 400 : 800, textTransform: d.theme === 'essentiel' ? 'none' : 'uppercase',
      letterSpacing: d.theme === 'elegance' ? 1.5 : d.theme === 'impact' ? 0.3 : 0,
      justifyContent: d.theme === 'elegance' ? 'center' : 'flex-start',
    }}>{Icon && <Icon size={13} strokeWidth={1.8} />}{text}</div>
  )
  // Where a section has nothing to show yet: what will appear there, never invented content.
  const placeholder = (text: string) => (
    <div style={{ fontSize: 10.5, opacity: 0.6, textAlign: 'center', padding: 14, border: `1px dashed ${s.text}44`, borderRadius: t.radius }}>{text}</div>
  )
  const productRow = (id: 'featured' | 'new_arrivals', list: Product[], empty: string) => (
    <div data-pv={id} style={{ padding: '12px 12px 4px' }}>
      {title(tx(BLOCK_TITLES[id]))}
      {list.length > 0 ? (
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
          {list.map((p) => (
            <div key={p.id} style={{ flexShrink: 0, width: 96, textAlign: d.theme === 'elegance' ? 'center' : 'left' }}>
              {photo(p.images?.[0], 'card')}
              <div style={{ fontSize: 10, fontWeight: d.theme === 'elegance' ? 400 : 600, marginTop: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</div>
              {priceEl(p, 11)}
            </div>
          ))}
        </div>
      ) : placeholder(empty)}
    </div>
  )

  const img = (src: string | null | undefined, h: number, key?: string) => src
    ? <img key={key} src={src} alt="" style={{ width: '100%', height: h, objectFit: 'cover', borderRadius: t.imgRadius, display: 'block' }} />
      : <div key={key} style={{ height: h, borderRadius: t.imgRadius, background: c.secondary, display: 'grid', placeItems: 'center', color: s.textOnSecondary, opacity: 0.5 }}><ImageIcon size={22} /></div>
  /** A product photo, framed as on the public store (components/storefront/kit.tsx Img, lib/store-photos.ts). */
  const photo = (src: string | null | undefined, spot: PhotoSpot, maxH?: number) => {
    const f = photoFrame(d.imageDisplay ?? IMAGE_DISPLAY_DEFAULT, d.theme, spot)
    const box = { width: '100%', aspectRatio: f.ratio, borderRadius: t.imgRadius, display: 'block', maxHeight: maxH } as const
    return src
      // eslint-disable-next-line @next/next/no-img-element
      ? <img src={src} alt="" style={{ ...box, height: 'auto', objectFit: f.fit, background: c.secondary }} />
      : <div style={{ ...box, aspectRatio: f.ratio ?? '1 / 1', background: c.secondary, display: 'grid', placeItems: 'center', color: s.textOnSecondary, opacity: 0.5 }}><ImageIcon size={22} /></div>
  }

  return (
    <div ref={phone} aria-label={tx('Aperçu sur téléphone')} style={{
      // Fits the screen under the dashboard's top bar (sticky side preview), 600 px at most.
      width: 300, maxWidth: '100%', height: 'min(600px, max(420px, calc(100dvh - var(--topbar-h, 56px) - 72px)))', borderRadius: 40, padding: 10, background: '#0b0d12',
      boxShadow: '0 20px 50px rgba(0,0,0,.25)', margin: '0 auto', flexShrink: 0,
    }}>
      <div style={{ height: '100%', borderRadius: 31, overflow: 'hidden', background: c.background, color: s.text, fontFamily: font, position: 'relative', display: 'flex', flexDirection: 'column' }}>
        {/* Announcement (same colours as the public store); it takes the status-bar room above the header. */}
        {annOn && (
          <div style={{
            padding: '20px 12px 6px', fontSize: 10.5, fontWeight: 600, lineHeight: 1.35, textAlign: 'center', overflowWrap: 'anywhere',
            background: announcementBand(c, s, d.theme).bg, color: announcementBand(c, s, d.theme).fg,
            textDecoration: d.announcement?.link ? 'underline' : 'none',
          }}>{d.announcement!.text.trim()}</div>
        )}
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: d.theme === 'elegance' ? 'center' : 'space-between', gap: 8,
          padding: annOn ? '10px 14px' : '22px 14px 10px', background: d.theme === 'impact' ? c.primary : c.background,
          color: d.theme === 'impact' ? s.onPrimary : s.text,
          borderBottom: d.theme === 'essentiel' ? `1px solid ${c.secondary}` : 'none', position: 'relative',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
            {d.logoUrl && <img src={d.logoUrl} alt="" style={{ width: 24, height: 24, borderRadius: 6, objectFit: 'cover' }} />}
            <span style={{
              fontWeight: d.theme === 'elegance' ? 400 : 800, fontSize: d.theme === 'elegance' ? 17 : 15,
              letterSpacing: d.theme === 'elegance' ? 2 : 0, textTransform: d.theme === 'elegance' ? 'uppercase' : 'none',
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
            }}>{d.name || tx('Votre boutique')}</span>
          </div>
          {!landing && d.theme !== 'elegance' && <ShoppingBag size={17} />}
          {!landing && d.theme === 'elegance' && <ShoppingBag size={15} style={{ position: 'absolute', right: 14 }} />}
        </div>

        <div ref={screen} style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', position: 'relative' }}>
          {/* Hero. Boutique: the hero image as background under the merchant's layer (stores.hero), as on the
              public store (kit.tsx Hero). Landing: the product's band, unchanged (no overlay). */}
          {on('hero') && !landing && !!d.banners?.length && (() => {
            const b = d.banners[0]
            return (
              <div data-pv="hero" data-hero="slides" style={{ position: 'relative', minHeight: 230, display: 'flex', alignItems: 'flex-end', color: '#fff', backgroundColor: c.secondary,
                backgroundImage: `url(${JSON.stringify(b.image_url)})`, backgroundSize: 'cover', backgroundPosition: 'center' }}>
                <div aria-hidden style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,0,0,0) 30%, rgba(0,0,0,.62) 100%)' }} />
                <div style={{ position: 'relative', padding: '0 14px 24px', textShadow: '0 2px 10px rgba(0,0,0,.35)', width: '100%', textAlign: d.theme === 'elegance' ? 'center' : 'left' }}>
                  {b.title && <div style={{ fontSize: 20, fontWeight: d.theme === 'elegance' ? 400 : 900, lineHeight: 1.1, marginBottom: 6 }}>{b.title}</div>}
                  {b.text && <div style={{ fontSize: 11.5, opacity: 0.92, marginBottom: 10 }}>{b.text}</div>}
                  <div style={{ textShadow: 'none' }}>{btnEl(b.cta || tx('Découvrir'))}</div>
                </div>
                {d.banners.length > 1 && (
                  <div style={{ position: 'absolute', insetInline: 0, bottom: 8, display: 'flex', justifyContent: 'center', gap: 4 }}>
                    {d.banners.map((_, i) => <span key={i} style={{ width: i === 0 ? 14 : 5, height: 5, borderRadius: 9, background: i === 0 ? '#fff' : 'rgba(255,255,255,.55)' }} />)}
                  </div>
                )}
              </div>
            )
          })()}
          {on('hero') && (landing || !d.banners?.length) && (() => {
            const heroImg = landing ? null : heroImageOf(hero, products, d.logoUrl)
            const o = heroImg ? heroOverlay(hero) : null
            const solidBg = d.theme === 'impact' ? c.primary : d.theme === 'essentiel' ? c.secondary : c.background
            const fg = o ? o.text : d.theme === 'impact' ? s.onPrimary : d.theme === 'essentiel' ? s.textOnSecondary : s.text
            const align = d.theme === 'essentiel' ? 'left' : 'center'
            return (
              <div data-pv="hero" data-hero={o ? `${hero.mode}-${hero.opacity}` : 'solid'} style={o ? {
                position: 'relative', padding: t.heroPad, color: fg, textAlign: align, minHeight: 200, display: 'flex', flexDirection: 'column', justifyContent: 'center',
                backgroundColor: c.secondary, backgroundImage: `url(${JSON.stringify(heroImg)})`, backgroundSize: 'cover', backgroundPosition: 'center',
              } : { padding: t.heroPad, background: solidBg, color: fg, textAlign: align }}>
                {o && <div aria-hidden style={{ position: 'absolute', inset: 0, background: o.layer }} />}
                {o?.scrim && <div aria-hidden style={{ position: 'absolute', inset: 0, background: o.scrim }} />}
                <div style={{ position: 'relative', textShadow: o?.shadow }}>
                  {landing && d.theme === 'elegance' && photo(first?.images?.[0] ?? d.logoUrl, 'main', 220)}
                  <div style={{
                    fontSize: t.h1, fontWeight: d.theme === 'elegance' ? 400 : 900, lineHeight: 1.15, margin: landing && d.theme === 'elegance' ? '14px 0 6px' : '0 0 8px',
                    fontStyle: d.theme === 'elegance' ? 'italic' : 'normal', textTransform: d.theme === 'impact' ? 'uppercase' : 'none',
                  }}>
                    {landing && first ? first.name : d.name || tx('Votre boutique')}
                  </div>
                  {landing && first && <div style={{ marginBottom: 10 }}>{priceEl(first, 15, fg)}</div>}
                  {d.theme === 'impact' && landing && <div style={{ marginBottom: 12 }}>{photo(first?.images?.[0], 'main', 220)}</div>}
                  <div style={{ textShadow: 'none' }}>{btnEl(tx('Commander — paiement à la livraison'))}</div>
                </div>
              </div>
            )
          })()}

          {on('vehicle_search') && !landing && (
            <div data-pv="vehicle_search" style={{ margin: 12, padding: 10, borderRadius: t.radius, background: c.secondary, color: s.textOnSecondary }}>
              <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 6 }}>{tx('Trouvez la pièce de votre voiture')}</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 4 }}>
                {[tx('Marque'), tx('Modèle'), tx('Année')].map((l) => (
                  <div key={l} style={{ fontSize: 10, padding: '6px 6px', borderRadius: 6, background: c.background, color: s.text, opacity: 0.85, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>{l} <ChevronDown size={10} strokeWidth={1.8} /></div>
                ))}
              </div>
            </div>
          )}

          {!landing && (edit || (on('categories') && tops.length > 0)) && (
            <div data-pv="categories" style={{ padding: '12px 0 4px', outline: edit ? `2px dashed ${s.accentUi}` : 'none', outlineOffset: -4, borderRadius: 12 }}>
              <div style={{ fontSize: 12, fontWeight: 800, padding: '0 12px 8px' }}>{edit ? tx('Vos catégories') : tx('Catégories')}</div>
              <div style={{ display: 'flex', gap: 10, overflowX: 'auto', padding: '0 12px 6px' }}>
                {tops.map((cat) => {
                  const tile = (
                    <>
                      <div style={{
                        width: 58, height: 58, borderRadius: d.theme === 'essentiel' ? 999 : t.imgRadius, overflow: 'hidden', margin: '0 auto',
                        background: d.theme === 'impact' ? c.primary : c.secondary, color: d.theme === 'impact' ? s.onPrimary : s.textOnSecondary,
                        display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 18,
                        boxShadow: edit?.selectedId === cat.id ? `0 0 0 2px ${c.background}, 0 0 0 4px ${s.buttonEdge ?? c.button}` : 'none',
                      }}>
                        {cat.image_url ? <img src={cat.image_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : cat.name.trim().charAt(0).toUpperCase()}
                      </div>
                      <div style={{ fontSize: 10.5, fontWeight: 600, marginTop: 5, textAlign: 'center', width: 66, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cat.name}</div>
                    </>
                  )
                  return edit
                    ? <button key={cat.id} type="button" onClick={() => edit.onSelect(cat.id)} aria-pressed={edit.selectedId === cat.id} aria-label={tx('Modifier « {0} »', [cat.name])}
                        style={{ flexShrink: 0, background: 'none', border: 'none', padding: 0, color: 'inherit', font: 'inherit', cursor: 'pointer' }}>{tile}</button>
                    : <div key={cat.id} style={{ flexShrink: 0 }}>{tile}</div>
                })}
                {edit && tops.length === 0 && edit.examples.map((name) => (
                  <div key={name} aria-hidden style={{ flexShrink: 0, opacity: 0.45 }}>
                    <div style={{ width: 58, height: 58, borderRadius: d.theme === 'essentiel' ? 999 : t.imgRadius, margin: '0 auto', border: `1.5px dashed ${s.text}`, display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 18 }}>
                      {name.charAt(0).toUpperCase()}
                    </div>
                    <div style={{ fontSize: 10.5, fontWeight: 600, marginTop: 5, textAlign: 'center', width: 66, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</div>
                  </div>
                ))}
                {edit && (
                  <button type="button" onClick={edit.onAdd} disabled={edit.busy} aria-label={tx('Ajouter une catégorie')} aria-pressed={edit.adding}
                    style={{ flexShrink: 0, background: 'none', border: 'none', padding: 0, color: 'inherit', font: 'inherit', cursor: 'pointer' }}>
                    <div style={{
                      width: 58, height: 58, borderRadius: d.theme === 'essentiel' ? 999 : t.imgRadius, margin: '0 auto', border: `1.5px dashed ${s.accentUi}`, color: s.accentUi,
                      display: 'grid', placeItems: 'center', boxShadow: edit.adding ? `0 0 0 2px ${c.background}, 0 0 0 4px ${s.buttonEdge ?? c.button}` : 'none',
                    }}><Plus size={22} /></div>
                    <div style={{ fontSize: 10.5, fontWeight: 600, marginTop: 5, textAlign: 'center', width: 66 }}>{tx('Ajouter')}</div>
                  </button>
                )}
              </div>
              {edit && tops.length === 0 && edit.examples.length > 0 && (
                <div style={{ padding: '6px 12px 4px' }}>
                  <button type="button" onClick={edit.onUseExamples} disabled={edit.busy} style={{ width: '100%', border: 'none', padding: 0, background: 'none', cursor: 'pointer', font: 'inherit' }}>
                    {btnEl(<span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>{edit.busy && <Loader2 size={13} className="animate-spin" />}{tx('Utiliser ces catégories')}</span>)}
                  </button>
                  <div style={{ fontSize: 10, opacity: 0.6, textAlign: 'center', marginTop: 6 }}>{tx('Exemples pour votre niche : vous pourrez tout changer.')}</div>
                </div>
              )}
            </div>
          )}

          {on('featured') && !landing && productRow('featured', featured, tx('Vos 4 premiers produits s’afficheront ici, à partir de 5 produits'))}
          {on('new_arrivals') && !landing && productRow('new_arrivals', fresh, tx('Vos derniers produits ajoutés s’afficheront ici'))}

          {!landing && Object.keys(d.sections).some((k) => k.startsWith('filter_') && d.sections[k]) && (
            <div data-pv="filters" style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 12px', fontSize: 10, opacity: 0.8 }}>
              <Search size={11} /> {tx('Filtres')}
            </div>
          )}

          {/* Products */}
          {!landing && (
            <div data-pv="products" style={{ display: 'grid', gridTemplateColumns: d.theme === 'elegance' ? '1fr' : '1fr 1fr', gap: d.theme === 'elegance' ? 18 : 10, padding: 12 }}>
              {products.slice(0, 6).map((p) => (
                <div key={p.id} style={{
                  background: d.theme === 'essentiel' ? c.background : 'transparent', borderRadius: t.radius,
                  border: d.theme === 'essentiel' ? `1px solid ${c.secondary}` : 'none', padding: d.theme === 'essentiel' ? 6 : 0,
                  textAlign: d.theme === 'elegance' ? 'center' : 'left',
                }}>
                  {photo(p.images?.[0], 'card')}
                  <div style={{ fontSize: 11, fontWeight: d.theme === 'elegance' ? 400 : 600, marginTop: 6, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</div>
                  {priceEl(p, 12)}
                  {conversion && (
                    <div style={{ marginTop: 6, padding: '6px 4px', borderRadius: Math.max(t.radius - 4, 5), background: c.button, color: s.onButton, border: s.buttonEdge ? `1.5px solid ${s.buttonEdge}` : 'none', fontSize: 10.5, fontWeight: 800, textAlign: 'center' }}>{tx('Commander')}</div>
                  )}
                </div>
              ))}
              {products.length === 0 && (
                <div style={{ gridColumn: '1 / -1', fontSize: 11, opacity: 0.6, textAlign: 'center', padding: 20, border: `1px dashed ${s.text}44`, borderRadius: t.radius }}>
                  {tx('Vos produits apparaîtront ici')}
                </div>
              )}
            </div>
          )}

          {landing && on('gallery') && first && (first.images?.length ?? 0) > 1 && (
            <div data-pv="gallery" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, padding: 12 }}>
              {first.images.slice(1, 5).map((u) => <div key={u}>{photo(u, 'card')}</div>)}
            </div>
          )}
          {landing && !first && (
            <div data-pv="products" style={{ margin: 12, fontSize: 11, opacity: 0.6, textAlign: 'center', padding: 20, border: `1px dashed ${s.text}44`, borderRadius: t.radius }}>
              {tx('Ajoutez votre produit pour le voir ici')}
            </div>
          )}

          {on('benefits') && (
            <div data-pv="benefits" style={{ margin: '8px 0', padding: 12, background: c.secondary, color: s.textOnSecondary }}>
              {title(tx(BLOCK_TITLES.benefits))}
              <div style={{ display: 'grid', gap: 6 }}>
                {benefitItems(d.deliveryText).map((b) => {
                  const Icon = BENEFIT_ICON[b.key]
                  return (
                    <div key={b.key} style={{
                      display: 'flex', gap: 8, alignItems: 'flex-start', padding: 8, borderRadius: t.radius, background: c.background, color: s.text,
                      border: d.theme === 'elegance' ? `1px solid ${s.text}22` : 'none',
                    }}>
                      <span style={{
                        flexShrink: 0, width: 24, height: 24, borderRadius: d.theme === 'elegance' ? 0 : 999, display: 'grid', placeItems: 'center',
                        background: d.theme === 'impact' ? c.primary : 'transparent', color: d.theme === 'impact' ? s.onPrimary : s.accentUi,
                      }}><Icon size={13} strokeWidth={1.8} /></span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 10.5, fontWeight: d.theme === 'elegance' ? 600 : 700 }}>{tx(b.title)}</div>
                        <div style={{ fontSize: 9.5, opacity: 0.75, lineHeight: 1.4, marginTop: 1 }}>{b.key === 'delivery' && d.deliveryText.trim() ? b.text : tx(b.text)}</div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {on('how_it_works') && (
            <div data-pv="how_it_works" style={{ padding: 12, fontSize: 11 }}>
              <div style={{ fontWeight: 700, marginBottom: 6 }}>{tx('Comment ça marche')}</div>
              {[tx('1. Vous commandez en 30 secondes'), tx('2. Nous confirmons sur WhatsApp'), tx('3. Vous payez à la livraison')].map((s) => (
                <div key={s} style={{ opacity: 0.85, marginBottom: 3 }}>{s}</div>
              ))}
            </div>
          )}

          {on('size_guide') && (
            <div data-pv="size_guide" style={{ padding: 12, fontSize: 10.5, lineHeight: 1.45 }}>
              {title(tx(BLOCK_TITLES.size_guide), Ruler)}
              <div style={{ opacity: 0.85 }}>{tx(sizeGuideIntro(niche))} {tx(sizeGuideHelp(hasWa))}</div>
              {sizeValues.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 8 }}>
                  {sizeValues.map((v) => (
                    <span key={v} style={{ fontSize: 9.5, padding: '3px 7px', borderRadius: t.radius, border: `1px solid ${s.text}33` }}>{v}</span>
                  ))}
                </div>
              )}
            </div>
          )}

          {on('how_to_use') && (
            <div data-pv="how_to_use" style={{ padding: 12, fontSize: 10.5, lineHeight: 1.45 }}>
              {title(tx(BLOCK_TITLES.how_to_use), Sparkles)}
              <ul style={{ margin: 0, paddingInlineStart: 16, opacity: 0.85 }}>
                {howToUseTips(niche, hasWa).map((x) => <li key={x} style={{ marginBottom: 3 }}>{tx(x)}</li>)}
              </ul>
            </div>
          )}

          {on('delivery') && (d.deliveryText || d.returnText || d.city) && (
            <div data-pv="delivery" style={{ margin: 12, padding: 10, borderRadius: t.radius, background: c.secondary, color: s.textOnSecondary, fontSize: 10.5, lineHeight: 1.45 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 700, marginBottom: 4 }}><Truck size={12} /> {tx('Livraison')}</div>
              {d.deliveryText && <div style={{ marginBottom: 4 }}>{d.deliveryText}</div>}
              {d.returnText && <div style={{ opacity: 0.8 }}>{d.returnText}</div>}
              {d.city && <div style={{ opacity: 0.7, marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}><MapPin size={11} strokeWidth={1.8} />{d.city}</div>}
            </div>
          )}
          {on('banners') && !landing && <div data-pv="banners" style={{ padding: '4px 12px' }}>{img(null, 70)}</div>}

          {on('trust') && (
            <div data-pv="trust" style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap', padding: '10px 12px', fontSize: 10, fontWeight: 600 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Banknote size={12} strokeWidth={1.8} />{tx('Paiement à la livraison')}</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><CircleCheck size={12} strokeWidth={1.8} />{tx('Confirmation sur WhatsApp')}</span>
            </div>
          )}

          {on('faq') && (
            <div data-pv="faq" style={{ padding: '8px 12px', fontSize: 11 }}>
              <div style={{ fontWeight: 700, marginBottom: 6 }}>{tx('Questions fréquentes')}</div>
              {[tx('Livraison'), tx('Paiement'), tx('Retours')].map((q) => (
                <div key={q} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: `1px solid ${c.secondary}`, opacity: 0.85 }}>{q} <span>+</span></div>
              ))}
            </div>
          )}

          {on('footer') && (
            <div data-pv="footer" style={{ marginTop: 12, padding: '14px 12px', background: c.secondary, color: s.textOnSecondary, fontSize: 10, textAlign: 'center', lineHeight: 1.5 }}>
              <div style={{ fontWeight: 700 }}>{d.name || tx('Votre boutique')}</div>
              {d.city && <div style={{ opacity: 0.75 }}>{d.city}</div>}
            </div>
          )}
          <div style={{ height: 50 }} />
        </div>

        {on('whatsapp_button') && d.whatsapp && (
          <div data-pv="whatsapp_button" style={{ position: 'absolute', right: 12, bottom: 12, width: 40, height: 40, borderRadius: 999, background: '#25d366', color: '#fff', display: 'grid', placeItems: 'center', boxShadow: '0 4px 12px rgba(0,0,0,.25)' }}>
            <MessageCircle size={20} />
          </div>
        )}
      </div>
    </div>
  )
}
