import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import ProductView from '@/components/storefront/ProductView'
import { fmtDh } from '@/lib/storefront'
import { loadProductPage, storeBasePath } from '@/lib/storefront-server'
import { STORE_ROOT_DOMAIN } from '@/lib/storefront-host'
import { jsonLdText, productJsonLd } from '@/lib/store-reviews'

type Params = Promise<{ slug: string; productSlug: string }>

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug, productSlug } = await params
  const data = await loadProductPage(slug, productSlug).catch(() => null)
  if (!data) return { title: 'Produit introuvable', robots: { index: false } }
  const { product: p } = data
  const description = (p.description?.replace(/\s+/g, ' ').trim().slice(0, 160)) || `${fmtDh(p.price)} · Paiement à la livraison`
  return {
    title: p.name,
    description,
    openGraph: { title: p.name, description, images: p.images?.slice(0, 1), type: 'website' },
    robots: data.preview ? { index: false, follow: false } : undefined,
  }
}

export default async function ProductPage({ params }: { params: Params }) {
  const { slug, productSlug } = await params
  const data = await loadProductPage(slug, productSlug)
  if (!data) notFound()
  const p = data.product
  // schema.org Product. aggregateRating only from verified customer reviews, equal to the rating shown (productJsonLd).
  const ld = !data.preview && productJsonLd(p, `https://${data.store.slug}.${STORE_ROOT_DOMAIN}/products/${p.slug}`)
  return (
    <>
      {ld && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(ld) }} />}
      <ProductView store={data.store} product={p} base={await storeBasePath(data.store.slug)} preview={data.preview} reviews={data.reviews} related={data.related} />
    </>
  )
}
