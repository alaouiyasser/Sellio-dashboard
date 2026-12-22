import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import StoreHome from '@/components/storefront/StoreHome'
import { loadStorePage, storeBasePath } from '@/lib/storefront-server'

// The home page's canonical address (« / » on the layout's metadataBase): one URL for Google once the store has its own domain.
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const data = await loadStorePage(slug).catch(() => null)
  return data ? { alternates: { canonical: '/' } } : {}
}

export default async function StorePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const data = await loadStorePage(slug)
  if (!data) notFound()
  return <StoreHome data={data} base={await storeBasePath(data.store.slug)} />
}
