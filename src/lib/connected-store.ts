// « Ma boutique » for Essentiel merchants: the shapes of GET /api/connected-store and /api/connected-store/:p/live
// (sellio/apps/api/src/modules/connected-store) and the pure rules of the page. No runtime imports: tested by
// tests/connected-store.test.mjs. Texts are French keys for tx().

export type Platform = 'shopify' | 'youcan' | 'woocommerce'
export type ConnectionStatus = 'connected' | 'error' | 'disabled'
export type StatusBucket = 'in_progress' | 'confirmed' | 'shipping' | 'delivered' | 'returned' | 'cancelled' | 'blocked'
export type LiveReason = 'not_connected' | 'reconnect' | 'not_permitted' | 'unreachable' | 'error'
export type ProductStatus = 'active' | 'draft' | 'archived' | 'hidden' | 'private' | 'pending'

export interface Funnel {
  received: number; confirmed: number; cancelled: number; shipped: number; delivered: number; returned: number; revenue: number
  confirmationRate: number | null; deliveryRate: number | null; netRate: number | null
}
export interface TopProduct { name: string; orders: number; units: number; delivered: number; revenue: number }
export interface OrderStats { d7: Funnel; d30: Funnel; statuses: Record<StatusBucket, number>; topProducts: TopProduct[]; lastOrderAt: string | null }
export interface StoreCard {
  platform: Platform; name: string | null; domain: string | null; url: string | null; status: ConnectionStatus
  connectedAt: string | null; lastCheckAt: string | null; lastCheckOk: boolean | null; needsReconnect: boolean; lastError: string | null
  orders: OrderStats
}
export interface Overview { stores: StoreCard[]; unlinked: Array<{ platform: Platform; orders: OrderStats }> }

export interface ShopInfo {
  name: string | null; domain: string | null; url: string | null; currency: string | null; plan: string | null
  timezone: string | null; logo: string | null; active: boolean | null
}
export interface StoreProduct {
  id: string; name: string; image: string | null; price: number | null; priceMax: number | null; currency: string | null
  stock: number | null; inStock: boolean | null; status: ProductStatus | null; variants: number | null; url: string | null; adminUrl: string | null
}
export type Part<T> = { ok: true; data: T } | { ok: false; reason: LiveReason }
export interface LiveStore {
  platform: Platform; fetchedAt: string; cached: boolean
  shop: Part<ShopInfo>; products: Part<{ total: number | null; items: StoreProduct[] }>
}

export const PLATFORM_NAME: Record<Platform, string> = { shopify: 'Shopify', youcan: 'YouCan', woocommerce: 'WooCommerce' }
export const PLATFORM_ORDER: readonly Platform[] = ['youcan', 'shopify', 'woocommerce']

/** Name shown on the card: the platform's own answer, else what Sellio stored, else the domain, else the platform. */
export function storeTitle(card: Pick<StoreCard, 'platform' | 'name' | 'domain'>, shop?: ShopInfo | null): string {
  return shop?.name || card.name || shop?.domain || card.domain || PLATFORM_NAME[card.platform]
}

/** Connection badge: the platform's refusal (live) wins over the stored status. */
export function connectionBadge(card: Pick<StoreCard, 'status' | 'needsReconnect'>, liveReason?: LiveReason | null):
  { text: string; tone: 'ok' | 'warning' | 'danger' | 'muted' } {
  if (card.status === 'disabled') return { text: 'Désactivée', tone: 'muted' }
  if (card.needsReconnect || liveReason === 'reconnect') return { text: 'À reconnecter', tone: 'danger' }
  return { text: 'Connectée', tone: 'ok' }
}

/** Why a live block shows nothing (French key for tx). */
export function reasonText(reason: LiveReason, what: 'shop' | 'products', platform: Platform): string {
  if (reason === 'reconnect') return 'L’accès de Sellio à votre boutique a expiré. Reconnectez-la depuis Intégrations.'
  if (reason === 'not_connected') return 'Cette boutique n’est plus connectée à Sellio.'
  if (reason === 'unreachable') return 'Votre boutique ne répond pas pour le moment. Réessayez dans quelques minutes.'
  if (reason === 'not_permitted') {
    if (what === 'products' && platform === 'youcan') return 'YouCan ne donne pas la liste de vos produits avec l’accès actuel de Sellio. Vos produits restent visibles dans votre espace YouCan.'
    return what === 'products'
      ? 'La liste des produits n’est pas accessible avec l’accès actuel de Sellio.'
      : 'Les infos de la boutique ne sont pas accessibles avec l’accès actuel de Sellio.'
  }
  return what === 'products' ? 'Les produits n’ont pas pu être chargés.' : 'Les infos de la boutique n’ont pas pu être chargées.'
}

/** Buckets in display order with their French label and color token; empty ones dropped. */
export const BUCKETS: ReadonlyArray<{ key: StatusBucket; label: string; color: string }> = [
  { key: 'in_progress', label: 'En confirmation', color: 'var(--status-pending-fg)' },
  { key: 'confirmed', label: 'Confirmées', color: 'var(--status-confirmed-fg)' },
  { key: 'shipping', label: 'En livraison', color: 'var(--status-shipped-fg)' },
  { key: 'delivered', label: 'Livrées', color: 'var(--status-delivered-fg)' },
  { key: 'returned', label: 'Retournées', color: 'var(--status-return-fg)' },
  { key: 'cancelled', label: 'Annulées', color: 'var(--destructive)' },
  { key: 'blocked', label: 'Bloquées', color: 'var(--text-tertiary)' },
]
export function bucketRows(statuses: Partial<Record<StatusBucket, number>> | null | undefined) {
  const total = BUCKETS.reduce((s, b) => s + Math.max(0, Number(statuses?.[b.key]) || 0), 0)
  return {
    total,
    rows: BUCKETS.map((b) => ({ ...b, n: Math.max(0, Number(statuses?.[b.key]) || 0) }))
      .filter((r) => r.n > 0)
      .map((r) => ({ ...r, pct: total > 0 ? Math.round((r.n / total) * 1000) / 10 : 0 })),
  }
}

/** Stock badge: tracked quantity, else the platform's in/out of stock, else nothing. */
export function stockBadge(p: Pick<StoreProduct, 'stock' | 'inStock'>): { text: string; vars: (string | number)[]; tone: 'ok' | 'warning' | 'danger' } | null {
  if (typeof p.stock === 'number') {
    if (p.stock <= 0) return { text: 'Rupture', vars: [], tone: 'danger' }
    return { text: '{0} en stock', vars: [p.stock], tone: p.stock <= 3 ? 'warning' : 'ok' }
  }
  if (p.inStock === false) return { text: 'Rupture', vars: [], tone: 'danger' }
  if (p.inStock === true) return { text: 'En stock', vars: [], tone: 'ok' }
  return null
}

export const PRODUCT_STATUS_LABEL: Record<ProductStatus, string> = {
  active: 'En vente', draft: 'Brouillon', archived: 'Archivé', hidden: 'Masqué', private: 'Privé', pending: 'En attente',
}

/** Case- and accent-insensitive search on the product name. */
export function filterProducts<T extends Pick<StoreProduct, 'name'>>(items: T[], q: string): T[] {
  const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
  const n = norm(q)
  return n ? items.filter((p) => norm(p.name).includes(n)) : items
}

/** « 199 » / « 199 – 249 » with the currency after (DH for MAD), for the current locale. */
export function priceText(p: Pick<StoreProduct, 'price' | 'priceMax' | 'currency'>, locale = 'fr-MA'): string | null {
  if (typeof p.price !== 'number') return null
  const f = (n: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(n)
  const cur = !p.currency || p.currency === 'MAD' ? 'DH' : p.currency
  return typeof p.priceMax === 'number' && p.priceMax > p.price ? `${f(p.price)} – ${f(p.priceMax)} ${cur}` : `${f(p.price)} ${cur}`
}

/** Every connected store first (in PLATFORM_ORDER), the tab picked by the merchant if it still exists. */
export function pickTab(stores: Pick<StoreCard, 'platform'>[], wanted: string | null | undefined): Platform | null {
  const have = PLATFORM_ORDER.filter((p) => stores.some((s) => s.platform === p))
  return (have as string[]).includes(String(wanted)) ? (wanted as Platform) : have[0] ?? null
}
