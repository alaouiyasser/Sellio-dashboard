// Pages hidden from every merchant (founder, 29 Dec 2026: « Offres » must not stay). Nothing is deleted: the code, the
// API and the merchants' data stay, so a page comes back by taking it out of this list.
// A hidden page leaves the menu (and so the guide), and its address sends the merchant to HIDDEN_PAGE_HOME.

export const HIDDEN_PAGES: readonly string[] = ['/offers']

/** Where the address of a hidden page leads. */
export const HIDDEN_PAGE_HOME = '/orders'

export function isHiddenPage(href: string): boolean {
  const path = href.split(/[?#]/)[0]!.replace(/\/+$/, '') || '/'
  return HIDDEN_PAGES.some((p) => path === p || path.startsWith(p + '/'))
}

/** The upsell offers (« Offres ») are hidden: no « Upsell » tab in Sellio Team, no « Offres » card in Analytiques. */
export const OFFERS_HIDDEN = isHiddenPage('/offers')
