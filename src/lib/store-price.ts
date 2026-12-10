// What a product's price shows (cards, product page, landing hero, wizard preview). One rule everywhere:
// - one price when every variant costs the same; « À partir de X DH » (the lowest) when they differ and no
//   variant is chosen yet;
// - the struck « compare at » price only when it is above the price shown, with an automatic « -X% »;
//   never with « À partir de » (the old price belongs to no particular variant then).
// No imports: tested with `node --test` (tests/store-price.test.mjs).

export interface PriceInput { price: number; compare_at_price?: number | null; variants?: Array<{ price: number }> | null }
export interface PriceView { price: number; from: boolean; compareAt: number | null; percentOff: number | null }

const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }

/** `chosenPrice`: the price of the variant the buyer picked (product page), when there is one. */
export function priceView(p: PriceInput, chosenPrice?: number | null): PriceView {
  const prices = (p.variants ?? []).map((v) => num(v.price))
  let price: number, from = false
  if (chosenPrice !== undefined && chosenPrice !== null && Number.isFinite(Number(chosenPrice))) price = num(chosenPrice)
  else if (prices.length) { price = Math.min(...prices); from = Math.max(...prices) > price }
  else price = num(p.price)
  const compare = p.compare_at_price === null || p.compare_at_price === undefined ? null : num(p.compare_at_price)
  const compareAt = !from && compare !== null && compare > price ? compare : null
  const pct = compareAt ? Math.round(((compareAt - price) / compareAt) * 100) : 0
  return { price, from, compareAt, percentOff: compareAt && pct >= 1 ? pct : null }
}
