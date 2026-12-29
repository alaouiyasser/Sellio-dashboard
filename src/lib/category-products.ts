// « Produits de la catégorie » (Dec 2026): which products a category shows, in which order, and the picker that adds
// existing products to it. The API (PUT /store/categories/:id/products) stores the list as sent: a product has one
// category, so one added here leaves its old one. No runtime import: tests/category-products.test.mjs reads it.
import type { Category, Product } from './store-api'

export interface ProductPlace { id: string; category_id: string | null; position: number }

const byPlace = (a: Pick<Product, 'position' | 'created_at'>, b: Pick<Product, 'position' | 'created_at'>) =>
  (a.position - b.position) || String(a.created_at ?? '').localeCompare(String(b.created_at ?? ''))

/** The products of one category (not its sub-categories), in the store's order. Archived ones are never shown. */
export function productsOf<P extends Pick<Product, 'id' | 'category_id' | 'status' | 'position' | 'created_at'>>(products: P[], categoryId: string): P[] {
  return products.filter((p) => p.category_id === categoryId && p.status !== 'archived').sort(byPlace)
}

/** The list with the item at `from` moved to `to` (drag and drop, or the arrows). */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= list.length) return list
  const out = list.slice()
  const [x] = out.splice(from, 1)
  out.splice(Math.max(0, Math.min(to, out.length)), 0, x as T)
  return out
}

/** The API's answer (the products that moved) applied to the local list. */
export function applyPlaces<P extends Pick<Product, 'id' | 'category_id' | 'position'>>(products: P[], changes: ProductPlace[]): P[] {
  const by = new Map(changes.map((c) => [c.id, c]))
  return products.map((p) => { const c = by.get(p.id); return c ? { ...p, category_id: c.category_id, position: c.position } : p })
}

/** Before the API answers: the category holds `ids` in that order, the others leave it (same rule as the API). */
export function placeLocally<P extends Pick<Product, 'id' | 'category_id' | 'position'>>(products: P[], categoryId: string, ids: string[]): P[] {
  const at = new Map(ids.map((id, i) => [id, i]))
  const pool = products.filter((p) => at.has(p.id)).map((p) => p.position).sort((a, b) => a - b)
  const pos: number[] = []
  pool.forEach((p, i) => pos.push(i === 0 ? p : Math.max(p, (pos[i - 1] ?? p) + 1)))
  return products.map((p) => {
    const i = at.get(p.id)
    if (i !== undefined) return { ...p, category_id: categoryId, position: pos[i] ?? p.position }
    return p.category_id === categoryId ? { ...p, category_id: null } : p
  })
}

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

export interface PickRow<P> { product: P; where: string | null }

/**
 * The products that can be added to `categoryId`: every other product of the store (not archived), searched by
 * name or reference, with the category it is in now (null: none) so the merchant sees that it will move.
 */
export function pickerRows<P extends Pick<Product, 'id' | 'name' | 'category_id' | 'status' | 'position' | 'created_at'> & { reference?: string | null }>(
  products: P[], categories: Pick<Category, 'id' | 'name' | 'parent_id'>[], categoryId: string, query: string,
): PickRow<P>[] {
  const q = norm(query)
  const names = new Map(categories.map((c) => [c.id, c]))
  const label = (id: string | null) => {
    const c = id ? names.get(id) : undefined
    if (!c) return null
    const parent = c.parent_id ? names.get(c.parent_id) : undefined
    return parent ? `${parent.name} › ${c.name}` : c.name
  }
  return products
    .filter((p) => p.status !== 'archived' && p.category_id !== categoryId)
    .filter((p) => !q || norm(p.name).includes(q) || norm(p.reference ?? '').includes(q))
    .sort(byPlace)
    .map((product) => ({ product, where: label(product.category_id) }))
}
