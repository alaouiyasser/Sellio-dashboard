'use client'
import type { ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { hasCart, showWhatsappButton, type PublicStore } from '@/lib/storefront'
import { FONTS_HREF } from '@/lib/store-api'
import { CartButton, CartDrawer, CartProvider } from './cart'
import { AnnouncementBar, Header, PreviewBanner, StoreStyles, WhatsappFloat, lookOf } from './kit'
import { CityRuleProvider } from './CityField'
import { cityRuleOf } from '@/lib/store-extras'
import { pixelToLoad } from '@/lib/meta-pixel'
import MetaPixel from './MetaPixel'
import StoreVisitBeacon from './StoreVisitBeacon'
import { shouldCountVisits, visitPrivacyText } from '@/lib/store-visits'

/** Frame of every store page: announcement, header (cart button on boutique / both), drawer, floating WhatsApp. */
export default function StoreShell({ store, base, preview, metaPixelId, shipping, children }: {
  store: PublicStore; base: string; preview: boolean; metaPixelId?: string | null
  /** GET /s/<slug> → shipping: the merchant's city policy (cityRuleOf), for every COD form of the store */
  shipping?: unknown
  children: ReactNode
}) {
  const l = lookOf(store, base)
  const cart = hasCart(store)
  // base "" = served on <slug>.sellioagency.store (storeBasePath). No id → no pixel component, no script.
  // The review page (/avis/<token>, Lot C) carries a private token in its URL: no Meta pixel there (its PageView
  // would send the URL to Meta), and no visit counted.
  const reviewPage = /\/avis\//.test(usePathname() ?? '')
  const pixel = !reviewPage && pixelToLoad({ metaPixelId, preview, onStoreHost: base === '' })
  // Anonymous visits: buyers' pages on the store's own address only (never the dashboard host, never a preview).
  const countVisits = !reviewPage && shouldCountVisits({ preview, onStoreHost: base === '' })
  return (
    <CityRuleProvider rule={cityRuleOf(shipping)}>
    <CartProvider slug={store.slug} enabled={cart}>
      <link rel="stylesheet" href={FONTS_HREF} />
      <StoreStyles l={l} />
      <div className="sf-root" dir="ltr" lang="fr">
        {pixel && <MetaPixel pixelId={pixel} />}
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
    </CityRuleProvider>
  )
}
