// « Note pour le livreur »: the optional note of the store's COD form. No imports, so the tests load it as is.
// API side: modules/store-builder/storefront.ts (cleanCustomerNote) and delivery/ship.service.ts (courierNote).
/** Longest « Note pour le livreur » (API: CUSTOMER_NOTE_MAX). */
export const ORDER_NOTE_MAX = 200

/**
 * The optional note for the courier as the API keeps it (API: cleanCustomerNote): one line of plain text, control /
 * zero-width / direction-override characters, emoji and < > removed, at most ORDER_NOTE_MAX characters. '' = no note.
 */
export function cleanOrderNote(v: unknown): string {
  if (typeof v !== 'string') return ''
  const s = v
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\uFE00-\uFE0F]/g, '')
    // Emoji and other 4-byte characters: some carrier APIs store text that cannot hold them and refuse the parcel.
    .replace(/[\uD800-\uDFFF]/g, '')
    .replace(/[<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return s.slice(0, ORDER_NOTE_MAX).trim()
}

function parseJsonObject(v: unknown): Record<string, unknown> | null {
  let o: unknown = v
  if (typeof v === 'string') { try { o = JSON.parse(v) } catch { return null } }
  return o && typeof o === 'object' && !Array.isArray(o) ? (o as Record<string, unknown>) : null
}

/**
 * The customer's « Note pour le livreur » (API: shipping_address.customer_note): Sellio store form, Sellio COD form on
 * Shopify, Shopify order note, WooCommerce customer note. '' = none.
 */
export function orderNote(o: { shipping_address?: unknown }): string {
  const a = parseJsonObject(o.shipping_address)
  const n = a ? a.customer_note : null
  return typeof n === 'string' ? n.trim() : ''
}
