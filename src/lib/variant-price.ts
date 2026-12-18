// Product price ↔ variant prices in the product editor. The store page shows the VARIANT prices
// (lib/store-price.ts priceView), so the "Prix (DH)" field must carry the lines that use it.
// Bug fixed (AZN, Dec 18): the merchant changed "Prix" from 220 to 200 and saved, but every line
// of the combinations table kept 220, so the site kept showing 220.
// No imports: tested with `node --test` (tests/variant-price.test.mjs).

export interface PriceRow { sold: boolean; price: string }

const num = (s: string | number | null | undefined) => Number(String(s ?? '').replace(',', '.').trim())
const same = (a: string, b: string) => {
  const x = num(a), y = num(b)
  if (Number.isFinite(x) && Number.isFinite(y) && String(a).trim() !== '' && String(b).trim() !== '') return x === y
  return String(a).trim() === String(b).trim()
}

/**
 * Lines that follow the product price while the merchant edits it: every line at that price (or empty),
 * taken once when the field gets focus, so a line he priced apart is never caught on the way
 * (typing 220 → 22 → 2 → 20 → 200 must not touch a line he set at 20).
 */
export function linkedKeys(rows: Record<string, PriceRow>, basePrice: string): string[] {
  return Object.entries(rows).filter(([, r]) => r.price.trim() === '' || same(r.price, basePrice)).map(([k]) => k)
}

/** The linked lines take the new product price; the others are left as they are. */
export function applyBasePrice<R extends PriceRow>(rows: Record<string, R>, keys: readonly string[], next: string): Record<string, R> {
  const out = { ...rows }
  for (const k of keys) if (out[k]) out[k] = { ...out[k]!, price: next }
  return out
}

/**
 * The price the site shows when it is NOT the product price: all the ticked lines share one price that
 * differs from "Prix (DH)" (what AZN had). null when they agree, when the lines have different prices
 * on purpose ("À partir de"), or when the product price is not a valid number yet.
 */
export function shownPriceMismatch(rows: Record<string, PriceRow>, basePrice: string): number | null {
  const base = num(basePrice)
  if (!(base > 0)) return null
  const sold = Object.values(rows).filter((r) => r.sold).map((r) => num(r.price)).filter((n) => n > 0)
  if (!sold.length) return null
  const first = sold[0]!
  if (sold.some((n) => n !== first)) return null
  return first === base ? null : first
}
