// Product photos of orders (API: POST /api/confirm/images, modules/orders/product-images.ts). Pure parts are tested.

export interface OrderImages { image: string | null; items: (string | null)[] }

/** An https picture address, else null (the API already filters; this guards what the browser loads). */
export function safeImage(v: unknown): string | null {
  return typeof v === 'string' && /^https:\/\/[^\s"'<>]+$/i.test(v.trim()) ? v.trim() : null
}

/** The ids not asked yet, uuids only, 100 per request. */
export function missingIds(ids: string[], known: Set<string>): string[] {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  return [...new Set(ids)].filter((id) => uuid.test(id) && !known.has(id)).slice(0, 100)
}
