'use client'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { hasCart, showWhatsappButton, type PublicStore } from '@/lib/storefront'
import { CartButton, CartDrawer, CartProvider } from './cart'
import { AnnouncementBar, Header, PreviewBanner, StoreStyles, WhatsappFloat, lookOf } from './kit'
import { CityRuleProvider } from './CityField'
import { CouponProvider } from './coupon'
import { cityRuleOf } from '@/lib/store-extras'
import { pixelsToLoad } from '@/lib/meta-pixel'
import { tiktokToLoad } from '@/lib/tiktok-pixel'
import MetaPixel from './MetaPixel'
import TikTokPixel from './TikTokPixel'
import StoreVisitBeacon from './StoreVisitBeacon'
import StoreMotion from './StoreMotion'
import { shouldCountVisits, visitPrivacyText } from '@/lib/store-visits'
import { storeLangCookie, type StoreLang } from '@/lib/store-i18n'
import { StoreLangProvider, storeLangValue } from './lang'
import type { NavItem } from '@/lib/store-nav'
import { useStoreEdit } from './edit'

/**
 * Frame of every store page: announcement, header (language switcher, cart button on boutique / both), drawer,
 * floating WhatsApp. Holds the buyer's language (FR / EN / AR): every store component reads it (useStoreLang), the
 * switch is instant and saved in the sf_lang cookie for the server's next pages.
 */
export default function StoreShell({ store, base, preview, lang: initialLang = 'fr', nav = [], metaPixelId, metaPixelIds, tiktokPixelIds, shipping, couponsEnabled = false, fontClasses, children }: {
  store: PublicStore; base: string; preview: boolean
  /** The sf_lang cookie as the layout read it (French when absent). */
  lang?: StoreLang
  /** The menu of categories (lib/store-nav.ts navTree, built by the server layout); empty on a landing page. */
  nav?: NavItem[]
  metaPixelId?: string | null
  /** GET /s/<slug> → the merchant's pixels that are ON, one per ad account (absent = none ON) */
  metaPixelIds?: string[]; tiktokPixelIds?: string[]
  /** GET /s/<slug> → shipping: the merchant's city policy (cityRuleOf), for every COD form of the store */
  shipping?: unknown
  /** GET /s/<slug> → couponsEnabled: the store has a promo code usable now (the order form shows « Code promo »). */
  couponsEnabled?: boolean
  /** The self-hosted store fonts (components/storefront/fonts.ts, set by the server layout): CSS variables of lib/store-font-stack.ts. */
  fontClasses?: string
  children: ReactNode
}) {
  const [lang, setLangState] = useState<StoreLang>(initialLang)
  const setLang = useCallback((next: StoreLang) => {
    setLangState(next)
    try { document.cookie = storeLangCookie(next) } catch { /* cookies off: the choice lasts for this page */ }
  }, [])
  const langValue = useMemo(() => storeLangValue(lang, setLang), [lang, setLang])
  // The page's own language (<html lang>), for screen readers and the browser's translation offer: written on the next
  // tick, so after the root LanguageProvider (a parent, whose effect runs after this one) has written the dashboard's;
  // given back when the store frame goes away.
  useEffect(() => {
    const html = document.documentElement
    const before = html.lang
    const id = window.setTimeout(() => { html.lang = lang }, 0)
    return () => { window.clearTimeout(id); html.lang = before }
  }, [lang])
  const l = lookOf(store, base, lang)
  const cart = hasCart(store)
  // In the dashboard's editor the store is shown as it will be: no « Aperçu » band (orders stay off: preview).
  const editing = useStoreEdit() !== null
  // base "" = served on <slug>.sellioagency.store (storeBasePath). No id → no pixel component, no script.
  // The review page (/avis/<token>, Lot C) carries a private token in its URL: no Meta or TikTok pixel there (its
  // page view would send the URL to them), and no visit counted.
  const reviewPage = /\/avis\//.test(usePathname() ?? '')
  const metaIds = reviewPage ? [] : pixelsToLoad({ metaPixelIds, metaPixelId, preview, onStoreHost: base === '' })
  const tiktokIds = reviewPage ? [] : tiktokToLoad({ tiktokPixelIds, preview, onStoreHost: base === '' })
  // Anonymous visits: buyers' pages on the store's own address only (never the dashboard host, never a preview).
  const countVisits = !reviewPage && shouldCountVisits({ preview, onStoreHost: base === '' })
  return (
    <StoreLangProvider value={langValue}>
    <CityRuleProvider rule={cityRuleOf(shipping)}>
    <CouponProvider slug={store.slug} enabled={couponsEnabled} preview={preview}>
    <CartProvider slug={store.slug} enabled={cart}>
      <StoreStyles l={l} />
      <StoreMotion motion={l.motion} />
      <div className={fontClasses ? `sf-root ${fontClasses}` : 'sf-root'} dir={l.dir} lang={lang}>
        {metaIds.length > 0 && <MetaPixel pixelIds={metaIds} />}
        {tiktokIds.length > 0 && <TikTokPixel codes={tiktokIds} />}
        {countVisits && <StoreVisitBeacon slug={store.slug} />}
        {preview && !editing && <PreviewBanner l={l} />}
        <AnnouncementBar l={l} />
        <Header l={l} cart={cart ? <CartButton l={l} /> : undefined} onLang={setLang} nav={nav} />
        <main>{children}</main>
        {countVisits && <p style={{ margin: 0, padding: '10px 16px 18px', fontSize: 11, opacity: 0.55, textAlign: 'center' }}>{visitPrivacyText(lang)}</p>}
        {cart && <CartDrawer l={l} preview={preview} />}
        {showWhatsappButton(store) && <WhatsappFloat l={l} />}
      </div>
    </CartProvider>
    </CouponProvider>
    </CityRuleProvider>
    </StoreLangProvider>
  )
}
