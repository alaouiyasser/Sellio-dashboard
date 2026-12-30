// Store navigation: the merchant's categories as a menu (Homme › T-shirts, Pantalons…), as big stores show them.
// Built from the real categories and products only: a category with no product to sell (in it or in its
// sub-categories) is not shown, so a buyer never opens an empty page. No runtime import: tested with `node --test`
// (tests/store-nav.test.mjs).
import type { PublicCategory, PublicProduct } from './storefront'

/** The merchant's order (position), then as the API sent them (as storefront.ts byMerchantOrder). */
const byMerchantOrder = <T extends { position: number }>(ps: T[]): T[] => ps.map((p, i) => ({ p, i })).sort((a, b) => (a.p.position - b.p.position) || (a.i - b.i)).map((x) => x.p)

export interface NavItem {
  id: string
  name: string
  /** Products in it and in its sub-categories. */
  count: number
  /** The merchant's photo of the category, else the first photo of one of its products (a real photo, never a stock image). */
  image: string | null
  children: NavItem[]
}

/** URL query key of a chosen category on the home page (?c=<id>): a menu link from any page lands on it. */
export const NAV_QUERY = 'c'

const byPosition = (a: PublicCategory, b: PublicCategory) => a.position - b.position

/**
 * The menu: top categories in the merchant's order, each with its sub-categories, only those with products.
 * One level of sub-categories (the store builder makes no deeper ones); a deeper one counts in its parent.
 */
export function navTree(categories: PublicCategory[], products: Pick<PublicProduct, 'category_id' | 'images' | 'position'>[]): NavItem[] {
  const ordered = byMerchantOrder(products)
  const own = new Map<string, typeof ordered>()
  for (const p of ordered) if (p.category_id) own.set(p.category_id, [...(own.get(p.category_id) ?? []), p])
  const ids = new Set(categories.map((c) => c.id))
  const kids = (id: string) => categories.filter((c) => c.parent_id === id).sort(byPosition)
  /** Every product of a category and of everything under it (guarded against a loop in the data). */
  const deep = (id: string, seen = new Set<string>()): typeof ordered => {
    if (seen.has(id)) return []
    seen.add(id)
    return [...(own.get(id) ?? []), ...kids(id).flatMap((k) => deep(k.id, seen))]
  }
  const item = (c: PublicCategory, children: NavItem[]): NavItem | null => {
    const ps = deep(c.id)
    if (!ps.length) return null
    return { id: c.id, name: c.name.trim(), count: ps.length, image: c.image_url || ps.find((p) => p.images?.[0])?.images[0] || null, children }
  }
  return categories
    .filter((c) => !c.parent_id || !ids.has(c.parent_id))
    .sort(byPosition)
    .map((c) => item(c, kids(c.id).map((k) => item(k, [])).filter((x): x is NavItem => !!x)))
    .filter((x): x is NavItem => !!x)
}

/** The top category of `id` in the menu, and the sub-category when `id` is one. */
export function navPath(tree: NavItem[], id: string | null | undefined): { top: NavItem; sub: NavItem | null } | null {
  if (!id) return null
  for (const top of tree) {
    if (top.id === id) return { top, sub: null }
    const sub = top.children.find((k) => k.id === id)
    if (sub) return { top, sub }
  }
  return null
}

/** Link to a category of the home page: `${base}/?c=<id>#catalogue` (base '' on the store's own address). */
export const categoryHref = (base: string, id: string) => `${base || ''}/?${NAV_QUERY}=${encodeURIComponent(id)}#catalogue`

/** The category a home-page URL asks for (?c=<id>), when it is in the menu. */
export function categoryFromSearch(search: string, tree: NavItem[]): string | null {
  const id = new URLSearchParams(search).get(NAV_QUERY)
  return id && navPath(tree, id) ? id : null
}

/** Name of the browser event a menu link sends on the home page itself (no reload): detail = the category id. */
export const NAV_EVENT = 'sf:category'
