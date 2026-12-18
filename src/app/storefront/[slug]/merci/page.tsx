// Thank-you page of a store order: <slug>.sellioagency.store/merci (src/proxy.ts rewrites it like every store page)
// or /storefront/<slug>/merci on the dashboard host. Never indexed. The order summary comes from this tab's
// sessionStorage (written by the COD form after the API accepted the order); without it, a plain thank-you.
// No pixel event here: Purchase is sent by the API when the customer confirms the order on WhatsApp.
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import ThankYou from '@/components/storefront/ThankYou'
import { loadStorePage, storeBasePath, storeLang } from '@/lib/storefront-server'
import { st } from '@/lib/store-i18n'

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: st(await storeLang(), 'Merci pour votre commande'),
    robots: { index: false, follow: false },
  }
}

export default async function ThankYouPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const data = await loadStorePage(slug)
  if (!data) notFound()
  return <ThankYou store={data.store} base={await storeBasePath(data.store.slug)} />
}
