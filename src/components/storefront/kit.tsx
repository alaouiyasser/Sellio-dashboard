// Building blocks of the public store, in the look of the wizard's phone preview
// (components/store/PhonePreview.tsx) at web-page size. Only the merchant's real data is shown:
// generic blocks (benefits, how to use, size guide…) say what is true of every Sellio store
// (cash on delivery, WhatsApp confirmation), never something about a given product.
// Buyer-facing text is French (the merchant's texts are too), not the dashboard language.
import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import { Banknote, CircleCheck, House, ImageIcon, MapPin, MessageCircle, PackageCheck, Ruler, Sparkles, Truck } from 'lucide-react'
import { fontCss, type Colors, type ThemeId } from '@/lib/store-api'
import { WEB_THEME, type ThemeTokens } from '@/lib/store-theme'
import { contrastRatio, onColor, resolveColors, type SafeColors } from '@/lib/store-contrast'
import { heroOverlay, heroOf, type Hero as HeroSetting } from '@/lib/store-hero'
import { priceView, type PriceView } from '@/lib/store-price'
import { imageDisplayOf, photoFrame, type ImageDisplay, type PhotoSpot } from '@/lib/store-photos'
import { colorOptionOf, swatchColors } from '@/lib/store-colors'
import { announcementHref, announcementOf, socialLinks, socialOf, type SocialNetwork } from '@/lib/store-extras'
import Swatch from './Swatch'
import Stars from './Stars'
import { fmtRating, ratingOf, reviewsCountLabel } from '@/lib/store-reviews'
import { BLOCK_TITLES, SIZE_GUIDE_SECTION_ID, benefitItems, howToUseTips, sizeGuideHelp, sizeGuideIntro } from '@/lib/store-blocks'
import {
  colorsOf, fmtDh, profileIdOf, sizeGuideRowIndex, themeOf, waLink,
  type PublicCategory, type PublicProduct, type PublicSizeGuide, type PublicStore,
} from '@/lib/storefront'

/**
 * `c`: the merchant's raw colours (fills, borders). `s`: the colours to WRITE with (text, prices, labels, icons),
 * guarded for contrast against their real background (lib/store-contrast.ts). Text never uses `c` directly.
 */
export interface Look {
  store: PublicStore; c: Colors; s: SafeColors; t: ThemeTokens; theme: ThemeId; font: string; base: string; hero: HeroSetting
  /** How product photos are framed (stores.image_display, lib/store-photos.ts): whole photo by default. */
  photos: ImageDisplay
}
export const lookOf = (store: PublicStore, base: string): Look => {
  const theme = themeOf(store)
  const c = colorsOf(store)
  return { store, c, s: resolveColors(c), t: WEB_THEME[theme], theme, font: fontCss(store.font), base, hero: heroOf(store.hero), photos: imageDisplayOf(store.image_display) }
}
export const homeHref = (l: Look) => l.base || '/'
export const productHref = (l: Look, p: { slug: string }) => `${l.base}/products/${p.slug}`

// ─── Primitives ──────────────────────────────────────────────────────────────

export function btnStyle(l: Look, extra?: CSSProperties): CSSProperties {
  const { c, s, t, theme } = l
  return {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer',
    background: c.button, color: s.onButton, fontWeight: t.btnWeight, fontSize: t.btnSize, fontFamily: 'inherit',
    padding: t.btnPad, borderRadius: t.radius, textTransform: t.upper ? 'uppercase' : 'none', letterSpacing: t.upper ? 0.6 : 0,
    boxShadow: theme === 'impact' ? `0 8px 22px ${c.button}55` : 'none',
    border: theme === 'elegance' ? `1px solid ${s.text}` : s.buttonEdge ? `1.5px solid ${s.buttonEdge}` : 'none', textDecoration: 'none', lineHeight: 1.2, maxWidth: '100%', textAlign: 'center', ...extra,
  }
}
export function ghostBtnStyle(l: Look, extra?: CSSProperties): CSSProperties {
  return { ...btnStyle(l), background: 'transparent', color: l.s.text, border: `1.5px solid ${l.s.text}`, boxShadow: 'none', ...extra }
}

/**
 * An image in a rounded box. `ratio` / `h`: a fixed frame filled edge to edge (category banners).
 * `photo`: a PRODUCT photo, framed as the merchant chose (lib/store-photos.ts): the whole photo by default, the
 * frame's empty space in the store's secondary colour; « original » = the photo's own proportions.
 */
export function Img({ l, src, h, alt = '', ratio, photo }: { l: Look; src: string | null | undefined; h?: number; alt?: string; ratio?: string; photo?: PhotoSpot }) {
  const frame = photo ? photoFrame(l.photos, l.theme, photo) : { ratio, fit: 'cover' as const }
  const natural = !!photo && !frame.ratio
  const box: CSSProperties = {
    width: '100%', height: frame.ratio || natural ? 'auto' : h, aspectRatio: frame.ratio, borderRadius: l.t.imgRadius, display: 'block',
    // The big photo in its own proportions: never taller than the screen (the whole photo, centred).
    ...(natural && photo === 'main' && { maxHeight: '80vh' }),
  }
  return src
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={src} alt={alt} loading="lazy" style={{ ...box, objectFit: frame.fit, background: l.c.secondary }} />
    : <div aria-hidden style={{ ...box, aspectRatio: box.aspectRatio ?? '1 / 1', background: l.c.secondary, display: 'grid', placeItems: 'center', color: l.s.textOnSecondary, opacity: 0.5 }}><ImageIcon size={28} /></div>
}

export function Block({ l, id, title, children, tinted, narrow, style }: { l: Look; id?: string; title?: ReactNode; children: ReactNode; tinted?: boolean; narrow?: boolean; style?: CSSProperties }) {
  return (
    <section id={id} style={{ background: tinted ? l.c.secondary : 'transparent', color: tinted ? l.s.textOnSecondary : undefined, padding: '36px 0', ...style }}>
      <div className="sf-wrap" style={{ maxWidth: narrow ? 760 : undefined }}>
        {title && <h2 style={h2Style(l)}>{title}</h2>}
        {children}
      </div>
    </section>
  )
}
export const h2Style = (l: Look): CSSProperties => ({
  fontSize: l.theme === 'impact' ? 26 : 22, fontWeight: l.theme === 'elegance' ? 400 : 800, margin: '0 0 18px',
  textTransform: l.theme === 'impact' ? 'uppercase' : 'none', letterSpacing: l.theme === 'elegance' ? 1.5 : 0,
  fontStyle: l.theme === 'elegance' ? 'italic' : 'normal', textAlign: l.theme === 'elegance' ? 'center' : 'left',
})

/**
 * A price as lib/store-price.ts decides it (one price / « À partir de », struck price only when higher, « -X% »).
 * Colours: the price in « Principale » only when readable on its background (else the text colour); `on` gives
 * the background it sits on ('secondary': tinted block) and `fg` forces a colour (hero band).
 */
export function Price({ l, v, size = 16, on = 'background', fg }: { l: Look; v: PriceView; size?: number; on?: 'background' | 'secondary'; fg?: string }) {
  const text = fg ?? (on === 'secondary' ? l.s.textOnSecondary : l.s.text)
  const accent = fg ?? (on === 'secondary' ? l.s.accentOnSecondary : l.s.accent)
  const badge = fg ?? l.s.badge
  return (
    <span style={{ display: 'inline-flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '2px 8px', fontWeight: 800, fontSize: size, color: accent }}>
      <span>
        {v.from && <span style={{ fontWeight: 400, fontSize: size * 0.75, color: text }}>À partir de </span>}
        {fmtDh(v.price)}
      </span>
      {v.compareAt !== null && <s style={{ opacity: 0.7, fontWeight: 400, fontSize: size * 0.8, color: text }}>{fmtDh(v.compareAt)}</s>}
      {v.percentOff !== null && (
        <span style={{ alignSelf: 'center', fontSize: Math.max(11, size * 0.7), fontWeight: 800, lineHeight: 1, padding: '4px 7px', borderRadius: l.theme === 'elegance' ? 0 : 999, background: badge, color: fg ? onColor(fg) : l.s.onBadge }}>
          -{v.percentOff}%
        </span>
      )}
    </span>
  )
}

/** Lowest variant price ("À partir de") when the variants' prices differ. */
export function priceOf(p: PublicProduct): { price: number; from: boolean } {
  const { price, from } = priceView(p)
  return { price, from }
}

export function ProductCard({ l, p }: { l: Look; p: PublicProduct }) {
  const view = priceView(p)
  const soldOut = p.variants.length > 0 && p.variants.every((v) => !v.inStock)
  return (
    <Link href={productHref(l, p)} style={{
      display: 'block', color: 'inherit', textDecoration: 'none', borderRadius: l.t.radius,
      background: l.theme === 'essentiel' ? l.c.background : 'transparent',
      border: l.theme === 'essentiel' ? `1px solid ${l.c.secondary}` : 'none', padding: l.theme === 'essentiel' ? 8 : 0,
      textAlign: l.theme === 'elegance' ? 'center' : 'left', position: 'relative',
    }}>
      <Img l={l} src={p.images?.[0]} photo="card" alt={p.name} />
      {soldOut && <span style={{ position: 'absolute', top: 12, left: 12, fontSize: 11, fontWeight: 700, padding: '4px 8px', borderRadius: 999, background: l.s.text, color: l.s.onText }}>Épuisé</span>}
      <div style={{ fontSize: 14, fontWeight: l.theme === 'elegance' ? 400 : 600, marginTop: 10, lineHeight: 1.3, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{p.name}</div>
      <CardRating p={p} center={l.theme === 'elegance'} />
      <div style={{ marginTop: 4 }}><Price l={l} v={view} size={15} /></div>
      <CardSwatches l={l} p={p} />
    </Link>
  )
}

/** Stars + count of the published reviews on a card (Lot C). Nothing without a review. */
function CardRating({ p, center }: { p: PublicProduct; center: boolean }) {
  const r = ratingOf(p.rating)
  if (!r) return null
  return (
    <div aria-label={`Note ${fmtRating(r.avg)} sur 5, ${reviewsCountLabel(r.count)}`} style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 4, fontSize: 12, justifyContent: center ? 'center' : 'flex-start' }}>
      <Stars value={r.avg} size={13} label="" />
      <span style={{ opacity: 0.7 }}>({r.count})</span>
    </div>
  )
}

/** Colours of a product on its card: display only (a tap opens the product, like the rest of the card). 5 max + « +N ». */
function CardSwatches({ l, p }: { l: Look; p: PublicProduct }) {
  const def = colorOptionOf(p.option_defs)
  if (!def || def.values.length < 2) return null
  const bg = l.c.background
  const shown = def.values.slice(0, 5), more = def.values.length - shown.length
  return (
    <div aria-label={`${def.values.length} couleurs : ${def.values.join(', ')}`} title={def.values.join(', ')} style={{
      display: 'flex', alignItems: 'center', gap: 5, marginTop: 6, justifyContent: l.theme === 'elegance' ? 'center' : 'flex-start',
    }}>
      {shown.map((v) => <Swatch key={v} colors={swatchColors(def, v)} size={14} bg={bg} />)}
      {more > 0 && <span style={{ fontSize: 12, opacity: 0.75, fontWeight: 600 }}>+{more}</span>}
    </div>
  )
}

export function ProductRow({ l, id, title, products }: { l: Look; id: string; title: string; products: PublicProduct[] }) {
  if (!products.length) return null
  return (
    <Block l={l} id={id} title={title}>
      <div className="sf-grid">{products.map((p) => <ProductCard key={p.id} l={l} p={p} />)}</div>
    </Block>
  )
}

// ─── Header / footer / floating WhatsApp ─────────────────────────────────────

export function Header({ l, cart }: { l: Look; cart?: ReactNode }) {
  const { c, s, theme, store } = l
  const bg = theme === 'impact' ? c.primary : c.background
  const fg = theme === 'impact' ? s.onPrimary : s.text
  return (
    <header style={{ position: 'sticky', top: 0, zIndex: 30, background: bg, color: fg, borderBottom: theme === 'essentiel' ? `1px solid ${c.secondary}` : theme === 'elegance' ? `1px solid ${s.text}22` : 'none' }}>
      <div className="sf-wrap" style={{ display: 'flex', alignItems: 'center', justifyContent: theme === 'elegance' ? 'center' : 'space-between', gap: 12, minHeight: 64, position: 'relative' }}>
        <Link href={homeHref(l)} style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, color: 'inherit', textDecoration: 'none' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {store.logo_url && <img src={store.logo_url} alt="" style={{ width: 36, height: 36, borderRadius: 8, objectFit: 'cover' }} />}
          <span style={{
            fontWeight: theme === 'elegance' ? 400 : 800, fontSize: theme === 'elegance' ? 22 : 19,
            letterSpacing: theme === 'elegance' ? 3 : 0, textTransform: theme === 'elegance' ? 'uppercase' : 'none',
            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          }}>{store.name}</span>
        </Link>
        {cart && <div style={theme === 'elegance' ? { position: 'absolute', right: 20 } : undefined}>{cart}</div>}
      </div>
    </header>
  )
}

export function Footer({ l }: { l: Look }) {
  const { store } = l
  const wa = waLink(store.whatsapp)
  const social = socialLinks(socialOf(store.social))
  return (
    <footer style={{ marginTop: 24, padding: '32px 0', background: l.c.secondary, color: l.s.textOnSecondary, fontSize: 14, textAlign: 'center', lineHeight: 1.7 }}>
      <div className="sf-wrap">
        <div style={{ fontWeight: 700, fontSize: 16 }}>{store.name}</div>
        {store.city && <div style={{ opacity: 0.75, display: 'inline-flex', alignItems: 'center', gap: 5 }}><MapPin size={14} strokeWidth={1.8} />{store.city}</div>}
        {wa && <div><a href={wa} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit' }}>Nous écrire sur WhatsApp</a></div>}
        {social.length > 0 && (
          <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 10, marginTop: 12 }}>
            {social.map((x) => (
              <a key={x.network} href={x.url} target="_blank" rel="noopener noreferrer me" aria-label={`${store.name} sur ${x.label}`} title={x.label}
                style={{ width: 40, height: 40, borderRadius: 999, display: 'grid', placeItems: 'center', color: 'inherit', border: `1.5px solid ${l.s.textOnSecondary}55` }}>
                <SocialIcon network={x.network} />
              </a>
            ))}
          </div>
        )}
        <div style={{ opacity: 0.6, fontSize: 12, marginTop: 10 }}>Paiement à la livraison · © {new Date().getFullYear()} {store.name}</div>
      </div>
    </footer>
  )
}

/** Brand marks (lucide has none): simple monochrome glyphs in the text colour. */
function SocialIcon({ network }: { network: SocialNetwork }) {
  const p = { width: 18, height: 18, viewBox: '0 0 24 24', 'aria-hidden': true } as const
  if (network === 'instagram') return (
    <svg {...p} fill="none" stroke="currentColor" strokeWidth={2}><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg>
  )
  if (network === 'facebook') return (
    <svg {...p} fill="currentColor"><path d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 3.9v2.3H7.9v3h2.6V21h3z" /></svg>
  )
  return (
    <svg {...p} fill="currentColor"><path d="M16.6 3c.3 2.1 1.6 3.6 3.9 3.8v3c-1.4.1-2.7-.3-3.9-1.1v6.1c0 3.6-2.9 6.2-6.3 6.2S4 18.5 4 15.1c0-3.7 3.4-6.5 7.1-5.9v3.1c-1.7-.4-3.6.7-3.6 2.8 0 1.6 1.3 2.9 2.9 2.9 1.7 0 2.9-1.2 2.9-3.1V3h3.3z" /></svg>
  )
}

export function WhatsappFloat({ l }: { l: Look }) {
  const href = waLink(l.store.whatsapp, `Bonjour ${l.store.name}, `)
  if (!href) return null
  return (
    // .sf-wa: moved up above the mobile order bar while it shows (StoreStyles, StickyOrderBar).
    <a className="sf-wa" href={href} target="_blank" rel="noopener noreferrer" aria-label="Nous écrire sur WhatsApp" style={{
      position: 'fixed', right: 18, bottom: 18, zIndex: 40, width: 56, height: 56, borderRadius: 999, background: '#25d366', color: '#fff',
      display: 'grid', placeItems: 'center', boxShadow: '0 6px 18px rgba(0,0,0,.25)',
    }}><MessageCircle size={28} /></a>
  )
}

// ─── Hero (boutique home) ────────────────────────────────────────────────────

/**
 * Boutique hero. With an image (the merchant's hero image, else the first product photo, else the logo:
 * heroImageOf), it is the background, under the merchant's dark / light layer (stores.hero, 0-70 %); the title
 * is white on a dark layer, near-black on a light one. Without any image: the theme's solid band, as before.
 */
export function Hero({ l, image }: { l: Look; image: string | null }) {
  const { c, s, t, theme, store } = l
  const bg = theme === 'impact' ? c.primary : theme === 'essentiel' ? c.secondary : c.background
  const solidFg = theme === 'impact' ? s.onPrimary : theme === 'essentiel' ? s.textOnSecondary : s.text
  const o = image ? heroOverlay(l.hero) : null
  return (
    <section data-hero={image ? `${l.hero.mode}-${l.hero.opacity}` : 'solid'} style={o ? {
      position: 'relative', color: o.text, backgroundColor: c.secondary, backgroundImage: `url(${JSON.stringify(image)})`,
      backgroundSize: 'cover', backgroundPosition: 'center', minHeight: 'clamp(320px, 52vh, 560px)', display: 'flex', alignItems: 'center',
    } : { background: bg, color: solidFg }}>
      {o && <div aria-hidden style={{ position: 'absolute', inset: 0, background: o.layer }} />}
      {o?.scrim && <div aria-hidden style={{ position: 'absolute', inset: 0, background: o.scrim }} />}
      <div className="sf-wrap" style={{
        position: 'relative', width: '100%', padding: t.heroPad, textAlign: theme === 'essentiel' ? 'left' : 'center', maxWidth: theme === 'elegance' ? 900 : undefined,
        textShadow: o?.shadow,
      }}>
        <h1 style={{
          fontSize: `clamp(${Math.round(t.h1 * 0.7)}px, 6vw, ${t.h1}px)`, fontWeight: theme === 'elegance' ? 400 : 900, lineHeight: 1.1, margin: '0 0 14px',
          fontStyle: theme === 'elegance' ? 'italic' : 'normal', textTransform: theme === 'impact' ? 'uppercase' : 'none',
        }}>{store.name}</h1>
        {store.city && <p style={{ margin: '0 0 22px', opacity: 0.85 }}>{store.city} · Paiement à la livraison</p>}
        <a href="#catalogue" style={btnStyle(l, { textShadow: 'none' })}>Commander — paiement à la livraison</a>
      </div>
    </section>
  )
}

// ─── Categories / banners ────────────────────────────────────────────────────

export function CategoryTiles({ l, categories, selected, onSelect }: { l: Look; categories: PublicCategory[]; selected: string | null; onSelect: (id: string | null) => void }) {
  if (!categories.length) return null
  const { c, theme, t } = l
  return (
    <Block l={l} id="categories" title="Catégories">
      <div style={{ display: 'flex', gap: 18, overflowX: 'auto', paddingBottom: 6 }}>
        {categories.map((cat) => (
          <button key={cat.id} type="button" onClick={() => onSelect(selected === cat.id ? null : cat.id)} aria-pressed={selected === cat.id}
            style={{ flexShrink: 0, background: 'none', border: 'none', padding: 0, color: 'inherit', font: 'inherit', cursor: 'pointer', width: 96 }}>
            <div style={{
              width: 88, height: 88, borderRadius: theme === 'essentiel' ? 999 : t.imgRadius, overflow: 'hidden', margin: '0 auto',
              background: theme === 'impact' ? c.primary : c.secondary, color: theme === 'impact' ? l.s.onPrimary : l.s.textOnSecondary,
              display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 28,
              boxShadow: selected === cat.id ? `0 0 0 3px ${c.background}, 0 0 0 5px ${l.s.buttonEdge ?? c.button}` : 'none',
            }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {cat.image_url ? <img src={cat.image_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : cat.name.trim().charAt(0).toUpperCase()}
            </div>
            <div style={{ fontSize: 13, fontWeight: 600, marginTop: 8, textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cat.name}</div>
          </button>
        ))}
      </div>
    </Block>
  )
}

/** « Bannières »: the merchant's category photos as wide promo tiles. No photo → nothing (no stock image). */
export function Banners({ l, categories, onSelect }: { l: Look; categories: PublicCategory[]; onSelect: (id: string) => void }) {
  const withPhoto = categories.filter((x) => x.image_url).slice(0, 3)
  if (!withPhoto.length) return null
  return (
    <Block l={l} id="bannieres">
      <div className="sf-banners">
        {withPhoto.map((cat) => (
          <button key={cat.id} type="button" onClick={() => onSelect(cat.id)} style={{ position: 'relative', border: 'none', padding: 0, cursor: 'pointer', background: 'none', textAlign: 'left', font: 'inherit' }}>
            <Img l={l} src={cat.image_url} ratio="16 / 7" alt={cat.name} />
            <span style={{ position: 'absolute', left: 16, bottom: 16, ...btnStyle(l, { padding: '10px 16px', fontSize: 13 }) }}>{cat.name}</span>
          </button>
        ))}
      </div>
    </Block>
  )
}

// ─── Generic sections (true of every Sellio store) ───────────────────────────

function Cards({ l, items }: { l: Look; items: Array<{ icon: ReactNode; title: string; text: string }> }) {
  return (
    <div className="sf-cards">
      {items.map((it) => (
        <div key={it.title} style={{ padding: 18, borderRadius: l.t.radius, background: l.c.background, color: l.s.text, border: `1px solid ${l.s.text}14` }}>
          <div style={{ color: l.s.accentUi, marginBottom: 8 }}>{it.icon}</div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>{it.title}</div>
          <div style={{ fontSize: 14, opacity: 0.8, lineHeight: 1.5 }}>{it.text}</div>
        </div>
      ))}
    </div>
  )
}

/** « Avantages »: what the buyer gets with this store (cash on delivery, WhatsApp check, delivery). */
const BENEFIT_ICON = { cod: <Banknote size={24} />, whatsapp: <CircleCheck size={24} />, delivery: <House size={24} /> }
export function Benefits({ l }: { l: Look }) {
  const items = benefitItems(l.store.delivery_text).map((b) => ({ icon: BENEFIT_ICON[b.key], title: b.title, text: b.text }))
  return <Block l={l} id="avantages" title={BLOCK_TITLES.benefits} tinted><Cards l={l} items={items} /></Block>
}

export function HowItWorks({ l }: { l: Look }) {
  const steps = [
    { n: 1, title: 'Vous commandez en 30 secondes', text: 'Nom, téléphone, ville et adresse : c’est tout.' },
    { n: 2, title: 'Nous confirmons sur WhatsApp', text: 'Vous recevez un message pour valider la commande.' },
    { n: 3, title: 'Vous payez à la livraison', text: 'Le livreur vous remet le colis, vous payez à ce moment-là.' },
  ]
  return (
    <Block l={l} id="comment-ca-marche" title="Comment ça marche">
      <div className="sf-cards">
        {steps.map((s) => (
          <div key={s.n} style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
            <span style={{ flexShrink: 0, width: 36, height: 36, borderRadius: 999, background: l.s.fill, color: l.s.onFill, display: 'grid', placeItems: 'center', fontWeight: 800 }}>{s.n}</span>
            <div><div style={{ fontWeight: 700 }}>{s.title}</div><div style={{ fontSize: 14, opacity: 0.8, marginTop: 2 }}>{s.text}</div></div>
          </div>
        ))}
      </div>
    </Block>
  )
}

/** What the size guide table needs: the guide, the size option's name, the buyer's pick, the sold-out sizes. */
export interface SizeGuideTableData { guide: PublicSizeGuide; sizeLabel: string; chosen?: string; soldOut: Set<string> }

/**
 * The merchant's table (sizes × measurements in cm), used by the « Guide des tailles » section and by
 * the modal: sticky size column, horizontal scroll, row of the chosen size highlighted, sold-out sizes
 * marked « épuisé », then « Comment mesurer » (text, image).
 */
export function SizeGuideTable({ l, data }: { l: Look; data: SizeGuideTableData }) {
  const { c, s } = l
  const { guide, sizeLabel, chosen, soldOut } = data
  const current = sizeGuideRowIndex(guide, chosen)
  const line = `1px solid ${s.text}1f`
  const cell: CSSProperties = { padding: '10px 12px', borderBottom: line, textAlign: 'center', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }
  const sticky: CSSProperties = { position: 'sticky', left: 0, zIndex: 1, textAlign: 'left', fontWeight: 700 }
  return (
    <div>
      {current >= 0 && <p style={{ margin: '0 0 10px', fontSize: 13, opacity: 0.8 }}>La ligne surlignée correspond à la taille choisie ({guide.rows[current].size}).</p>}
      <div tabIndex={0} role="region" aria-label="Tableau des tailles, défilement horizontal" style={{ overflowX: 'auto', border: line, borderRadius: Math.max(l.t.radius, 6) }}>
        <table style={{ borderCollapse: 'separate', borderSpacing: 0, width: '100%', fontSize: 14 }}>
          <thead>
            <tr>
              <th scope="col" style={{ ...cell, ...sticky, background: c.secondary, color: s.textOnSecondary }}>{sizeLabel}</th>
              {guide.columns.map((col) => <th key={col.key} scope="col" style={{ ...cell, background: c.secondary, color: s.textOnSecondary, fontWeight: 700 }}>{col.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {guide.rows.map((r, i) => {
              const on = i === current
              const out = soldOut.has(r.size.trim().toLowerCase())
              const bg = on ? s.fill : c.background
              const fg = on ? s.onFill : s.text
              return (
                <tr key={r.size} aria-current={on ? 'true' : undefined} style={{ background: bg, color: fg, fontWeight: on ? 700 : 400 }}>
                  <th scope="row" style={{ ...cell, ...sticky, background: bg, color: fg }}>
                    {r.size}
                    {out && <span style={{ marginInlineStart: 6, fontSize: 11, fontWeight: 600, opacity: 0.75, textTransform: 'lowercase' }}>épuisé</span>}
                  </th>
                  {guide.columns.map((col) => <td key={col.key} style={{ ...cell, opacity: out && !on ? 0.6 : 1 }}>{r.values?.[col.key] ?? '–'}</td>)}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {(guide.how_to_measure || guide.image_url) && (
        <div style={{ marginTop: 18 }}>
          <h3 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 700 }}>Comment mesurer</h3>
          {guide.how_to_measure && <p style={{ margin: 0, lineHeight: 1.6, whiteSpace: 'pre-line', fontSize: 14, opacity: 0.9 }}>{guide.how_to_measure}</p>}
          {guide.image_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={guide.image_url} alt="Comment prendre les mesures" loading="lazy"
              style={{ display: 'block', width: '100%', maxWidth: 420, height: 'auto', marginTop: 12, borderRadius: l.t.imgRadius, background: c.secondary }} />
          )}
        </div>
      )}
    </div>
  )
}

/**
 * « Guide des tailles ». With `table` (one clear product with a guide and a size option: landing page,
 * product page): the merchant's real table. Otherwise (no guide, store home with several products):
 * how to choose (by niche), plus the sizes this product really comes in (product page).
 */
export function SizeGuide({ l, sizes, table }: {
  l: Look; sizes?: Array<{ name: string; values: Array<{ value: string; available: boolean }> }>; table?: SizeGuideTableData
}) {
  const wa = waLink(l.store.whatsapp, 'Bonjour, j’ai une question sur les tailles : ')
  if (table) {
    return (
      // scroll-margin: the « Guide des tailles » link scrolls here, below the sticky header (64 px).
      <Block l={l} id={SIZE_GUIDE_SECTION_ID} style={{ scrollMarginTop: 72, outline: 'none' }} title={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Ruler size={20} />{BLOCK_TITLES.size_guide}</span>} narrow>
        <p style={{ margin: '0 0 14px', lineHeight: 1.6 }}>
          Toutes les mesures sont en cm.{' '}
          {wa
            ? <>Un doute entre deux tailles ? <a href={wa} target="_blank" rel="noopener noreferrer" style={{ color: l.s.accent, fontWeight: 700 }}>Écrivez-nous sur WhatsApp.</a></>
            : 'Un doute ? Indiquez-le lors de la confirmation de votre commande.'}
        </p>
        <SizeGuideTable l={l} data={table} />
      </Block>
    )
  }
  return (
    <Block l={l} id={SIZE_GUIDE_SECTION_ID} title={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Ruler size={20} />{BLOCK_TITLES.size_guide}</span>} narrow>
      <p style={{ margin: '0 0 12px', lineHeight: 1.6 }}>
        {sizeGuideIntro(profileIdOf(l.store))}{' '}
        {wa ? <a href={wa} target="_blank" rel="noopener noreferrer" style={{ color: l.s.accent, fontWeight: 700 }}>{sizeGuideHelp(true)}</a> : sizeGuideHelp(false)}
      </p>
      {sizes?.map((o) => (
        <div key={o.name} style={{ marginTop: 10 }}>
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}>{o.name} : choix disponibles</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {o.values.map((v) => (
              <span key={v.value} style={{ fontSize: 13, padding: '5px 10px', borderRadius: l.t.radius, border: `1px solid ${l.s.text}33`, opacity: v.available ? 1 : 0.4, textDecoration: v.available ? 'none' : 'line-through' }}>{v.value}</span>
            ))}
          </div>
        </div>
      ))}
    </Block>
  )
}

/** « Conseils d’utilisation »: general care advice by niche (the product's own advice is in its description). */
export function HowToUse({ l }: { l: Look }) {
  const tips = howToUseTips(profileIdOf(l.store), !!waLink(l.store.whatsapp))
  return (
    <Block l={l} id="conseils" title={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Sparkles size={20} />{BLOCK_TITLES.how_to_use}</span>} narrow>
      <ul style={{ margin: 0, paddingInlineStart: 20, lineHeight: 1.8 }}>{tips.map((x) => <li key={x}>{x}</li>)}</ul>
    </Block>
  )
}

export function Trust({ l }: { l: Look }) {
  const items = [
    { icon: <Banknote size={18} strokeWidth={1.8} />, text: 'Paiement à la livraison' },
    { icon: <CircleCheck size={18} strokeWidth={1.8} />, text: 'Confirmation sur WhatsApp' },
    { icon: <PackageCheck size={18} strokeWidth={1.8} />, text: 'Rien à payer en ligne' },
  ]
  return (
    <section style={{ padding: '22px 0', borderTop: `1px solid ${l.s.text}14`, borderBottom: `1px solid ${l.s.text}14` }}>
      <div className="sf-wrap" style={{ display: 'flex', justifyContent: 'center', gap: 28, flexWrap: 'wrap', fontSize: 14, fontWeight: 600 }}>
        {items.map((it) => <span key={it.text} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>{it.icon}{it.text}</span>)}
      </div>
    </section>
  )
}

export function Faq({ l }: { l: Look }) {
  const { store } = l
  const wa = waLink(store.whatsapp)
  const qa: Array<{ q: string; a: string }> = [
    { q: 'Comment se passe la livraison ?', a: store.delivery_text?.trim() || 'Après votre commande, nous vous contactons sur WhatsApp pour confirmer l’adresse et la livraison.' },
    { q: 'Comment payer ?', a: 'En espèces, à la livraison, quand vous recevez votre colis. Aucun paiement en ligne n’est demandé.' },
    { q: 'Comment ma commande est-elle confirmée ?', a: 'Vous recevez un message WhatsApp au numéro indiqué dans le formulaire pour confirmer votre commande.' },
  ]
  if (store.return_text?.trim()) qa.push({ q: 'Puis-je retourner un produit ?', a: store.return_text.trim() })
  else if (wa) qa.push({ q: 'Une autre question ?', a: 'Écrivez-nous sur WhatsApp, nous vous répondons.' })
  return (
    <Block l={l} id="faq" title="Questions fréquentes" narrow>
      {qa.map((x) => (
        <details key={x.q} style={{ borderBottom: `1px solid ${l.s.text}1f`, padding: '14px 0' }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600, listStyle: 'revert' }}>{x.q}</summary>
          <p style={{ margin: '10px 0 0', opacity: 0.85, lineHeight: 1.6, whiteSpace: 'pre-line' }}>{x.a}</p>
        </details>
      ))}
    </Block>
  )
}

export function Delivery({ l }: { l: Look }) {
  const { store } = l
  if (!store.delivery_text?.trim() && !store.return_text?.trim() && !store.city?.trim()) return null
  return (
    <Block l={l} id="livraison" narrow>
      <div style={{ padding: 20, borderRadius: l.t.radius, background: l.c.secondary, color: l.s.textOnSecondary, lineHeight: 1.6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, marginBottom: 8 }}><Truck size={18} /> Livraison et retours</div>
        {store.delivery_text && <p style={{ margin: '0 0 8px', whiteSpace: 'pre-line' }}>{store.delivery_text}</p>}
        {store.return_text && <p style={{ margin: '0 0 8px', opacity: 0.85, whiteSpace: 'pre-line' }}>{store.return_text}</p>}
        {store.city && <div style={{ opacity: 0.75, display: 'flex', alignItems: 'center', gap: 6 }}><MapPin size={15} strokeWidth={1.8} />{store.city}</div>}
      </div>
    </Block>
  )
}

export function Gallery({ l, images, onOpen }: { l: Look; images: string[]; onOpen?: (index: number) => void }) {
  if (images.length < 2) return null
  return (
    <Block l={l} id="galerie" title="Photos">
      <div className="sf-gallery">{images.slice(0, 10).map((u, i) => onOpen
        ? <button key={u} type="button" className="sf-zoom sf-zoom-tile" aria-label={`Agrandir la photo ${i + 1}`} aria-haspopup="dialog" onClick={() => onOpen(i)} style={{ borderRadius: l.t.imgRadius }}>
            <Img l={l} src={u} photo="card" />
          </button>
        : <Img key={u} l={l} src={u} photo="card" />)}</div>
    </Block>
  )
}

export function PreviewBanner() {
  return (
    <div role="status" style={{ background: '#fef3c7', color: '#78350f', padding: '10px 16px', fontSize: 14, textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>
      <strong>Aperçu</strong> : seul vous voyez cette boutique tant qu’elle n’est pas en ligne. Les commandes y sont désactivées.
    </div>
  )
}

/**
 * Colours of the announcement band (public store and the wizard's phone preview): the « Principale » colour with its
 * guarded text colour, unless it would not stand apart — on « impact » the header is already Principale, and a
 * Principale close to the page background (white on white) would melt into the header: then the button colour.
 */
export function announcementBand(c: Colors, s: SafeColors, theme: ThemeId): { bg: string; fg: string } {
  const primaryStandsOut = theme !== 'impact' && contrastRatio(c.primary, c.background) >= 1.5
  return primaryStandsOut ? { bg: c.primary, fg: s.onPrimary } : { bg: c.button, fg: s.onButton }
}

/** The merchant's announcement (stores.announcement), above the header, on every page. Off, or no text → nothing. */
export function AnnouncementBar({ l }: { l: Look }) {
  const a = announcementOf(l.store.announcement)
  if (!a.enabled) return null
  const { bg, fg } = announcementBand(l.c, l.s, l.theme)
  const link = announcementHref(a, l.base)
  const box: CSSProperties = { display: 'block', padding: '9px 16px', fontSize: 13.5, fontWeight: 600, lineHeight: 1.4, textAlign: 'center', color: fg, overflowWrap: 'anywhere' }
  return (
    <div role="region" aria-label="Annonce" style={{ background: bg, color: fg }}>
      {link
        ? link.external
          ? <a href={link.href} target="_blank" rel="noopener noreferrer" style={{ ...box, textDecoration: 'underline' }}>{a.text}</a>
          : <Link href={link.href} style={{ ...box, textDecoration: 'underline' }}>{a.text}</Link>
        : <div style={box}>{a.text}</div>}
    </div>
  )
}

/** Global styles of the store page (responsive grids: inline styles cannot hold media queries). */
export function StoreStyles({ l }: { l: Look }) {
  return (
    <style>{`
      .sf-root { min-height: 100vh; background: ${l.c.background}; color: ${l.s.text}; font-family: ${l.font}; }
      .sf-root *, .sf-root *::before, .sf-root *::after { box-sizing: border-box; }
      .sf-wrap { max-width: 1180px; margin: 0 auto; padding: 0 20px; }
      .sf-grid { display: grid; gap: ${l.theme === 'elegance' ? 28 : 18}px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
      @media (min-width: 720px) { .sf-grid { grid-template-columns: repeat(${l.theme === 'elegance' ? 3 : 4}, minmax(0, 1fr)); } }
      .sf-cards { display: grid; gap: 16px; grid-template-columns: 1fr; }
      @media (min-width: 720px) { .sf-cards { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
      .sf-banners { display: grid; gap: 16px; grid-template-columns: 1fr; }
      @media (min-width: 720px) { .sf-banners { grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); } }
      .sf-gallery { display: grid; gap: 10px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
      @media (min-width: 720px) { .sf-gallery { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
      /* minmax(0, …): a column never grows to its content's min-content (the photo strip scrolls inside instead of widening the page). */
      .sf-product { display: grid; gap: 32px; grid-template-columns: minmax(0, 1fr); }
      @media (min-width: 880px) { .sf-product { grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); align-items: start; } }
      /* Reviews (Lot C): summary beside the list on desktop, stacked on mobile. */
      .sf-reviews { display: grid; gap: 24px; grid-template-columns: minmax(0, 1fr); }
      @media (min-width: 880px) { .sf-reviews { grid-template-columns: 240px minmax(0, 1fr); gap: 40px; } }
      .sf-review-grid { display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); }
      @media (min-width: 720px) { .sf-review-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
      /* Mobile order bar (StickyOrderBar): room under the content, WhatsApp button above the bar while it shows. */
      .sf-sticky { display: none; }
      .sf-wa { transition: bottom .2s ease; }
      @media (max-width: 879px) {
        .sf-sticky { display: flex; }
        .sf-root[data-sf-bar-page] { padding-bottom: calc(76px + env(safe-area-inset-bottom)); }
        .sf-root[data-sf-bar="shown"] .sf-wa { bottom: calc(90px + env(safe-area-inset-bottom)) !important; }
      }
      .sf-input { width: 100%; padding: 13px 14px; font: inherit; font-size: 16px; color: ${l.s.text}; background: ${l.c.background};
        border: 1.5px solid ${l.s.text}33; border-radius: ${Math.max(l.t.radius, 4)}px; outline: none; }
      .sf-input:focus { border-color: ${l.s.accentUi}; box-shadow: 0 0 0 3px ${l.s.accentUi}33; }
      .sf-input[aria-invalid="true"] { border-color: #dc2626; }
      .sf-root a:focus-visible, .sf-root button:focus-visible, .sf-root summary:focus-visible { outline: 2px solid ${l.s.accentUi}; outline-offset: 2px; }
      .sf-root button:disabled { opacity: .55; cursor: not-allowed; }
      /* Photo zoom (ProductView ZoomPhoto, Gallery): click opens the viewer; a mouse hover magnifies under the cursor. */
      .sf-zoom { position: relative; display: block; width: 100%; padding: 0; margin: 0; border: 0; background: none; cursor: zoom-in; overflow: hidden; -webkit-tap-highlight-color: transparent; }
      .sf-zoom img { transition: transform .35s cubic-bezier(.2,.7,.2,1); transform-origin: var(--sf-zo, 50% 50%); }
      .sf-zoom-hint { position: absolute; inset-inline-end: 10px; bottom: 10px; width: 34px; height: 34px; display: grid; place-items: center;
        border-radius: 999px; background: rgba(255,255,255,.88); color: #111; box-shadow: 0 2px 10px rgba(0,0,0,.15); pointer-events: none; transition: opacity .2s ease; }
      @media (hover: hover) and (pointer: fine) {
        .sf-zoom:not(.sf-zoom-tile):hover img { transform: scale(1.9); }
        .sf-zoom-tile:hover img { transform: scale(1.06); }
        .sf-zoom:hover .sf-zoom-hint { opacity: 0; }
      }
      @media (prefers-reduced-motion: reduce) { .sf-zoom img { transition: none; } }
    `}</style>
  )
}
