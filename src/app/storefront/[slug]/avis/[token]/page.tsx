// Customer review page (Lot C): <slug>.sellioagency.store/avis/<token> (src/proxy.ts rewrites it like every store
// page). Never indexed, never cached. The token is checked by the API (HMAC, Sellio-store order, 60 days).
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import ReviewForm from '@/components/storefront/ReviewForm'
import { loadStorePage, storeBasePath, storeLang } from '@/lib/storefront-server'
import { st } from '@/lib/store-i18n'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: st(await storeLang(), 'Donner votre avis'),
    robots: { index: false, follow: false, nocache: true },
    referrer: 'no-referrer',
  }
}

export default async function ReviewPage({ params }: { params: Promise<{ slug: string; token: string }> }) {
  const { slug, token } = await params
  if (!/^[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{16}$/.test(token)) notFound()
  const data = await loadStorePage(slug)
  if (!data) notFound()
  return <ReviewForm store={data.store} base={await storeBasePath(data.store.slug)} token={token} />
}
