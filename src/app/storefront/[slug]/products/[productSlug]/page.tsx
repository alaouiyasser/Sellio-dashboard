import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import ProductView from '@/components/storefront/ProductView'
import { loadProductPage, storeBasePath, storeLang } from '@/lib/storefront-server'
import { OG_LOCALE, fmtMoney, st } from '@/lib/store-i18n'
import { STORE_ROOT_DOMAIN } from '@/lib/storefront-host'
import { storeOrigin } from '@/lib/storefront'
import { jsonLdText, productJsonLd } from '@/lib/store-reviews'

type Params = Promise<{ slug: string; productSlug: string }>

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug, productSlug } = await params
  const lang = await storeLang()
  const data = await loadProductPage(slug, productSlug).catch(() => null)
  if (!data) return { title: st(lang, 'Produit introuvable'), robots: { index: false } }
  const { product: p } = data
  // The merchant's description as written; without one, the price and cash on delivery in the buyer's language.
  const description = (p.description?.replace(/\s+/g, ' ').trim().slice(0, 160)) || st(lang, '{0} · Paiement à la livraison', [fmtMoney(lang, p.price)])
  const url = `${storeOrigin(data.store, STORE_ROOT_DOMAIN)}/products/${p.slug}`
  return {
    title: p.name,
    description,
    alternates: { canonical: url },
    openGraph: { title: p.name, description, url, images: p.images?.slice(0, 1), type: 'website', locale: OG_LOCALE[lang] },
    robots: data.preview ? { index: false, follow: false } : undefined,
  }
}

export default async function ProductPage({ params }: { params: Params }) {
  const { slug, productSlug } = await params
  const data = await loadProductPage(slug, productSlug)
  if (!data) notFound()
  const p = data.product
  // schema.org Product. aggregateRating only from verified customer reviews, equal to the rating shown (productJsonLd).
  const ld = !data.preview && productJsonLd(p, `${storeOrigin(data.store, STORE_ROOT_DOMAIN)}/products/${p.slug}`)
  return (
    <>
      {ld && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(ld) }} />}
      <ProductView store={data.store} product={p} base={await storeBasePath(data.store.slug)} preview={data.preview} reviews={data.reviews} related={data.related} />
    </>
  )
}
