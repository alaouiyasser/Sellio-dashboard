// French labels of the quiz answers (translated with tx()). Shared by /demarrer and the founder console.
export const BUCKET_LABEL: Record<string, string> = {
  '0': 'Pas encore de commandes', '1-5': '1 à 5 commandes', '6-15': '6 à 15 commandes', '16-30': '16 à 30 commandes', '30+': 'Plus de 30 commandes',
}
export const PAIN_LABEL: Record<string, string> = {
  no_site: 'Je n’ai pas de site pour vendre',
  messages_overload: 'Trop de messages à gérer (Instagram, WhatsApp)',
  carrier_entry: 'Je saisis les colis à la main chez le livreur',
  disorganized: 'Mes commandes sont mal organisées',
  other: 'Autre',
}
export const SOURCE_LABEL: Record<string, string> = {
  instagram_dm: 'Messages Instagram', whatsapp: 'WhatsApp', site: 'Mon site', plusieurs: 'Plusieurs à la fois',
}
export const WEBSITE_LABEL: Record<string, string> = {
  non: 'Je n’ai pas de site', shopify: 'Shopify', youcan: 'YouCan', woocommerce: 'WooCommerce', autre: 'Un autre site',
}
