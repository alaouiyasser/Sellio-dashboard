import { redirect } from 'next/navigation'
import { HIDDEN_PAGE_HOME, isHiddenPage } from '@/lib/hidden-pages'
import OffersPage from '@/components/offers/OffersPage'

// « Offres » is hidden from every merchant (lib/hidden-pages.ts): an old link or bookmark lands on the orders.
export default function Page() {
  if (isHiddenPage('/offers')) redirect(HIDDEN_PAGE_HOME)
  return <OffersPage />
}
