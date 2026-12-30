// Dashboard assistant « Aide » (Sellio API: apps/api/src/modules/assistant, routes /api/assistant/*).
// Pure helpers, no imports (tested by tests/assistant.test.mjs).
//
// ASSISTANT_PAGES is the SAME list as the API's GUIDE_PAGES (apps/api/src/modules/assistant/guide.ts):
// every dashboard menu page has a guide the assistant answers from. The test fails when a menu
// page is missing here, so a new page cannot ship without its guide.

export const ASSISTANT_PAGES = [
  'dashboard', 'orders', 'order', 'logs', 'stock', 'returns',
  'store', 'ma-boutique', 'offers', 'coupons', 'avis',
  'analytics', 'profit', 'cash', 'forecast', 'ai-coach',
  'integrations', 'livraison', 'blacklist', 'credits', 'settings', 'billing',
  'clients', 'agent-ia', 'pixels', 'equipe',
] as const
export type AssistantPage = (typeof ASSISTANT_PAGES)[number]

/** Same rule as the API: '/orders/abc' → 'order', unknown → null. */
export function pageKeyOf(path: string | null | undefined): AssistantPage | null {
  if (typeof path !== 'string') return null
  const parts = path.split(/[?#]/)[0].replace(/\/+$/, '').split('/').filter(Boolean)
  if (parts[0] === 'orders' && parts.length > 1) return 'order'
  const key = parts[0] ?? ''
  return ASSISTANT_PAGES.includes(key as AssistantPage) ? (key as AssistantPage) : null
}

/** Three questions per page (French source, translated with tx() at render). */
export const SUGGESTIONS: Record<AssistantPage, readonly [string, string, string]> = {
  dashboard: ['Par quoi je commence ?', 'Pourquoi mes commandes ne partent pas ?', 'Combien de livraisons offertes il me reste ?'],
  orders: ['Où est ma commande ?', 'Pourquoi une commande est bloquée ?', 'Comment envoyer toutes les commandes confirmées ?'],
  order: ['Pourquoi cette commande n’avance pas ?', 'Comment l’envoyer au transporteur ?', 'Le client a demandé un changement, que faire ?'],
  logs: ['Comment répondre à un client ?', 'Que veut dire « À lire » ?', 'Pourquoi je ne vois pas un message ?'],
  stock: ['Comment corriger mon stock ?', 'Quand le stock baisse-t-il ?', 'Comment changer le seuil d’alerte ?'],
  returns: ['Que faire quand je reçois un retour ?', 'Comment scanner un colis retourné ?', 'Que veut dire « en retard » ?'],
  store: ['Comment mettre ma boutique en ligne ?', 'Comment ajouter un produit ?', 'Comment régler les frais de livraison ?'],
  'ma-boutique': ['D’où viennent ces chiffres ?', 'Pourquoi je ne vois pas mes produits ?', 'Comment reconnecter ma boutique ?'],
  offers: ['Comment créer une offre ?', 'Quand l’offre est-elle envoyée au client ?', 'Pourquoi mon offre n’est pas envoyée ?'],
  coupons: ['Comment créer un code promo ?', 'Comment partager un code avec un influenceur ?', 'Pourquoi je ne peux pas supprimer un code ?'],
  avis: ['Comment publier un avis client ?', 'D’où viennent les avis clients ?', 'Que veut dire « Achat vérifié » ?'],
  analytics: ['Comment lire mon taux de confirmation ?', 'Qu’est-ce que l’argent en route ?', 'Pourquoi mes clients annulent ?'],
  profit: ['Comment calculer mon vrai bénéfice ?', 'Où mettre le prix d’achat ?', 'Comment ajouter mes dépenses pub ?'],
  cash: ['Comment enregistrer un versement du transporteur ?', 'Combien le transporteur me doit ?', 'Comment changer le délai de retard ?'],
  forecast: ['Comment lire les prévisions ?', 'Quand dois-je recommander du stock ?', 'Pourquoi un chiffre est vide ?'],
  'ai-coach': ['Que contient le rapport AI Coach ?', 'Quand arrive le prochain rapport ?', 'Comment améliorer mes résultats ?'],
  integrations: ['Comment connecter ma boutique YouCan ?', 'Comment connecter Shopify ?', 'Comment connecter WooCommerce ?'],
  livraison: ['Comment connecter mon transporteur ?', 'Quel mode d’envoi choisir ?', 'Pourquoi mes commandes attendent ?'],
  blacklist: ['Comment bloquer un client ?', 'Que se passe-t-il pour ses commandes ?', 'Comment débloquer un numéro ?'],
  credits: ['Pourquoi 5 DH ont été pris ?', 'Comment recharger ?', 'Combien de livraisons il me reste ?'],
  settings: ['Comment activer les notifications ?', 'Comment changer la langue ?', 'Comment passer en mode sombre ?'],
  billing: ['Comment recharger un solde ?', 'Pourquoi une commande attend le solde IA ?', 'Comment changer de formule ?'],
  clients: ['Qui sont mes meilleurs clients ?', 'Que veut dire « à risque » ?', 'Comment bloquer un client ?'],
  'agent-ia': ['Comment l’IA confirme mes commandes ?', 'Comment lire le taux de confirmation ?', 'Comment confirmer moi-même certaines commandes ?'],
  pixels: ['Comment ajouter mon pixel Meta ?', 'Comment ajouter mon pixel TikTok ?', 'Quand le pixel envoie un achat ?'],
  equipe: ['Comment ajouter un utilisateur à mon équipe ?', 'Combien coûte un utilisateur en plus ?', 'Comment installer l’app Confirmation sur le téléphone ?'],
}
export const DEFAULT_SUGGESTIONS = SUGGESTIONS.dashboard

export const suggestionsFor = (path: string | null | undefined) => SUGGESTIONS[pageKeyOf(path) ?? 'dashboard'] ?? DEFAULT_SUGGESTIONS

export const MESSAGE_MAX = 2000
export const TICKET_MIN = 5

export type TicketKind = 'complaint' | 'human' | 'bug'
export const TICKET_KINDS: readonly { kind: TicketKind; label: string }[] = [
  { kind: 'human', label: 'Question à l’équipe' },
  { kind: 'complaint', label: 'Réclamation' },
  { kind: 'bug', label: 'Problème technique' },
]
export const TICKET_STATUS: Record<'received' | 'done', string> = { received: 'Reçue', done: 'Traitée' }

/** Last browser errors, sent with a request to the team (5 at most, 300 characters each). */
export function pushError(list: string[], message: unknown): string[] {
  const m = typeof message === 'string' ? message.trim() : message instanceof Error ? message.message : ''
  if (!m) return list
  return [...list, m.slice(0, 300)].slice(-5)
}

/** An order number in the question (« commande 1234 », « #3D3EEB68 »), for the request form. */
export function orderRefIn(text: string): string | null {
  const m = text.match(/#\s?([A-Za-z0-9_-]{3,40})/) ?? text.match(/(?:commande|order|طلب|كوموند|komand|commande n°)\s*(?:n°|no|#)?\s*([A-Za-z0-9_-]{3,40})/i)
  return m ? m[1] : null
}
