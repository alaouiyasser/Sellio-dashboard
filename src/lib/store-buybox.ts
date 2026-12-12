// What the product page says right under its order buttons (« Commander maintenant », « Ajouter au panier »):
// short, true lines only, taken from what the merchant wrote. Rendered by ProductView (components/storefront).

export interface BuyBoxStore { delivery_text: string | null; return_text: string | null }
export interface BuyBoxLine { kind: 'cod' | 'delivery' | 'returns'; text: string; href?: string }

/** First line of a merchant text, cut at a word to `max` characters (« … » when cut). Empty → null. */
export function shortLine(text: string | null | undefined, max = 70): string | null {
  const line = String(text ?? '').split(/\r?\n/).map((x) => x.trim()).find(Boolean)
  if (!line) return null
  if (line.length <= max) return line
  const cut = line.slice(0, max - 1)
  const at = cut.lastIndexOf(' ')
  return `${(at > max / 2 ? cut.slice(0, at) : cut).replace(/[\s,;:.–—-]+$/, '')}…`
}

/**
 * The lines under the order buttons:
 * - always « Paiement à la livraison » (every Sellio order is paid cash on delivery);
 * - the store's delivery text (its first line), when it wrote one;
 * - « Retours possibles » when the store wrote a return policy, linked to where the page shows it in full.
 * pageHas: the blocks of this page that show the full texts (#livraison for delivery, #faq for returns).
 */
export function buyBoxLines(store: BuyBoxStore, pageHas: { delivery: boolean; faq: boolean }): BuyBoxLine[] {
  const lines: BuyBoxLine[] = [{ kind: 'cod', text: 'Paiement à la livraison' }]
  const delivery = shortLine(store.delivery_text)
  if (delivery) lines.push({ kind: 'delivery', text: delivery, ...(pageHas.delivery && { href: '#livraison' }) })
  if (store.return_text?.trim()) {
    // The full policy is in the « Livraison et retours » block or the FAQ; without either, its first line here.
    const href = pageHas.delivery ? '#livraison' : pageHas.faq ? '#faq' : undefined
    lines.push(href ? { kind: 'returns', text: 'Retours possibles : voir les conditions', href } : { kind: 'returns', text: shortLine(store.return_text)! })
  }
  return lines
}
