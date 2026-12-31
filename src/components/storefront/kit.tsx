// Building blocks of the public store, in the look of the wizard's phone preview
// (components/store/PhonePreview.tsx) at web-page size. Only the merchant's real data is shown:
// generic blocks (benefits, how to use, size guide…) say what is true of every Sellio store
// (cash on delivery, WhatsApp confirmation), never something about a given product.
// Buyer-facing text follows the buyer's language (French, English, Arabic: lib/store-i18n.ts, through l.t); the
// merchant's own texts are shown as written. Not the dashboard language.
import Link from 'next/link'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { Banknote, CircleCheck, House, ImageIcon, Layers, MapPin, MessageCircle, PackageCheck, Ruler, Sparkles, Truck } from 'lucide-react'
import { type Colors, type ThemeId } from '@/lib/store-api'
import { EDIT_CSS, EditText, useStoreEdit } from './edit'
import { storeFontStack } from '@/lib/store-font-stack'
import { motionCss, motionOf, type Motion } from '@/lib/store-motion'
import { WEB_THEME, type ThemeTokens } from '@/lib/store-theme'
import { contrastRatio, onColor, resolveColors, type SafeColors } from '@/lib/store-contrast'
import { heroOverlay, heroOf, type Hero as HeroSetting } from '@/lib/store-hero'
import { priceView, type PriceView } from '@/lib/store-price'
import { imageDisplayOf, photoFrame, smartFit, type ImageDisplay, type PhotoSpot } from '@/lib/store-photos'
import { colorOptionOf, swatchColors } from '@/lib/store-colors'
import { announcementHref, announcementOf, socialLinks, socialOf, type SocialNetwork } from '@/lib/store-extras'
import Swatch from './Swatch'
import StoreImg from './StoreImg'
import ZoomButton, { type ZoomStart } from './ZoomButton'
import Stars from './Stars'
import { DesktopNav, NavBurger } from './StoreNav'
import type { NavItem } from '@/lib/store-nav'
import { ratingOf } from '@/lib/store-reviews'
import { STORE_LANGS, STORE_LANG_LABELS, dirOf, fmtMoney, fmtRatingIn, st, stApi, stn, type StoreLang } from '@/lib/store-i18n'
import { BLOCK_TITLES, SIZE_GUIDE_SECTION_ID, benefitItems, howToUseTips, sizeGuideHelp, sizeGuideIntro } from '@/lib/store-blocks'
import { columnLabel, optionName, sizeKey, sizeText } from '@/lib/size-guide'
import {
  colorsOf, isConversion, isSoldOut, profileIdOf, sizeGuideRowIndex, styleOf, themeOf, waLink,
  type PublicCategory, type PublicProduct, type PublicSizeGuide, type PublicStore,
} from '@/lib/storefront'

/**
 * `c`: the merchant's raw colours (fills, borders). `s`: the colours to WRITE with (text, prices, labels, icons),
 * guarded for contrast against their real background (lib/store-contrast.ts). Text never uses `c` directly.
 */
export interface Look {
  store: PublicStore; c: Colors; s: SafeColors; t: ThemeTokens; theme: ThemeId; font: string; base: string; hero: HeroSetting
  /** The store's own theme (lib/store-styles.ts): the new styles (editorial, vitrine, naturel, tech) draw some parts their own
   * way; `theme` is then their family, for everything else. */
  style: ThemeId
  /** « Conversion » theme: `theme` is then 'essentiel' (its look), the COD form is open on the product page. */
  conversion: boolean
  /** How blocks appear while scrolling (stores.motion, lib/store-motion.ts; components/storefront/StoreMotion.tsx). */
  motion: Motion
  /** How product photos are framed (stores.image_display, lib/store-photos.ts): whole photo by default. */
  photos: ImageDisplay
  /** The buyer's language (StoreShell, components/storefront/lang.tsx) and its direction. */
  lang: StoreLang; dir: 'ltr' | 'rtl'
  /** UI text in the buyer's language (key: the French text, lib/store-i18n.ts). Never for the merchant's own texts. */
  tr: (fr: string, vars?: ReadonlyArray<string | number>) => string
  /** Count-dependent UI text (STORE_PLURALS). */
  tn: (fr: string, n: number, vars?: ReadonlyArray<string | number>) => string
  /** A French message from the Sellio API, translated when known. */
  api: (msg: string | null | undefined) => string
  /** An amount: "199 DH" / "199 درهم". */
  money: (n: number) => string
}
/** `lang`: the buyer's language (useStoreLang().lang); French by default (the dashboard's wizard preview). */
export const lookOf = (store: PublicStore, base: string, lang: StoreLang = 'fr'): Look => {
  const theme = themeOf(store)
  const style = styleOf(store)
  const conversion = isConversion(store)
  const c = colorsOf(store)
  return {
    store, c, s: resolveColors(c), t: WEB_THEME[style], theme, style, conversion, motion: motionOf(store.motion), font: storeFontStack(store.font, lang), base, hero: heroOf(store.hero), photos: imageDisplayOf(store.image_display),
    lang, dir: dirOf(lang),
    tr: (fr, vars) => st(lang, fr, vars),
    tn: (fr, n, vars) => stn(lang, fr, n, vars),
    api: (msg) => stApi(lang, msg),
    money: (n) => fmtMoney(lang, n),
  }
}
export const homeHref = (l: Look) => l.base || '/'
export const productHref = (l: Look, p: { slug: string }) => `${l.base}/products/${p.slug}`

// ─── Primitives ──────────────────────────────────────────────────────────────

export function btnStyle(l: Look, extra?: CSSProperties): CSSProperties {
  const { c, s, t, theme } = l
  return {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer',
    background: c.button, color: s.onButton, fontWeight: t.btnWeight, fontSize: t.btnSize, fontFamily: 'inherit',
    padding: t.btnPad, borderRadius: t.btnRadius ?? t.radius, textTransform: t.upper ? 'uppercase' : 'none',
    letterSpacing: t.upper && l.lang !== 'ar' ? (l.style === 'editorial' ? 1.6 : 0.6) : 0,
    boxShadow: theme === 'impact' ? `0 8px 22px ${c.button}55` : l.conversion ? `0 6px 18px ${c.button}40` : l.style === 'tech' ? `0 0 0 1px ${c.button}66, 0 8px 26px ${c.button}44` : 'none',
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
export function Img({ l, src, h, alt = '', ratio, photo, priority }: {
  l: Look; src: string | null | undefined; h?: number; alt?: string; ratio?: string; photo?: PhotoSpot
  /** The page's main photo (Largest Contentful Paint): fetched first, never lazy. */
  priority?: boolean
}) {
  const frame = photo ? photoFrame(l.photos, l.theme, photo) : { ratio, fit: 'cover' as const }
  const natural = !!photo && !frame.ratio
  // Product photos in a fixed frame: filled when their proportions are close to the frame's, else shown whole
  // (lib/store-photos.ts smartFit), so a grid of photos of different shapes still looks even.
  const [size, setSize] = useState<{ w: number; h: number; src: string } | null>(null)
  const smart = !!photo && !!frame.ratio
  const fit = smart ? smartFit(size && size.src === src ? size : null, frame.ratio, l.photos.fill) : frame.fit
  const onSize = (x: { w: number; h: number }) => setSize((o) => (o && o.src === src && o.w === x.w && o.h === x.h ? o : { ...x, src: src ?? '' }))
  const box: CSSProperties = {
    width: '100%', height: frame.ratio || natural ? 'auto' : h, aspectRatio: frame.ratio, borderRadius: l.t.imgRadius, display: 'block',
    // The big photo in its own proportions: never taller than the screen (the whole photo, centred).
    ...(natural && photo === 'main' && { maxHeight: '80vh' }),
  }
  return src
    // The copy that fits the screen (lib/store-image.ts), the original when it has none.
    ? <StoreImg src={src} alt={alt} spot={photo ?? 'banner'} priority={priority} onSize={smart ? onSize : undefined} style={{ ...box, objectFit: fit, background: l.c.secondary }} />
    : <div aria-hidden style={{ ...box, aspectRatio: box.aspectRatio ?? '1 / 1', background: l.c.secondary, display: 'grid', placeItems: 'center', color: l.s.textOnSecondary, opacity: 0.5 }}><ImageIcon size={28} /></div>
}

export function Block({ l, id, title, children, tinted, narrow, style }: { l: Look; id?: string; title?: ReactNode; children: ReactNode; tinted?: boolean; narrow?: boolean; style?: CSSProperties }) {
  return (
    <section id={id} style={{ background: tinted ? l.c.secondary : 'transparent', color: tinted ? l.s.textOnSecondary : undefined, padding: '36px 0', ...style }}>
      <div className="sf-wrap" style={{ maxWidth: narrow ? 760 : undefined }}>
        {title && <h2 data-sf-rv="" style={h2Style(l)}>{title}</h2>}
        <div data-sf-rv="">{children}</div>
      </div>
    </section>
  )
}
// Arabic: no letter spacing (it breaks the joined letters) and no slanted italic.
export const h2Style = (l: Look): CSSProperties => {
  const latin = l.lang !== 'ar'
  switch (l.style) {
    // Magazine: big, tight capitals.
    case 'editorial': return { fontSize: 'clamp(24px, 4vw, 34px)', fontWeight: 800, margin: '0 0 22px', textTransform: latin ? 'uppercase' : 'none', letterSpacing: latin ? -0.5 : 0, lineHeight: 1.05, textAlign: 'start' }
    case 'vitrine': return { fontSize: 24, fontWeight: 900, margin: '0 0 16px', textAlign: 'start' }
    case 'naturel': return { fontSize: 'clamp(24px, 3.4vw, 30px)', fontWeight: 400, margin: '0 0 22px', textAlign: 'center' }
    case 'tech': return { fontSize: 24, fontWeight: 700, margin: '0 0 18px', letterSpacing: latin ? -0.3 : 0, textAlign: 'start' }
  }
  return {
    fontSize: l.theme === 'impact' ? 26 : 22, fontWeight: l.theme === 'elegance' ? 400 : 800, margin: '0 0 18px',
    textTransform: l.theme === 'impact' ? 'uppercase' : 'none', letterSpacing: l.theme === 'elegance' && latin ? 1.5 : 0,
    fontStyle: l.theme === 'elegance' && latin ? 'italic' : 'normal', textAlign: l.theme === 'elegance' ? 'center' : 'start',
  }
}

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
        {v.from && <span style={{ fontWeight: 400, fontSize: size * 0.75, color: text }}>{l.tr('À partir de')} </span>}
        {l.money(v.price)}
      </span>
      {v.compareAt !== null && <s style={{ opacity: 0.7, fontWeight: 400, fontSize: size * 0.8, color: text }}>{l.money(v.compareAt)}</s>}
      {v.percentOff !== null && (
        <span dir="ltr" style={{ alignSelf: 'center', fontSize: Math.max(11, size * 0.7), fontWeight: 800, lineHeight: 1, padding: '4px 7px', borderRadius: l.theme === 'elegance' ? 0 : 999, background: badge, color: fg ? onColor(fg) : l.s.onBadge }}>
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

/** `priority`: one of the first cards of a page without a hero photo (they are then its main images). */
/** How a product card is framed in each style (the older themes keep their look). */
function cardFrame(l: Look): CSSProperties {
  switch (l.style) {
    case 'editorial': return { background: 'transparent', border: 'none', padding: 0, textAlign: 'start' }
    case 'vitrine': return { background: l.c.background, border: `1px solid ${l.s.text}14`, padding: 8, textAlign: 'start', boxShadow: '0 4px 14px rgba(0,0,0,.06)' }
    case 'naturel': return { background: 'transparent', border: 'none', padding: 0, textAlign: 'center' }
    case 'tech': return { background: l.c.secondary, border: `1px solid ${l.c.primary}2e`, padding: 10, textAlign: 'start' }
  }
  return {
    background: l.theme === 'essentiel' ? l.c.background : 'transparent',
    border: l.theme === 'essentiel' ? `1px solid ${l.c.secondary}` : 'none', padding: l.theme === 'essentiel' ? 8 : 0,
    textAlign: l.theme === 'elegance' ? 'center' : 'start',
  }
}

export function ProductCard({ l, p, priority }: { l: Look; p: PublicProduct; priority?: boolean }) {
  const view = priceView(p)
  const soldOut = isSoldOut(p)
  const center = l.theme === 'elegance' || l.style === 'naturel'
  const onTint = l.style === 'tech'
  return (
    <Link href={productHref(l, p)} className="sf-card" data-sf-rv="" style={{
      display: 'block', color: onTint ? l.s.textOnSecondary : 'inherit', textDecoration: 'none', borderRadius: l.t.radius, position: 'relative', ...cardFrame(l),
    }}>
      <Img l={l} src={p.images?.[0]} photo="card" alt={p.name} priority={priority} />
      {p.pack && <span style={{ position: 'absolute', top: 12, insetInlineEnd: 12, display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 700, padding: '4px 8px', borderRadius: 999, background: l.s.fill, color: l.s.onFill }}><Layers size={12} aria-hidden />{l.tn('Pack · {0} articles', p.pack.count)}</span>}
      {soldOut && <span style={{ position: 'absolute', top: 12, insetInlineStart: 12, fontSize: 11, fontWeight: 700, padding: '4px 8px', borderRadius: 999, background: l.s.text, color: l.s.onText }}>{l.tr('Épuisé')}</span>}
      {/* Vitrine: the discount stands on the photo, as in promo shops. */}
      {l.style === 'vitrine' && !soldOut && view.percentOff !== null && <span dir="ltr" style={{ position: 'absolute', top: 14, insetInlineStart: 14, fontSize: 12, fontWeight: 900, padding: '4px 8px', borderRadius: 6, background: l.s.badge, color: l.s.onBadge }}>-{view.percentOff}%</span>}
      <div style={l.style === 'editorial' ? {
        fontSize: 12.5, fontWeight: 600, marginTop: 12, lineHeight: 1.35, textTransform: l.lang !== 'ar' ? 'uppercase' : 'none', letterSpacing: l.lang !== 'ar' ? 0.8 : 0,
        overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
      } : { fontSize: l.style === 'naturel' ? 15 : 14, fontWeight: l.theme === 'elegance' ? 400 : 600, marginTop: 10, lineHeight: 1.3, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{p.name}</div>
      <CardRating l={l} p={p} center={center} />
      <div style={{ marginTop: 4 }}><Price l={l} v={l.style === 'vitrine' ? { ...view, percentOff: null } : view} size={l.style === 'vitrine' ? 16 : 15} on={onTint ? 'secondary' : 'background'} /></div>
      <CardSwatches l={l} p={p} />
      {/* « Conversion »: the order button of the card (the whole card opens the product, where the form is open). */}
      {l.conversion && !soldOut && (
        <span aria-hidden style={{
          display: 'block', marginTop: 8, padding: '9px 8px', borderRadius: Math.max(l.t.radius - 4, 6), background: l.c.button, color: l.s.onButton,
          border: l.s.buttonEdge ? `1.5px solid ${l.s.buttonEdge}` : 'none', fontSize: 13, fontWeight: 800, textAlign: 'center', lineHeight: 1.2,
        }}>{l.tr('Commander')}</span>
      )}
    </Link>
  )
}

/** Stars + count of the published reviews on a card (Lot C). Nothing without a review. */
function CardRating({ l, p, center }: { l: Look; p: PublicProduct; center: boolean }) {
  const r = ratingOf(p.rating)
  if (!r) return null
  return (
    <div aria-label={l.tr('Note {0} sur 5, {1}', [fmtRatingIn(l.lang, r.avg), l.tn('{0} avis', r.count)])} style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 4, fontSize: 12, justifyContent: center ? 'center' : 'flex-start' }}>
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
    <div aria-label={l.tn('{0} couleurs : {1}', def.values.length, [def.values.length, def.values.join(', ')])} title={def.values.join(', ')} style={{
      display: 'flex', alignItems: 'center', gap: 5, marginTop: 6, justifyContent: l.theme === 'elegance' || l.style === 'naturel' ? 'center' : 'flex-start',
    }}>
      {shown.map((v) => <Swatch key={v} colors={swatchColors(def, v)} size={14} bg={bg} />)}
      {more > 0 && <span style={{ fontSize: 12, opacity: 0.75, fontWeight: 600 }}>+{more}</span>}
    </div>
  )
}

export function ProductRow({ l, id, title, products, priorityCount = 0 }: { l: Look; id: string; title: string; products: PublicProduct[]; priorityCount?: number }) {
  if (!products.length) return null
  return (
    <Block l={l} id={id} title={title}>
      <div className="sf-grid">{products.map((p, i) => <ProductCard key={p.id} l={l} p={p} priority={i < priorityCount} />)}</div>
    </Block>
  )
}

// ─── Header / footer / floating WhatsApp ─────────────────────────────────────

/**
 * Store header. `onLang`: the language switcher (FR · EN · ع), next to the cart; on « elegance » (centred name) it sits
 * on the other side of the name, so the name stays centred.
 */
export function Header({ l, cart, onLang, nav = [] }: { l: Look; cart?: ReactNode; onLang?: (lang: StoreLang) => void
  /** The menu (lib/store-nav.ts): ☰ side panel on a phone, a row of categories on a computer. Empty: no menu. */
  nav?: NavItem[]
}) {
  const { c, s, theme, store } = l
  // Vitrine (impact family) keeps a white header: its colour is in the promo banner below.
  const bold = theme === 'impact' && l.style !== 'vitrine'
  const bg = bold ? c.primary : c.background
  const fg = bold ? s.onPrimary : s.text
  const elegance = theme === 'elegance'
  const latin = l.lang !== 'ar'
  const nameStyle: CSSProperties = l.style === 'editorial'
    ? { fontWeight: 800, fontSize: 17, letterSpacing: latin ? 3 : 0, textTransform: latin ? 'uppercase' : 'none' }
    : l.style === 'naturel' ? { fontWeight: 400, fontSize: 23 }
    : l.style === 'tech' ? { fontWeight: 800, fontSize: 19, letterSpacing: latin ? -0.3 : 0 }
    : { fontWeight: elegance ? 400 : 800, fontSize: elegance ? 22 : 19, letterSpacing: elegance && latin ? 3 : 0, textTransform: elegance ? 'uppercase' : 'none' }
  const line = theme === 'essentiel' || l.style === 'vitrine' ? `1px solid ${l.style === 'tech' ? `${c.primary}26` : l.style === 'vitrine' ? `${s.text}14` : c.secondary}` : elegance ? `1px solid ${s.text}22` : 'none'
  // With a menu, a phone gets the language switcher inside the menu (the header keeps room for the store's name).
  const switcher = onLang && <span className={nav.length ? 'sf-lang-desk' : undefined}><LangSwitcher l={l} fg={fg} bg={bg} onChange={onLang} /></span>
  const burger = nav.length > 0 && <NavBurger l={l} tree={nav} fg={fg} onLang={onLang} />
  return (
    <header style={{ position: 'sticky', top: 0, zIndex: 30, background: bg, color: fg, borderBottom: line }}>
      <div className="sf-wrap" style={{ display: 'flex', alignItems: 'center', justifyContent: elegance ? 'center' : 'flex-start', gap: 12, minHeight: 64, position: 'relative' }}>
        {elegance && (switcher || burger) && <div style={{ position: 'absolute', insetInlineStart: 20, top: '50%', transform: 'translateY(-50%)', display: 'flex', alignItems: 'center', gap: 4 }}>{burger}{switcher}</div>}
        {!elegance && burger && <div style={{ marginInlineEnd: -6 }}>{burger}</div>}
        <Link href={homeHref(l)} className={elegance && (switcher || cart) ? (nav.length ? 'sf-brand-c sf-brand-menu' : 'sf-brand-c') : undefined} style={{
          display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, color: 'inherit', textDecoration: 'none',
        }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {store.logo_url && <img src={store.logo_url} alt="" style={{ width: 36, height: 36, borderRadius: 8, objectFit: 'cover' }} />}
          <span style={{ ...nameStyle, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}><EditText k="store.name" value={store.name} placeholder="Nom de la boutique" max={60} /></span>
        </Link>
        {elegance
          ? cart && <div style={{ position: 'absolute', insetInlineEnd: 20, top: '50%', transform: 'translateY(-50%)' }}>{cart}</div>
          : (switcher || cart) && <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, marginInlineStart: 'auto' }}>{switcher}{cart}</div>}
      </div>
      <DesktopNav l={l} tree={nav} fg={fg} bg={bg} />
    </header>
  )
}

/**
 * FR · EN · ع: one toggle button per language (aria-pressed), in the header's own colours (fg is the header's
 * contrast-safe text colour on bg): the chosen one is filled with fg, the others are fg on bg.
 */
export function LangSwitcher({ l, fg, bg, onChange }: { l: Look; fg: string; bg: string; onChange: (lang: StoreLang) => void }) {
  return (
    <div role="group" aria-label={l.tr('Langue')} style={{ display: 'inline-flex', alignItems: 'center', gap: 2, padding: 2, borderRadius: 999, border: `1px solid ${fg}40` }}>
      {STORE_LANGS.map((x) => {
        const on = x === l.lang
        return (
          <button key={x} type="button" lang={x} aria-pressed={on} aria-label={`${STORE_LANG_LABELS[x].name} (${STORE_LANG_LABELS[x].short})`} title={STORE_LANG_LABELS[x].name}
            onClick={() => { if (!on) onChange(x) }}
            style={{
              minWidth: 30, height: 28, padding: '0 7px', borderRadius: 999, border: 'none', cursor: on ? 'default' : 'pointer',
              font: 'inherit', fontFamily: x === 'ar' ? "var(--sf-font-cairo), 'Noto Sans Arabic', system-ui, sans-serif" : 'inherit',
              fontSize: x === 'ar' ? 14 : 12, fontWeight: 700, lineHeight: 1, letterSpacing: 0, textTransform: 'none',
              background: on ? fg : 'transparent', color: on ? bg : fg, display: 'inline-grid', placeItems: 'center',
            }}>{STORE_LANG_LABELS[x].short}</button>
        )
      })}
    </div>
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
        {wa && <div><a href={wa} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit' }}>{l.tr('Nous écrire sur WhatsApp')}</a></div>}
        {social.length > 0 && (
          <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 10, marginTop: 12 }}>
            {social.map((x) => (
              <a key={x.network} href={x.url} target="_blank" rel="noopener noreferrer me" aria-label={l.tr('{0} sur {1}', [store.name, x.label])} title={x.label}
                style={{ width: 40, height: 40, borderRadius: 999, display: 'grid', placeItems: 'center', color: 'inherit', border: `1.5px solid ${l.s.textOnSecondary}55` }}>
                <SocialIcon network={x.network} />
              </a>
            ))}
          </div>
        )}
        <div style={{ opacity: 0.6, fontSize: 12, marginTop: 10 }}>{l.tr('Paiement à la livraison')} · © {new Date().getFullYear()} {store.name}</div>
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
  const href = waLink(l.store.whatsapp, l.tr('Bonjour {0}, ', [l.store.name]))
  if (!href) return null
  return (
    // .sf-wa: moved up above the mobile order bar while it shows (StoreStyles, StickyOrderBar).
    <a className="sf-wa" href={href} target="_blank" rel="noopener noreferrer" aria-label={l.tr('Nous écrire sur WhatsApp')} style={{
      position: 'fixed', insetInlineEnd: 18, bottom: 18, zIndex: 40, width: 56, height: 56, borderRadius: 999, background: '#25d366', color: '#fff',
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
  const w = useHeroWords(l)
  switch (l.style) {
    case 'editorial': case 'vitrine': case 'naturel': case 'tech': return <StyledHero l={l} image={image} w={w} />
  }
  const { c, s, t, theme } = l
  const bg = theme === 'impact' ? c.primary : theme === 'essentiel' ? c.secondary : c.background
  const solidFg = theme === 'impact' ? s.onPrimary : theme === 'essentiel' ? s.textOnSecondary : s.text
  const o = image ? heroOverlay(l.hero) : null
  return (
    <section data-hero={image ? `${l.hero.mode}-${l.hero.opacity}` : 'solid'} style={o ? {
      position: 'relative', overflow: 'hidden', color: o.text, backgroundColor: c.secondary,
      minHeight: 'clamp(320px, 52vh, 560px)', display: 'flex', alignItems: 'center',
    } : { background: bg, color: solidFg }}>
      {/* A real <img> (not a CSS background): the browser finds it in the HTML and fetches it first (the page's main image). */}
      {o && image && <StoreImg src={image} spot="hero" priority style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center' }} />}
      {o && <div aria-hidden style={{ position: 'absolute', inset: 0, background: o.layer }} />}
      {o?.scrim && <div aria-hidden style={{ position: 'absolute', inset: 0, background: o.scrim }} />}
      <HeroPhotoButton />
      <div className="sf-wrap" style={{
        position: 'relative', width: '100%', padding: t.heroPad, textAlign: theme === 'essentiel' ? 'start' : 'center', maxWidth: theme === 'elegance' ? 900 : undefined,
        textShadow: o?.shadow,
      }}>
        <h1 style={{
          fontSize: `clamp(${Math.round(t.h1 * 0.7)}px, 6vw, ${t.h1}px)`, fontWeight: theme === 'elegance' ? 400 : 900, lineHeight: 1.1, margin: '0 0 14px',
          fontStyle: theme === 'elegance' ? 'italic' : 'normal', textTransform: theme === 'impact' ? 'uppercase' : 'none',
        }}>{w.title}</h1>
        {w.text && <p style={{ margin: '0 0 22px', opacity: 0.85 }}>{w.text}</p>}
        <a href="#catalogue" data-sf-btn="" style={btnStyle(l, { textShadow: 'none' })}>{w.cta}</a>
      </div>
    </section>
  )
}

/**
 * The hero's words: the merchant's own (stores.hero title / text / cta, written on the store in the editor), else the
 * defaults (store name, « Ville · Paiement à la livraison », « Commander — paiement à la livraison »). In the editor each
 * one is written in place (EditText); on the public store they are plain text.
 */
type HeroWords = { title: ReactNode; text: ReactNode; cta: ReactNode }
function useHeroWords(l: Look): HeroWords {
  const { store, hero } = l
  const editing = useStoreEdit() !== null
  const title = hero.title || store.name
  const text = hero.text ?? (store.city ? l.tr('{0} · Paiement à la livraison', [store.city]) : '')
  const cta = hero.cta || l.tr('Commander — paiement à la livraison')
  return {
    title: <EditText k="hero.title" value={title} placeholder="Titre de la bannière" max={80} />,
    text: text || editing ? <EditText k="hero.text" value={text} placeholder="Une phrase sous le titre" max={160} /> : null,
    cta: <EditText k="hero.cta" value={cta} placeholder="Texte du bouton" max={40} />,
  }
}

/** Editor only: « Changer la photo » on the hero (the public store draws nothing). */
function HeroPhotoButton() {
  const edit = useStoreEdit()
  if (!edit) return null
  return (
    <button type="button" data-edit-ui="" className="sf-slot" onClick={(e) => { e.preventDefault(); e.stopPropagation(); edit.act('photo:hero') }}
      style={{ position: 'absolute', top: 12, insetInlineEnd: 12, zIndex: 4, background: 'rgba(255,255,255,.92)' }}>
      <ImageIcon size={15} /> {edit.ui('Changer la photo')}
    </button>
  )
}

/**
 * The banner of the 4 new styles: Éditorial (huge capitals beside a tall photo), Vitrine (a coloured promo band), Naturel (an
 * arch-shaped photo over a soft title), Tech (dark, the photo on a glow). Same words as the classic hero (useHeroWords).
 */
function StyledHero({ l, image, w }: { l: Look; image: string | null; w: HeroWords }) {
  const { c, s } = l
  const latin = l.lang !== 'ar'
  const button = <a href="#catalogue" data-sf-btn="" style={btnStyle(l)}>{w.cta}</a>
  const photo = (style: CSSProperties) => image
    ? <StoreImg src={image} spot="hero" priority style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', ...style }} />
    : <div aria-hidden style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', background: c.secondary, color: s.textOnSecondary, opacity: 0.6, ...style }}><ImageIcon size={36} /></div>
  if (l.style === 'editorial') return (
    <section data-hero="editorial" style={{ background: c.background, color: s.text, position: 'relative' }}>
      <div className="sf-wrap sf-hero-ed">
        <div>
          <h1 style={{ fontSize: 'clamp(44px, 8.6vw, 92px)', fontWeight: 900, lineHeight: 0.92, margin: '0 0 18px', letterSpacing: latin ? -2 : 0, textTransform: latin ? 'uppercase' : 'none', overflowWrap: 'anywhere' }}>{w.title}</h1>
          {w.text && <p style={{ margin: '0 0 24px', fontSize: 16, opacity: 0.75, maxWidth: 460 }}>{w.text}</p>}
          {button}
        </div>
        <div className="sf-hero-ed-img" style={{ position: 'relative' }}>{photo({ aspectRatio: '4 / 5', height: 'auto' })}<HeroPhotoButton /></div>
      </div>
    </section>
  )
  if (l.style === 'vitrine') return (
    <section data-hero="vitrine" style={{ padding: '18px 0 6px' }}>
      <div className="sf-wrap">
        <div className="sf-hero-vt" style={{ background: `linear-gradient(115deg, ${c.button} 0%, ${c.primary} 100%)`, color: s.onButton, borderRadius: 18 }}>
          <div style={{ padding: 'clamp(22px, 4vw, 44px)' }}>
            <h1 style={{ fontSize: 'clamp(30px, 5vw, 50px)', fontWeight: 900, lineHeight: 1.02, margin: '0 0 12px' }}>{w.title}</h1>
            {w.text && <p style={{ margin: '0 0 20px', fontSize: 15.5, opacity: 0.92 }}>{w.text}</p>}
            <a href="#catalogue" data-sf-btn="" style={btnStyle(l, { background: s.onButton, color: c.button, border: 'none', boxShadow: '0 8px 20px rgba(0,0,0,.18)' })}>{w.cta}</a>
          </div>
          <div className="sf-hero-vt-img" style={{ position: 'relative' }}>{photo({ borderRadius: 14 })}<HeroPhotoButton /></div>
        </div>
      </div>
    </section>
  )
  if (l.style === 'naturel') return (
    <section data-hero="naturel" style={{ background: c.background, color: s.text, padding: '26px 0 40px' }}>
      <div className="sf-wrap" style={{ textAlign: 'center' }}>
        <div style={{ position: 'relative', width: 'min(100%, 560px)', margin: '0 auto' }}><div className="sf-hero-arch" style={{ background: c.secondary }}>{photo({})}</div><HeroPhotoButton /></div>
        <h1 style={{ fontSize: 'clamp(30px, 5vw, 48px)', fontWeight: 400, lineHeight: 1.12, margin: '26px auto 12px', maxWidth: 760 }}>{w.title}</h1>
        {w.text && <p style={{ margin: '0 auto 24px', fontSize: 16, opacity: 0.78, maxWidth: 560 }}>{w.text}</p>}
        {button}
      </div>
    </section>
  )
  // Tech
  return (
    <section data-hero="tech" style={{ background: c.background, color: s.text, overflow: 'hidden' }}>
      <div className="sf-wrap sf-hero-tech">
        <div>
          <h1 style={{ fontSize: 'clamp(34px, 5.6vw, 58px)', fontWeight: 800, lineHeight: 1.02, margin: '0 0 14px', letterSpacing: latin ? -1.2 : 0 }}>{w.title}</h1>
          {w.text && <p style={{ margin: '0 0 24px', fontSize: 16, opacity: 0.72, maxWidth: 480 }}>{w.text}</p>}
          {button}
        </div>
        <div style={{ position: 'relative', borderRadius: 22, padding: 18, background: `radial-gradient(circle at 50% 45%, ${c.primary}55 0%, ${c.secondary} 62%)`, border: `1px solid ${c.primary}33` }}>
          {photo({ aspectRatio: '1 / 1', height: 'auto', objectFit: 'contain', borderRadius: 14, background: 'transparent' })}
          <HeroPhotoButton />
        </div>
      </div>
    </section>
  )
}

// ─── Categories / banners ────────────────────────────────────────────────────

/**
 * « Catégories »: the menu's top categories as photo tiles, as big stores show « Homme / Femme ». Up to 4: big tiles
 * side by side; more: a row that scrolls. The photo is the merchant's category photo, else one of its products'.
 */
export function CategoryTiles({ l, tree, selected, onSelect }: { l: Look; tree: NavItem[]; selected: string | null; onSelect: (id: string | null) => void }) {
  if (!tree.length) return null
  if (l.style === 'vitrine' || l.style === 'naturel') return <CategoryCircles l={l} tree={tree} selected={selected} onSelect={onSelect} />
  const big = tree.length <= 4
  const r = l.theme === 'elegance' || l.style === 'editorial' ? 2 : Math.max(l.t.imgRadius, 10)
  return (
    <Block l={l} id="categories" title={l.tr('Catégories')}>
      <div className={big ? `sf-cat-big sf-cat-${tree.length}` : 'sf-cat-row'}>
        {tree.map((cat) => {
          const on = selected === cat.id || cat.children.some((k) => k.id === selected)
          return (
            <button key={cat.id} type="button" onClick={() => onSelect(on ? null : cat.id)} aria-pressed={on} className="sf-cat-tile"
              style={{ position: 'relative', border: 'none', padding: 0, cursor: 'pointer', font: 'inherit', textAlign: 'start', borderRadius: r, overflow: 'hidden', background: l.c.secondary, color: '#fff',
                boxShadow: on ? `0 0 0 3px ${l.c.background}, 0 0 0 5px ${l.s.buttonEdge ?? l.c.button}` : 'none' }}>
              {cat.image
                ? <StoreImg src={cat.image} alt="" spot={big ? 'card' : 'thumb'} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
                : <span aria-hidden style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: `linear-gradient(140deg, ${l.c.primary}, ${l.c.button})`, color: l.s.onPrimary, fontSize: 56, fontWeight: 900, opacity: 0.9 }}>{cat.name.charAt(0).toUpperCase()}</span>}
              <span aria-hidden style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,0,0,0) 35%, rgba(0,0,0,.62) 100%)' }} />
              <span style={{ position: 'absolute', insetInline: 14, bottom: 14, display: 'grid', gap: 4, textShadow: '0 1px 8px rgba(0,0,0,.35)' }}>
                <span style={{ fontWeight: l.theme === 'elegance' ? 500 : 800, fontSize: big ? 'clamp(18px, 3.2vw, 26px)' : 15, lineHeight: 1.15,
                  textTransform: (l.theme === 'elegance' || l.style === 'editorial') && l.lang !== 'ar' ? 'uppercase' : 'none', letterSpacing: (l.theme === 'elegance' || l.style === 'editorial') && l.lang !== 'ar' ? 2 : 0 }}><EditText k={`category:${cat.id}`} value={cat.name} placeholder="Nom" max={60} /></span>
                {big && <span style={{ fontSize: 13, opacity: 0.9, display: 'inline-flex', alignItems: 'center', gap: 6 }}>{l.tn('{0} produits', cat.count)}<span className="sf-flip" aria-hidden>→</span></span>}
              </span>
            </button>
          )
        })}
      </div>
    </Block>
  )
}

/** Vitrine and Naturel: the categories as round photos with their name under them, in a row that scrolls. */
function CategoryCircles({ l, tree, selected, onSelect }: { l: Look; tree: NavItem[]; selected: string | null; onSelect: (id: string | null) => void }) {
  return (
    <Block l={l} id="categories" title={l.tr('Catégories')}>
      <div className="sf-cat-circles" style={{ justifyContent: l.style === 'naturel' && tree.length <= 5 ? 'center' : 'flex-start' }}>
        {tree.map((cat) => {
          const on = selected === cat.id || cat.children.some((k) => k.id === selected)
          return (
            <button key={cat.id} type="button" onClick={() => onSelect(on ? null : cat.id)} aria-pressed={on} className="sf-cat-circle">
              <span className="sf-cat-dot" style={{ background: l.c.secondary, boxShadow: on ? `0 0 0 3px ${l.c.background}, 0 0 0 5px ${l.s.buttonEdge ?? l.c.button}` : `0 0 0 1px ${l.s.text}14` }}>
                {cat.image
                  ? <StoreImg src={cat.image} alt="" spot="thumb" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  : <span aria-hidden style={{ fontSize: 30, fontWeight: 800, color: l.s.textOnSecondary }}>{cat.name.charAt(0).toUpperCase()}</span>}
              </span>
              <span style={{ fontSize: 13.5, fontWeight: 700, lineHeight: 1.2 }}><EditText k={`category:${cat.id}`} value={cat.name} placeholder="Nom" max={60} /></span>
            </button>
          )
        })}
      </div>
    </Block>
  )
}

/** « Bannières »: the merchant's category photos as wide promo tiles. No photo → nothing (no stock image). */
export function Banners({ l, tree, categories, onSelect }: { l: Look; tree: NavItem[]; categories: PublicCategory[]; onSelect: (id: string) => void }) {
  const photo = new Map(categories.filter((c) => c.image_url).map((c) => [c.id, c.image_url!]))
  const withPhoto = tree.flatMap((t) => [t, ...t.children]).filter((x) => photo.has(x.id)).slice(0, 3)
  if (!withPhoto.length) return null
  return (
    <Block l={l} id="bannieres">
      <div className="sf-banners">
        {withPhoto.map((cat) => (
          <button key={cat.id} type="button" onClick={() => onSelect(cat.id)} style={{ position: 'relative', border: 'none', padding: 0, cursor: 'pointer', background: 'none', textAlign: 'start', font: 'inherit' }}>
            <Img l={l} src={photo.get(cat.id)} ratio="16 / 7" alt={cat.name} />
            <span style={{ position: 'absolute', insetInlineStart: 16, bottom: 16, ...btnStyle(l, { padding: '10px 16px', fontSize: 13 }) }}>{cat.name}</span>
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
  // The merchant's own delivery text (benefitItems puts it in the third card) is shown as written.
  const own = l.store.delivery_text?.trim()
  const items = benefitItems(l.store.delivery_text).map((b) => ({
    icon: BENEFIT_ICON[b.key], title: l.tr(b.title), text: b.key === 'delivery' && own ? b.text : l.tr(b.text),
  }))
  return <Block l={l} id="avantages" title={l.tr(BLOCK_TITLES.benefits)} tinted><Cards l={l} items={items} /></Block>
}

export function HowItWorks({ l }: { l: Look }) {
  const steps = [
    { n: 1, title: l.tr('Vous commandez en 30 secondes'), text: l.tr('Nom, téléphone, ville et adresse : c’est tout.') },
    { n: 2, title: l.tr('Nous confirmons sur WhatsApp'), text: l.tr('Vous recevez un message pour valider la commande.') },
    { n: 3, title: l.tr('Vous payez à la livraison'), text: l.tr('Le livreur vous remet le colis, vous payez à ce moment-là.') },
  ]
  return (
    <Block l={l} id="comment-ca-marche" title={l.tr('Comment ça marche')}>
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
 * The merchant's table (sizes × measurements in cm), used by
 * the modal: sticky size column, horizontal scroll, row of the chosen size highlighted, sold-out sizes
 * marked « épuisé », then « Comment mesurer » (text, image).
 */
export function SizeGuideTable({ l, data, onPick }: {
  l: Look; data: SizeGuideTableData
  /** A size in stock is chosen by tapping its row. */
  onPick: (size: string) => void
}) {
  const { c, s } = l
  const { guide, sizeLabel, chosen, soldOut } = data
  const current = sizeGuideRowIndex(guide, chosen)
  const line = `1px solid ${s.text}1f`
  const cell: CSSProperties = { padding: '10px 12px', borderBottom: line, textAlign: 'center', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }
  const sticky: CSSProperties = { position: 'sticky', insetInlineStart: 0, zIndex: 1, textAlign: 'start', fontWeight: 700 }
  return (
    <div>
      <p style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 600 }}>{l.tr('Touchez votre taille pour la choisir.')}</p>
      <div tabIndex={0} role="region" aria-label={l.tr('Tableau des tailles, défilement horizontal')} style={{ overflowX: 'auto', border: line, borderRadius: Math.max(l.t.radius, 6) }}>
        <table style={{ borderCollapse: 'separate', borderSpacing: 0, width: '100%', fontSize: 14 }}>
          <thead>
            <tr>
              <th scope="col" style={{ ...cell, ...sticky, background: c.secondary, color: s.textOnSecondary }}>{optionName(sizeLabel, l.lang)}</th>
              {guide.columns.map((col) => <th key={col.key} scope="col" style={{ ...cell, background: c.secondary, color: s.textOnSecondary, fontWeight: 700 }}>{columnLabel(col, l.lang)}</th>)}
            </tr>
          </thead>
          <tbody>
            {guide.rows.map((r, i) => {
              const on = i === current
              const out = soldOut.has(sizeKey(r.size))
              const bg = on ? s.fill : c.background
              const fg = on ? s.onFill : s.text
              return (
                <tr key={r.size} aria-current={on ? 'true' : undefined} onClick={!out ? () => onPick(r.size) : undefined} style={{ background: bg, color: fg, fontWeight: on ? 700 : 400, cursor: !out ? 'pointer' : undefined }}>
                  <th scope="row" style={{ ...cell, ...sticky, background: bg, color: fg }}>
                    {!out
                      ? <button type="button" aria-pressed={on} style={{ font: 'inherit', color: 'inherit', background: 'none', border: `1.5px solid ${on ? s.onFill : `${s.text}55`}`, borderRadius: 8, minWidth: 44, minHeight: 36, padding: '4px 10px', cursor: 'pointer' }}>{sizeText(r.size, l.lang)}</button>
                      : sizeText(r.size, l.lang)}
                    {out && <span style={{ marginInlineStart: 6, fontSize: 11, fontWeight: 600, opacity: 0.75, textTransform: 'lowercase' }}>{l.tr('épuisé')}</span>}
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
          <h3 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 700 }}>{l.tr('Comment mesurer')}</h3>
          {guide.how_to_measure && <p style={{ margin: 0, lineHeight: 1.6, whiteSpace: 'pre-line', fontSize: 14, opacity: 0.9 }}>{guide.how_to_measure}</p>}
          {guide.image_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={guide.image_url} alt={l.tr('Comment prendre les mesures')} loading="lazy"
              style={{ display: 'block', width: '100%', maxWidth: 420, height: 'auto', marginTop: 12, borderRadius: l.t.imgRadius, background: c.secondary }} />
          )}
        </div>
      )}
    </div>
  )
}

/**
 * « Guide des tailles » section, where there is no guide (a product with one has it beside its sizes: SizeGuideModal):
 * how to choose (by niche), plus the sizes this product really comes in (product page).
 */
export function SizeGuide({ l, sizes }: { l: Look; sizes?: Array<{ name: string; values: Array<{ value: string; available: boolean }> }> }) {
  const wa = waLink(l.store.whatsapp, l.tr('Bonjour, j’ai une question sur les tailles : '))
  return (
    <Block l={l} id={SIZE_GUIDE_SECTION_ID} title={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Ruler size={20} />{l.tr(BLOCK_TITLES.size_guide)}</span>} narrow>
      <p style={{ margin: '0 0 12px', lineHeight: 1.6 }}>
        {l.tr(sizeGuideIntro(profileIdOf(l.store)))}{' '}
        {wa ? <a href={wa} target="_blank" rel="noopener noreferrer" style={{ color: l.s.accent, fontWeight: 700 }}>{l.tr(sizeGuideHelp(true))}</a> : l.tr(sizeGuideHelp(false))}
      </p>
      {sizes?.map((o) => (
        <div key={o.name} style={{ marginTop: 10 }}>
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}>{l.tr('{0} : choix disponibles', [optionName(o.name, l.lang)])}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {o.values.map((v) => (
              <span key={v.value} style={{ fontSize: 13, padding: '5px 10px', borderRadius: l.t.radius, border: `1px solid ${l.s.text}33`, opacity: v.available ? 1 : 0.4, textDecoration: v.available ? 'none' : 'line-through' }}>{sizeText(v.value, l.lang)}</span>
            ))}
          </div>
        </div>
      ))}
    </Block>
  )
}

/** « Conseils d’utilisation »: general care advice by niche (the product's own advice is in its description). */
export function HowToUse({ l }: { l: Look }) {
  const tips = howToUseTips(profileIdOf(l.store), !!waLink(l.store.whatsapp)).map((x) => l.tr(x))
  return (
    <Block l={l} id="conseils" title={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Sparkles size={20} />{l.tr(BLOCK_TITLES.how_to_use)}</span>} narrow>
      <ul style={{ margin: 0, paddingInlineStart: 20, lineHeight: 1.8 }}>{tips.map((x) => <li key={x}>{x}</li>)}</ul>
    </Block>
  )
}

export function Trust({ l }: { l: Look }) {
  const items = [
    { icon: <Banknote size={18} strokeWidth={1.8} />, text: l.tr('Paiement à la livraison') },
    { icon: <CircleCheck size={18} strokeWidth={1.8} />, text: l.tr('Confirmation sur WhatsApp') },
    { icon: <PackageCheck size={18} strokeWidth={1.8} />, text: l.tr('Rien à payer en ligne') },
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
    { q: l.tr('Comment se passe la livraison ?'), a: store.delivery_text?.trim() || l.tr('Après votre commande, nous vous contactons sur WhatsApp pour confirmer l’adresse et la livraison.') },
    { q: l.tr('Comment payer ?'), a: l.tr('En espèces, à la livraison, quand vous recevez votre colis. Aucun paiement en ligne n’est demandé.') },
    { q: l.tr('Comment ma commande est-elle confirmée ?'), a: l.tr('Vous recevez un message WhatsApp au numéro indiqué dans le formulaire pour confirmer votre commande.') },
  ]
  if (store.return_text?.trim()) qa.push({ q: l.tr('Puis-je retourner un produit ?'), a: store.return_text.trim() })
  else if (wa) qa.push({ q: l.tr('Une autre question ?'), a: l.tr('Écrivez-nous sur WhatsApp, nous vous répondons.') })
  return (
    <Block l={l} id="faq" title={l.tr('Questions fréquentes')} narrow>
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, marginBottom: 8 }}><Truck size={18} /> {l.tr('Livraison et retours')}</div>
        {store.delivery_text && <p style={{ margin: '0 0 8px', whiteSpace: 'pre-line' }}>{store.delivery_text}</p>}
        {store.return_text && <p style={{ margin: '0 0 8px', opacity: 0.85, whiteSpace: 'pre-line' }}>{store.return_text}</p>}
        {store.city && <div style={{ opacity: 0.75, display: 'flex', alignItems: 'center', gap: 6 }}><MapPin size={15} strokeWidth={1.8} />{store.city}</div>}
      </div>
    </Block>
  )
}

export function Gallery({ l, images, onOpen }: { l: Look; images: string[]; onOpen?: (index: number, start: ZoomStart) => void }) {
  if (images.length < 2) return null
  return (
    <Block l={l} id="galerie" title={l.tr('Photos')}>
      <div className="sf-gallery">{images.slice(0, 10).map((u, i) => onOpen
        ? <ZoomButton key={u} label={l.tr('Agrandir la photo {0}', [i + 1])} radius={l.t.imgRadius} onOpen={(start) => onOpen(i, start)}>
            <Img l={l} src={u} photo="card" />
          </ZoomButton>
        : <Img key={u} l={l} src={u} photo="card" />)}</div>
    </Block>
  )
}

export function PreviewBanner({ l }: { l: Look }) {
  // « Aperçu » in bold: the start of the sentence, up to its colon, in every language.
  const text = l.tr('Aperçu : seul vous voyez cette boutique tant qu’elle n’est pas en ligne. Les commandes y sont désactivées.')
  const lead = l.tr('Aperçu')
  const rest = text.startsWith(lead) ? text.slice(lead.length) : null
  return (
    <div role="status" style={{ background: '#fef3c7', color: '#78350f', padding: '10px 16px', fontSize: 14, textAlign: 'center', fontFamily: l.lang === 'ar' ? l.font : 'system-ui, sans-serif' }}>
      {rest !== null ? <><strong>{lead}</strong>{rest}</> : text}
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
  const editing = useStoreEdit() !== null
  if (!a.enabled) return null
  // Vitrine keeps a white header (Header): its band follows the Essentiel rule.
  const { bg, fg } = announcementBand(l.c, l.s, l.style === 'vitrine' ? 'essentiel' : l.theme)
  if (editing) return <div role="region" aria-label={l.tr('Annonce')} style={{ background: bg, color: fg }}><div style={{ display: 'block', padding: '9px 16px', fontSize: 13.5, fontWeight: 600, lineHeight: 1.4, textAlign: 'center', color: fg }}><EditText k="announcement.text" value={a.text} placeholder="Votre annonce" max={120} /></div></div>
  const link = announcementHref(a, l.base)
  const box: CSSProperties = { display: 'block', padding: '9px 16px', fontSize: 13.5, fontWeight: 600, lineHeight: 1.4, textAlign: 'center', color: fg, overflowWrap: 'anywhere' }
  return (
    <div role="region" aria-label={l.tr('Annonce')} style={{ background: bg, color: fg }}>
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
  const editing = useStoreEdit() !== null
  const grid = l.style === 'vitrine' ? { gap: 12, cols: 4, wide: 5 } : l.style === 'editorial' ? { gap: 26, cols: 3, wide: 3 }
    : l.style === 'naturel' ? { gap: 24, cols: 3, wide: 4 } : { gap: l.theme === 'elegance' ? 28 : 18, cols: l.theme === 'elegance' ? 3 : 4, wide: l.theme === 'elegance' ? 3 : 4 }
  return (
    <style>{`
      .sf-root { min-height: 100vh; background: ${l.c.background}; color: ${l.s.text}; font-family: ${l.font}; }
      .sf-root *, .sf-root *::before, .sf-root *::after { box-sizing: border-box; }
      ${motionCss(l.motion)}
      .sf-wrap { max-width: 1180px; margin: 0 auto; padding: 0 20px; }
      .sf-grid { display: grid; gap: ${Math.min(grid.gap, 16)}px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
      @media (min-width: 720px) { .sf-grid { gap: ${grid.gap}px; grid-template-columns: repeat(${grid.cols}, minmax(0, 1fr)); } }
      @media (min-width: 1100px) { .sf-grid { grid-template-columns: repeat(${grid.wide}, minmax(0, 1fr)); } }
      /* Banners of the new styles (StyledHero). */
      .sf-hero-ed { display: grid; gap: 22px; grid-template-columns: minmax(0, 1fr); padding: 26px 20px 40px; }
      @media (min-width: 880px) { .sf-hero-ed { grid-template-columns: minmax(0, 1.15fr) minmax(0, .85fr); align-items: end; gap: 40px; padding-top: 40px; } }
      .sf-hero-vt { display: grid; grid-template-columns: minmax(0, 1fr); overflow: hidden; }
      .sf-hero-vt-img { padding: 0 16px 16px; aspect-ratio: 16 / 10; }
      @media (min-width: 880px) { .sf-hero-vt { grid-template-columns: minmax(0, 1.1fr) minmax(0, .9fr); align-items: center; } .sf-hero-vt-img { padding: 18px; aspect-ratio: 5 / 4; } }
      .sf-hero-arch { width: min(100%, 560px); aspect-ratio: 4 / 3.4; margin: 0 auto; border-radius: 999px 999px 28px 28px; overflow: hidden; }
      .sf-hero-tech { display: grid; gap: 26px; grid-template-columns: minmax(0, 1fr); padding: 34px 20px 44px; align-items: center; }
      @media (min-width: 880px) { .sf-hero-tech { grid-template-columns: minmax(0, 1fr) minmax(0, .9fr); gap: 48px; padding: 56px 20px; } }
      .sf-cat-circles { display: flex; gap: 18px; overflow-x: auto; padding: 4px 4px 8px; scrollbar-width: none; }
      .sf-cat-circles::-webkit-scrollbar { display: none; }
      .sf-cat-circle { flex: 0 0 auto; width: 92px; display: grid; justify-items: center; gap: 8px; padding: 0; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; text-align: center; }
      .sf-cat-dot { width: 84px; height: 84px; border-radius: 999px; overflow: hidden; display: grid; place-items: center; }
      @media (min-width: 720px) { .sf-cat-circle { width: 120px; } .sf-cat-dot { width: 108px; height: 108px; } }
      ${editing ? EDIT_CSS : ''}
      .sf-cards { display: grid; gap: 16px; grid-template-columns: 1fr; }
      @media (min-width: 720px) { .sf-cards { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
      .sf-banners { display: grid; gap: 16px; grid-template-columns: 1fr; }
      @media (min-width: 720px) { .sf-banners { grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); } }
      .sf-gallery { display: grid; gap: 10px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
      @media (min-width: 720px) { .sf-gallery { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
      /* minmax(0, …): a column never grows to its content's min-content (the photo strip scrolls inside instead of widening the page). */
      .sf-product { display: grid; gap: 32px; grid-template-columns: minmax(0, 1fr); }
      @media (min-width: 880px) { .sf-product { grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); align-items: start; } .sf-stay { position: sticky; top: 96px; } }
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
      /* Press feedback on every button and button-styled link (scale composes with their own transform), smooth hovers. */
      .sf-root :where(button, a[href^="#"], a[data-sf-btn], [role="button"]) { transition: scale .12s ease, filter .15s ease, background-color .15s ease, border-color .15s ease, box-shadow .15s ease, opacity .15s ease; -webkit-tap-highlight-color: transparent; }
      .sf-root :where(button:not(:disabled), [role="button"], a[data-sf-btn]):active { scale: .97; filter: brightness(.94); }
      .sf-root :where(button:not(:disabled), a[data-sf-btn]):hover { filter: brightness(1.04); }
      .sf-root :where(button)[aria-busy="true"] { cursor: progress; }
      @media (prefers-reduced-motion: reduce) { .sf-root :where(button, [role="button"], a[data-sf-btn]):active { scale: none; } }
      /* Product photos (ZoomButton): they never move on their own. Only a click / tap or two fingers zoom them (Lightbox).
         touch-action: scrolling and pinching stay free, no double-tap page zoom, so a tap answers at once. */
      /* Category tiles (CategoryTiles): up to 4 big portrait tiles side by side, else a row that scrolls. */
      .sf-cat-big { display: grid; gap: 12px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .sf-cat-big.sf-cat-1 { grid-template-columns: minmax(0, 1fr); }
      .sf-cat-big .sf-cat-tile { aspect-ratio: 3 / 4; }
      .sf-cat-big.sf-cat-1 .sf-cat-tile { aspect-ratio: 16 / 9; }
      @media (min-width: 720px) { .sf-cat-big.sf-cat-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); } .sf-cat-big.sf-cat-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); } .sf-cat-big .sf-cat-tile { aspect-ratio: 4 / 5; } .sf-cat-big.sf-cat-1 .sf-cat-tile { aspect-ratio: 21 / 8; } }
      @media (max-width: 719px) { .sf-cat-big.sf-cat-3 .sf-cat-tile:first-child { grid-column: span 2; aspect-ratio: 16 / 9; } }
      /* A section reached by a link (menu, « Tout voir ») starts under the sticky header, not behind it. */
      .sf-root section[id] { scroll-margin-top: 76px; }
      @media (min-width: 900px) { .sf-root section[id] { scroll-margin-top: 124px; } }
      .sf-cat-row { display: flex; gap: 12px; overflow-x: auto; padding-bottom: 6px; scroll-snap-type: x mandatory; scrollbar-width: none; }
      .sf-cat-row .sf-cat-tile { flex: 0 0 150px; aspect-ratio: 3 / 4; scroll-snap-align: start; }
      /* Home banners (HeroSlider): no scrollbar, arrows only with a mouse. */
      .sf-slider::-webkit-scrollbar { display: none; }
      .sf-slider-arrow { display: none; }
      @media (hover: hover) and (min-width: 900px) { .sf-slider-arrow { display: inline-grid; } }
      /* Menu (StoreNav): ☰ + side panel on a phone, the row of categories on a computer. */
      /* Elegance: the centred name leaves room for the switcher and the cart on its sides (on a phone with a menu: ☰ and the cart only). */
      .sf-brand-c { max-width: calc(100% - 216px); }
      @media (max-width: 899px) { .sf-brand-c.sf-brand-menu { max-width: calc(100% - 120px); } }
      .sf-nav-burger { display: inline-grid; }
      .sf-nav-desk { display: none; }
      .sf-lang-desk { display: none; }
      @media (min-width: 900px) { .sf-nav-burger { display: none; } .sf-nav-desk { display: block; } .sf-lang-desk { display: inline-flex; } }
      .sf-pop-link:hover { background: ${l.c.secondary}; color: ${l.s.textOnSecondary}; }
      .sf-root[dir="rtl"] .sf-flip { transform: scaleX(-1); }
      @keyframes sf-slide-in { from { transform: translateX(-100%); } to { transform: none; } }
      @keyframes sf-slide-in-rtl { from { transform: translateX(100%); } to { transform: none; } }
      @keyframes sf-fade { from { opacity: 0; } to { opacity: 1; } }
      @keyframes sf-pop { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
      .sf-slide-in { animation: sf-slide-in .26s cubic-bezier(.2,.8,.2,1); }
      .sf-root[dir="rtl"] .sf-slide-in { animation-name: sf-slide-in-rtl; }
      .sf-fade { animation: sf-fade .2s ease; }
      .sf-pop { animation: sf-pop .18s ease; }
      @media (prefers-reduced-motion: reduce) { .sf-slide-in, .sf-fade, .sf-pop { animation: none; } }
      .sf-zoom { position: relative; display: block; width: 100%; padding: 0; margin: 0; border: 0; background: none; cursor: zoom-in; overflow: hidden; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
      .sf-zoom:hover, .sf-zoom:active { scale: none; filter: none; }
      .sf-zoom-hint { position: absolute; inset-inline-end: 10px; bottom: 10px; width: 34px; height: 34px; display: grid; place-items: center;
        border-radius: 999px; background: rgba(255,255,255,.88); color: #111; box-shadow: 0 2px 10px rgba(0,0,0,.15); pointer-events: none; }
    `}</style>
  )
}
