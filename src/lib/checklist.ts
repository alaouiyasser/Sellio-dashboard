// « Démarrer avec Sellio » card: types of GET /api/onboarding/checklist (sellio/apps/api/src/modules/onboarding/
// checklist.ts) and what each step says and opens. Pure, no imports (tests/checklist.test.mjs).

export type ChecklistPath = 'store' | 'site' | 'choose'
export type StepId = 'plan' | 'store' | 'product' | 'carrier' | 'online' | 'share' | 'site' | 'first_order'
export type StepState = 'done' | 'todo' | 'pending'

export interface ChecklistStep { id: StepId; state: StepState }
export interface Checklist {
  path: ChecklistPath
  steps: ChecklistStep[]
  done: number
  total: number
  complete: boolean
  next: StepId | null
  storeSlug: string | null
  site: string | null
  /** The delivery company he named in the quiz while none is connected (older API: absent). */
  carrierChoice?: { slug: string | null; name: string | null; supported: boolean } | null
}

export interface StepCopy {
  title: string
  hint: string
  /** Main button of the step when it is the next one (null: nothing to open, e.g. the first order). */
  action: { label: string; href: string } | null
}

/** French source strings (keys of messages/ui/*.json). */
export const STEP_COPY: Record<StepId, StepCopy> = {
  plan: {
    title: 'Choisissez votre formule',
    hint: 'Vos commandes attendent, sans message au client, tant qu’aucune formule n’est active.',
    action: { label: 'Choisir ma formule', href: '/billing' },
  },
  store: {
    title: 'Créez votre boutique',
    hint: 'Votre site de vente Sellio, prêt en quelques minutes, sans rien installer.',
    action: { label: 'Créer ma boutique', href: '/store' },
  },
  product: {
    title: 'Ajoutez votre premier produit',
    hint: 'Une photo, un prix et une description : c’est ce que vos clients verront.',
    action: { label: 'Ajouter un produit', href: '/store?ouvrir=produits' },
  },
  carrier: {
    title: 'Connectez votre société de livraison',
    hint: 'Sellio lui envoie vos commandes confirmées, sans saisie à la main.',
    action: { label: 'Connecter ma livraison', href: '/livraison' },
  },
  online: {
    title: 'Mettez votre boutique en ligne',
    hint: 'Demandez l’activation : notre équipe vérifie votre boutique puis l’ouvre à vos clients.',
    action: { label: 'Mettre en ligne', href: '/store?ouvrir=en-ligne' },
  },
  share: {
    title: 'Partagez le lien de votre boutique',
    hint: 'Bio Instagram, statut WhatsApp, vos pubs : chaque visite peut devenir une commande.',
    action: null, // copy / WhatsApp buttons, built with the store link
  },
  site: {
    title: 'Connectez votre site',
    hint: 'YouCan, Shopify ou WooCommerce : vos commandes arrivent dans Sellio toutes seules.',
    action: { label: 'Connecter mon site', href: '/integrations' },
  },
  first_order: {
    title: 'Recevez votre première commande',
    hint: 'Elle s’affiche dans Commandes et votre client reçoit sa confirmation sur WhatsApp.',
    action: null,
  },
}

/** Delivery companies Sellio sends orders to (API AUTO_PUSH_CARRIERS: ozon, sendit, ameex, coliix, elite). */
export const LINKED_CARRIERS = 'Ozon Express, Sendit, Ameex, Coliix, Elite Delivery'

/**
 * The delivery step, said with the company he named in the quiz (26 Dec 2026): a linked one is named in the step;
 * one Sellio does not work with (Olivraison, Digylog…) is said plainly, with the linked ones and the team's help,
 * so the merchant never ends on a page that cannot connect his company. Pure; French source strings + values.
 */
export function carrierStepCopy(choice: Checklist['carrierChoice']): { title: string; titleVars?: string[]; hint: string; hintVars?: string[]; action: { label: string; href: string }; help: { label: string; href: string } | null } {
  if (choice?.supported && choice.name) {
    return {
      title: 'Connectez {0}', titleVars: [choice.name],
      hint: 'Collez la clé API de votre compte {0} : Sellio lui envoie vos commandes confirmées, sans saisie à la main.', hintVars: [choice.name],
      action: { label: 'Connecter ma livraison', href: '/livraison' }, help: null,
    }
  }
  if (choice && !choice.supported) {
    return {
      title: STEP_COPY.carrier.title,
      hint: choice.name
        ? '« {0} » n’est pas encore reliée à Sellio : Sellio ne peut pas lui envoyer vos commandes. Choisissez une société reliée ({1}) ou demandez à l’équipe de vous aider.'
        : 'Votre société de livraison n’est pas encore reliée à Sellio. Choisissez une société reliée ({1}) ou demandez à l’équipe de vous aider.',
      hintVars: [choice.name ?? '', LINKED_CARRIERS],
      action: { label: 'Voir les sociétés reliées', href: '/livraison' },
      help: { label: 'Être aidé par l’équipe', href: '/configuration/livraison' },
    }
  }
  return { title: STEP_COPY.carrier.title, hint: STEP_COPY.carrier.hint, action: STEP_COPY.carrier.action!, help: null }
}

export const PENDING_HINT = 'Activation demandée : notre équipe vérifie votre boutique. Vous serez prévenu ici.'

/** The two choices when the account has neither a Sellio store nor a site yet. */
export const CHOOSE_OPTIONS = [
  { id: 'store', title: 'Je n’ai pas de site', hint: 'Créez votre boutique Sellio', href: '/store' },
  { id: 'site', title: 'J’ai un site', hint: 'YouCan, Shopify ou WooCommerce', href: '/integrations' },
] as const

/** Hidden by the merchant (« Masquer »), per account, in this browser. */
export const HIDDEN_KEY = 'sellio-start-hidden'
export const isHidden = (raw: string | null | undefined, tenantId: string) =>
  (raw ?? '').split(',').filter(Boolean).includes(tenantId)
export const withHidden = (raw: string | null | undefined, tenantId: string) =>
  [...new Set([...(raw ?? '').split(',').filter(Boolean), tenantId])].slice(-20).join(',')

/**
 * Show the card? Never once complete or hidden. On the Orders page only while no real order arrived
 * (an established merchant keeps his list as it was).
 */
export function showChecklist(c: Checklist | null, where: 'dashboard' | 'orders', hidden: boolean): boolean {
  if (!c || c.complete || hidden) return false
  if (where === 'orders') return !c.steps.some((s) => s.id === 'first_order' && s.state === 'done')
  return true
}

/** Message for « Partager sur WhatsApp » (French source; the card translates it into the merchant's language). */
export const SHARE_MESSAGE = 'Découvrez ma boutique : {0}'
export const whatsappShareUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`
