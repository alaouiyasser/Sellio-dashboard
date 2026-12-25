// /demarrer, last page: « Votre profil Sellio », built only from the merchant's own answers. Every line is a fact
// of the product (the same facts as the founder's call summary, sellio/apps/api/src/modules/leads/call-queue.ts):
// no figure, no promise, no review. Pure, no imports (tests/signup-design.test.mjs). Texts are the French source
// strings of tx(), with {0} placeholders.

export interface SummaryAnswers {
  orders_bucket?: string | null; pains?: string[] | null; order_source?: string | null; website?: string | null
  carrier_choice?: string | null; carrier_other_name?: string | null; shop_name?: string | null
}
export interface SummaryCarrier { slug: string; name: string }
export interface SummaryLine { text: string; vars?: string[] }
export interface SignupSummary { shop: string | null; facts: SummaryLine[]; points: SummaryLine[] }

const SITE_NAME: Record<string, string> = { shopify: 'Shopify', youcan: 'YouCan', woocommerce: 'WooCommerce' }

/** The delivery company the merchant gave, when Sellio sends parcels to it by API (catalog), else null. */
export function integratedCarrier(a: SummaryAnswers, carriers: readonly SummaryCarrier[]): SummaryCarrier | null {
  if (!a.carrier_choice || a.carrier_choice === 'none' || a.carrier_choice === 'autre') return null
  return carriers.find((c) => c.slug === a.carrier_choice) ?? null
}

export function signupSummary(a: SummaryAnswers | null | undefined, carriers: readonly SummaryCarrier[]): SignupSummary | null {
  if (!a || !a.orders_bucket) return null
  const facts: SummaryLine[] = []
  const points: SummaryLine[] = []
  const carrier = integratedCarrier(a, carriers)
  const pains = a.pains ?? []

  facts.push({ text: 'Volume', vars: [a.orders_bucket] })
  if (a.order_source) facts.push({ text: 'Commandes', vars: [a.order_source] })
  if (carrier) facts.push({ text: 'Livraison', vars: [carrier.name] })
  else if (a.carrier_choice === 'autre' && a.carrier_other_name) facts.push({ text: 'Livraison', vars: [a.carrier_other_name] })

  points.push({ text: 'Vos clients confirment leur commande sur WhatsApp, en darija, en français ou en arabe' })
  if (carrier) points.push({ text: 'Les commandes confirmées partent chez {0}, sans les ressaisir', vars: [carrier.name] })
  else if (a.carrier_choice === 'autre') points.push({ text: 'Votre société de livraison : on regarde ensemble pendant l’appel comment lui envoyer vos colis' })
  if (a.website && SITE_NAME[a.website]) points.push({ text: 'Vos commandes {0} arrivent dans Sellio toutes seules', vars: [SITE_NAME[a.website]!] })
  if (pains.includes('no_site')) points.push({ text: 'Une boutique Sellio à partager à vos clients, pour recevoir les commandes sans messages' })
  if (pains.includes('messages_overload')) points.push({ text: 'Moins de messages à gérer : la confirmation sur WhatsApp répond au client à votre place' })
  if (pains.includes('carrier_entry') && carrier) points.push({ text: 'Le colis se crée tout seul chez {0} dès que la commande est confirmée', vars: [carrier.name] })
  if (pains.includes('disorganized')) points.push({ text: 'Toutes vos commandes, leurs statuts et le suivi des colis au même endroit' })
  return { shop: a.shop_name?.trim() || null, facts, points: points.slice(0, 4) }
}
