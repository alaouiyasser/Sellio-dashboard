import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import ProductView from '@/components/storefront/ProductView'
import { loadProductPage, storeBasePath, storeLang } from '@/lib/storefront-server'
import { OG_LOCALE, fmtMoney, st } from '@/lib/store-i18n'
import { STORE_ROOT_DOMAIN } from '@/lib/storefront-host'
import { storeOrigin } from '@/lib/storefront'
import { jsonLdText, productJsonLd } from '@/lib/store-reviews'
import { PREVIEW_PARAM, landingFor, landingOf } from '@/lib/store-landing'
import { PageDraftBanner } from '@/components/storefront/LandingBlocks'

type Params = Promise<{ slug: string; productSlug: string }>
type Search = Promise<Record<string, string | string[] | undefined>>
/** ?apercu=1: the merchant's editor asks for the page as he is writing it (dashboard host only, with his session). */
const ownerView = async (searchParams: Search) => (await searchParams)[PREVIEW_PARAM] === '1'

export async function generateMetadata({ params, searchParams }: { params: Params; searchParams: Search }): Promise<Metadata> {
  const { slug, productSlug } = await params
  const lang = await storeLang()
  const data = await loadProductPage(slug, productSlug, await ownerView(searchParams)).catch(() => null)
  if (!data) return { title: st(lang, 'Produit introuvable'), robots: { index: false } }
  const { product: p } = data
  // The landing page's own sentence, else the merchant's description as written; without one, the price and cash on
  // delivery in the buyer's language.
  const page = landingOf(p.landing)
  const description = (page && landingFor(page, lang, p.name).subtitle) || (p.description?.replace(/\s+/g, ' ').trim().slice(0, 160)) || st(lang, '{0} · Paiement à la livraison', [fmtMoney(lang, p.price)])
  const url = `${storeOrigin(data.store, STORE_ROOT_DOMAIN)}/products/${p.slug}`
  return {
    title: p.name,
    description,
    alternates: { canonical: url },
    openGraph: { title: p.name, description, url, images: p.images?.slice(0, 1), type: 'website', locale: OG_LOCALE[lang] },
    robots: data.preview ? { index: false, follow: false } : undefined,
  }
}

export default async function ProductPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { slug, productSlug } = await params
  const base = await storeBasePath(slug)
  // Only on the dashboard host: on the store's own address the parameter means nothing.
  const framed = base !== '' && await ownerView(searchParams)
  const data = await loadProductPage(slug, productSlug, framed)
  if (!data) notFound()
  const p = data.product
  // schema.org Product. aggregateRating only from verified customer reviews, equal to the rating shown (productJsonLd).
  const ld = !data.preview && productJsonLd(p, `${storeOrigin(data.store, STORE_ROOT_DOMAIN)}/products/${p.slug}`)
  return (
    <>
      {ld && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(ld) }} />}
      {/* A draft on a store that is online: the store's own preview banner does not show, this one says why he alone sees it. */}
      {data.preview && data.store.status === 'online' && !framed && <PageDraftBanner />}
      <ProductView store={data.store} product={p} base={await storeBasePath(data.store.slug)} preview={data.preview || framed} reviews={data.reviews} related={data.related} />
    </>
  )
}
