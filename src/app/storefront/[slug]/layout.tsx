// Public store: <slug>.sellioagency.store (src/proxy.ts rewrites to /storefront/<slug>), or
// /storefront/<slug> on the dashboard host (the merchant's preview). Outside the (dashboard) group:
// no auth, no app shell.
import type { Metadata, Viewport } from 'next'
import { notFound } from 'next/navigation'
import StoreShell from '@/components/storefront/StoreShell'
import { STORE_FONT_CLASSES } from '@/components/storefront/fonts'
import { colorsOf, siteTypeOf, storeOrigin } from '@/lib/storefront'
import { navTree } from '@/lib/store-nav'
import { STORE_ROOT_DOMAIN } from '@/lib/storefront-host'
import { loadStorePage, storeBasePath, storeLang } from '@/lib/storefront-server'
import { OG_LOCALE, st } from '@/lib/store-i18n'

type Params = Promise<{ slug: string }>

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params
  const lang = await storeLang()
  const data = await loadStorePage(slug).catch(() => null)
  if (!data) return { title: st(lang, 'Boutique introuvable'), robots: { index: false }, manifest: null, appleWebApp: null }
  const { store } = data
  const description = store.city ? st(lang, '{0} · Paiement à la livraison', [store.city]) : st(lang, 'Paiement à la livraison')
  return {
    // Absolute links (og:image, canonical) on the store's public address: its own live domain, else <slug>.sellioagency.store.
    metadataBase: new URL(storeOrigin(store, STORE_ROOT_DOMAIN)),
    title: { default: store.name, template: `%s — ${store.name}` },
    description,
    // Not the dashboard's PWA: no manifest, no « Sellio » home-screen app.
    manifest: null, appleWebApp: null,
    icons: store.logo_url ? { icon: store.logo_url, apple: store.logo_url } : undefined,
    openGraph: { title: store.name, description, siteName: store.name, images: store.logo_url ? [store.logo_url] : undefined, type: 'website', locale: OG_LOCALE[lang] },
    robots: data.preview ? { index: false, follow: false } : undefined,
  }
}

export async function generateViewport({ params }: { params: Params }): Promise<Viewport> {
  const { slug } = await params
  const data = await loadStorePage(slug).catch(() => null)
  // Buyers may zoom (the dashboard's root viewport blocks it, maximumScale 1): a photo or small text must stay readable.
  return { width: 'device-width', initialScale: 1, maximumScale: 5, themeColor: data ? colorsOf(data.store).primary : '#ffffff' }
}

export default async function StoreLayout({ children, params }: { children: React.ReactNode; params: Params }) {
  const { slug } = await params
  const data = await loadStorePage(slug)
  if (!data) notFound()
  // The buyer's language (sf_lang cookie): StoreShell holds it and switches it without a reload.
  return <StoreShell store={data.store} base={await storeBasePath(data.store.slug)} preview={data.preview} lang={await storeLang()} nav={siteTypeOf(data.store) === 'landing' ? [] : navTree(data.categories, data.products)} metaPixelId={data.metaPixelId} metaPixelIds={data.metaPixelIds} tiktokPixelIds={data.tiktokPixelIds} shipping={data.shipping} couponsEnabled={data.couponsEnabled === true} fontClasses={STORE_FONT_CLASSES}>{children}</StoreShell>
}
