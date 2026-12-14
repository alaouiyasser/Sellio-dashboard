'use client'
import type { ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { hasCart, showWhatsappButton, type PublicStore } from '@/lib/storefront'
import { FONTS_HREF } from '@/lib/store-api'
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
import { shouldCountVisits, visitPrivacyText } from '@/lib/store-visits'

/** Frame of every store page: announcement, header (cart button on boutique / both), drawer, floating WhatsApp. */
export default function StoreShell({ store, base, preview, metaPixelId, metaPixelIds, tiktokPixelIds, shipping, couponsEnabled = false, children }: {
  store: PublicStore; base: string; preview: boolean; metaPixelId?: string | null
  /** GET /s/<slug> → the merchant's pixels that are ON, one per ad account (absent = none ON) */
  metaPixelIds?: string[]; tiktokPixelIds?: string[]
  /** GET /s/<slug> → shipping: the merchant's city policy (cityRuleOf), for every COD form of the store */
  shipping?: unknown
  /** GET /s/<slug> → couponsEnabled: the store has a promo code usable now (the order form shows « Code promo »). */
  couponsEnabled?: boolean
  children: ReactNode
}) {
  const l = lookOf(store, base)
  const cart = hasCart(store)
  // base "" = served on <slug>.sellioagency.store (storeBasePath). No id → no pixel component, no script.
  // The review page (/avis/<token>, Lot C) carries a private token in its URL: no Meta or TikTok pixel there (its
  // page view would send the URL to them), and no visit counted.
  const reviewPage = /\/avis\//.test(usePathname() ?? '')
  const metaIds = reviewPage ? [] : pixelsToLoad({ metaPixelIds, metaPixelId, preview, onStoreHost: base === '' })
  const tiktokIds = reviewPage ? [] : tiktokToLoad({ tiktokPixelIds, preview, onStoreHost: base === '' })
  // Anonymous visits: buyers' pages on the store's own address only (never the dashboard host, never a preview).
  const countVisits = !reviewPage && shouldCountVisits({ preview, onStoreHost: base === '' })
  return (
    <CityRuleProvider rule={cityRuleOf(shipping)}>
    <CouponProvider slug={store.slug} enabled={couponsEnabled} preview={preview}>
    <CartProvider slug={store.slug} enabled={cart}>
      <link rel="stylesheet" href={FONTS_HREF} />
      <StoreStyles l={l} />
      <div className="sf-root" dir="ltr" lang="fr">
        {metaIds.length > 0 && <MetaPixel pixelIds={metaIds} />}
        {tiktokIds.length > 0 && <TikTokPixel codes={tiktokIds} />}
        {countVisits && <StoreVisitBeacon slug={store.slug} />}
        {preview && <PreviewBanner />}
        <AnnouncementBar l={l} />
        <Header l={l} cart={cart ? <CartButton l={l} /> : undefined} />
        <main>{children}</main>
        {countVisits && <p style={{ margin: 0, padding: '10px 16px 18px', fontSize: 11, opacity: 0.55, textAlign: 'center' }}>{visitPrivacyText('fr')}</p>}
        {cart && <CartDrawer l={l} preview={preview} />}
        {showWhatsappButton(store) && <WhatsappFloat l={l} />}
      </div>
    </CartProvider>
    </CouponProvider>
    </CityRuleProvider>
  )
}
