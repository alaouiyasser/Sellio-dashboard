// Languages of the public store pages (<slug>.sellioagency.store): French, English, Arabic (RTL). Buyer-facing UI text
// only: what the merchant wrote (store name, products, descriptions, delivery / return texts, announcement, categories,
// options, reviews) is shown exactly as written. Not the dashboard's i18n (lib/i18n.ts tx()), which follows the
// merchant's dashboard language.
// - The dictionary is keyed by the exact French text (the text the pages have always shown); {0} {1} are placeholders.
// - st(): French returns the key, a missing entry falls back to French (never an empty label).
// - « Marque::véhicule »: the same French word with another meaning (a car's make, not a brand); French shows the
//   part before « :: ».
// - The language is the buyer's choice, kept in the sf_lang cookie (read by the store layout and the page metadata).
// No imports: tested with `node --test` (tests/store-i18n.test.mjs).

export type StoreLang = 'fr' | 'en' | 'ar'
export const STORE_LANGS: readonly StoreLang[] = ['fr', 'en', 'ar']
export const STORE_LANG_COOKIE = 'sf_lang'
/** One year, in seconds. */
export const STORE_LANG_COOKIE_MAX_AGE = 60 * 60 * 24 * 365

export const isStoreLang = (v: unknown): v is StoreLang => v === 'fr' || v === 'en' || v === 'ar'
/** A cookie value (or anything) → a store language; French when absent or unknown. */
export const storeLangOf = (v: unknown): StoreLang => (isStoreLang(v) ? v : 'fr')
export const dirOf = (lang: StoreLang): 'ltr' | 'rtl' => (lang === 'ar' ? 'rtl' : 'ltr')

/** The switcher's labels: short mark on the button, the language's own name for screen readers and the tooltip. */
export const STORE_LANG_LABELS: Record<StoreLang, { short: string; name: string }> = {
  fr: { short: 'FR', name: 'Français' },
  en: { short: 'EN', name: 'English' },
  ar: { short: 'ع', name: 'العربية' },
}

/** The cookie line written by the switcher (document.cookie): whole site, one year, never sent cross-site. */
export const storeLangCookie = (lang: StoreLang) => `${STORE_LANG_COOKIE}=${lang}; path=/; max-age=${STORE_LANG_COOKIE_MAX_AGE}; SameSite=Lax`

/** Reads sf_lang from a Cookie header / document.cookie string. */
export function storeLangFromCookieHeader(header: string | null | undefined): StoreLang {
  const m = new RegExp(`(?:^|;\\s*)${STORE_LANG_COOKIE}=([^;]*)`).exec(String(header ?? ''))
  return storeLangOf(m?.[1]?.trim())
}

// ─── Dictionary ──────────────────────────────────────────────────────────────

export interface StoreTranslation { en: string; ar: string }

export const STORE_DICT: Record<string, StoreTranslation> = {
  // Language switcher
  'Langue': { en: 'Language', ar: 'اللغة' },

  // Page metadata, error and not-found pages
  'Boutique introuvable': { en: 'Store not found', ar: 'المتجر غير موجود' },
  'Produit introuvable': { en: 'Product not found', ar: 'المنتج غير موجود' },
  'Paiement à la livraison': { en: 'Cash on delivery', ar: 'الدفع عند الاستلام' },
  '{0} · Paiement à la livraison': { en: '{0} · Cash on delivery', ar: '{0} · الدفع عند الاستلام' },
  'Merci pour votre commande': { en: 'Thank you for your order', ar: 'شكرًا على طلبك' },
  'Donner votre avis': { en: 'Leave a review', ar: 'شاركنا رأيك' },
  'Boutique momentanément indisponible': { en: 'Store temporarily unavailable', ar: 'المتجر غير متاح مؤقتًا' },
  'Réessayez dans un instant.': { en: 'Please try again in a moment.', ar: 'يرجى المحاولة مرة أخرى بعد قليل.' },
  'Réessayer': { en: 'Try again', ar: 'إعادة المحاولة' },
  'Page introuvable': { en: 'Page not found', ar: 'الصفحة غير موجودة' },
  'Cette boutique ou ce produit n’existe pas, ou n’est pas en ligne.': {
    en: 'This store or product does not exist, or is not online.',
    ar: 'هذا المتجر أو هذا المنتج غير موجود، أو غير متاح على الإنترنت.',
  },

  // Frame: preview banner, announcement, header, footer, floating WhatsApp
  'Aperçu': { en: 'Preview', ar: 'معاينة' },
  'Aperçu : seul vous voyez cette boutique tant qu’elle n’est pas en ligne. Les commandes y sont désactivées.': {
    en: 'Preview: only you can see this store until it is online. Orders are disabled.',
    ar: 'معاينة: أنت وحدك ترى هذا المتجر إلى أن يصبح متاحًا على الإنترنت. الطلبات معطّلة فيه.',
  },
  'Annonce': { en: 'Announcement', ar: 'إعلان' },
  'Nous écrire sur WhatsApp': { en: 'Message us on WhatsApp', ar: 'راسلنا على واتساب' },
  '{0} sur {1}': { en: '{0} on {1}', ar: '{0} على {1}' },
  'Bonjour {0}, ': { en: 'Hello {0}, ', ar: 'مرحبًا {0}، ' },
  'Panier ({0})': { en: 'Cart ({0})', ar: 'السلة ({0})' },

  // Prices, product cards
  'À partir de': { en: 'From', ar: 'ابتداءً من' },
  'Épuisé': { en: 'Sold out', ar: 'نفد المخزون' },
  'Note {0} sur 5, {1}': { en: 'Rated {0} out of 5, {1}', ar: 'التقييم {0} من 5، {1}' },
  '{0} sur 5': { en: '{0} out of 5', ar: '{0} من 5' },
  'sur 5': { en: 'out of 5', ar: 'من 5' },

  // Hero, categories, generic blocks
  'Commander — paiement à la livraison': { en: 'Order now — pay on delivery', ar: 'اطلب الآن — الدفع عند الاستلام' },
  'Catégories': { en: 'Categories', ar: 'التصنيفات' },
  'Notre sélection': { en: 'Our selection', ar: 'مختاراتنا' },
  'Nouveautés': { en: 'New arrivals', ar: 'وصل حديثًا' },
  'Pourquoi commander chez nous': { en: 'Why order from us', ar: 'لماذا تطلب منا' },
  'Guide des tailles': { en: 'Size guide', ar: 'دليل المقاسات' },
  'Conseils d’utilisation': { en: 'Usage tips', ar: 'نصائح الاستخدام' },
  'Vous payez en espèces à la réception de votre colis. Rien à payer en ligne.': {
    en: 'You pay in cash when you receive your parcel. Nothing to pay online.',
    ar: 'تدفع نقدًا عند استلام طردك. لا شيء تدفعه عبر الإنترنت.',
  },
  'Commande confirmée sur WhatsApp': { en: 'Order confirmed on WhatsApp', ar: 'تأكيد الطلب عبر واتساب' },
  'Nous vous écrivons sur WhatsApp pour confirmer votre commande avant l’envoi.': {
    en: 'We message you on WhatsApp to confirm your order before it is shipped.',
    ar: 'نراسلك على واتساب لتأكيد طلبك قبل الشحن.',
  },
  'Livraison à votre adresse': { en: 'Delivery to your address', ar: 'التوصيل إلى عنوانك' },
  'Votre colis est livré à l’adresse indiquée dans le formulaire.': {
    en: 'Your parcel is delivered to the address given in the form.',
    ar: 'يُسلَّم طردك إلى العنوان المذكور في الاستمارة.',
  },
  'Comment ça marche': { en: 'How it works', ar: 'كيف يتم الطلب' },
  'Vous commandez en 30 secondes': { en: 'You order in 30 seconds', ar: 'تطلب في 30 ثانية' },
  'Nom, téléphone, ville et adresse : c’est tout.': { en: 'Name, phone, city and address: that’s all.', ar: 'الاسم والهاتف والمدينة والعنوان: هذا كل شيء.' },
  'Nous confirmons sur WhatsApp': { en: 'We confirm on WhatsApp', ar: 'نؤكد عبر واتساب' },
  'Vous recevez un message pour valider la commande.': { en: 'You receive a message to confirm the order.', ar: 'تصلك رسالة لتأكيد الطلب.' },
  'Vous payez à la livraison': { en: 'You pay on delivery', ar: 'تدفع عند الاستلام' },
  'Le livreur vous remet le colis, vous payez à ce moment-là.': {
    en: 'The courier hands you the parcel and you pay at that moment.',
    ar: 'يسلّمك عامل التوصيل الطرد، وتدفع في تلك اللحظة.',
  },
  'Choisissez selon l’âge de l’enfant. Les tranches d’âge proposées sont celles indiquées sur chaque produit.': {
    en: 'Choose according to the child’s age. The age ranges offered are those shown on each product.',
    ar: 'اختر حسب عمر الطفل. الفئات العمرية المتوفرة هي المذكورة في كل منتج.',
  },
  'Choisissez la taille que vous portez d’habitude, et vérifiez la longueur indiquée sur le produit.': {
    en: 'Choose the size you usually wear, and check the length shown on the product.',
    ar: 'اختر المقاس الذي ترتديه عادةً، وتحقق من الطول المذكور في المنتج.',
  },
  'Choisissez la taille ou la pointure que vous portez d’habitude. Les tailles proposées sont celles indiquées sur chaque produit.': {
    en: 'Choose the clothing or shoe size you usually wear. The sizes offered are those shown on each product.',
    ar: 'اختر مقاس الملابس أو الحذاء الذي ترتديه عادةً. المقاسات المتوفرة هي المذكورة في كل منتج.',
  },
  'Choisissez la taille que vous portez d’habitude. Les tailles proposées sont celles indiquées sur chaque produit.': {
    en: 'Choose the size you usually wear. The sizes offered are those shown on each product.',
    ar: 'اختر المقاس الذي ترتديه عادةً. المقاسات المتوفرة هي المذكورة في كل منتج.',
  },
  'Un doute entre deux tailles ? Demandez-nous sur WhatsApp avant de commander.': {
    en: 'Unsure between two sizes? Ask us on WhatsApp before you order.',
    ar: 'متردد بين مقاسين؟ اسألنا على واتساب قبل الطلب.',
  },
  'Un doute ? Indiquez-le lors de la confirmation de votre commande.': {
    en: 'Not sure? Let us know when we confirm your order.',
    ar: 'لديك شك؟ أخبرنا بذلك عند تأكيد طلبك.',
  },
  'Lisez la description du produit : les conseils du vendeur y sont indiqués.': {
    en: 'Read the product description: the seller’s advice is given there.',
    ar: 'اقرأ وصف المنتج: نصائح البائع مذكورة فيه.',
  },
  'Pour un soin de la peau ou des cheveux, faites un essai sur une petite zone avant la première utilisation.': {
    en: 'For skin or hair care, do a patch test on a small area before first use.',
    ar: 'بالنسبة لمنتجات العناية بالبشرة أو الشعر، جرّبها على منطقة صغيرة قبل الاستخدام الأول.',
  },
  'Conservez les produits naturels au sec, à l’abri de la chaleur et de la lumière.': {
    en: 'Keep natural products dry, away from heat and light.',
    ar: 'احفظ المنتجات الطبيعية في مكان جاف، بعيدًا عن الحرارة والضوء.',
  },
  'Conservez votre parfum à l’abri de la lumière et de la chaleur, flacon bien fermé.': {
    en: 'Keep your perfume away from light and heat, with the bottle tightly closed.',
    ar: 'احفظ عطرك بعيدًا عن الضوء والحرارة، مع إغلاق القارورة بإحكام.',
  },
  'Gardez l’emballage le temps de vérifier que tout vous convient.': {
    en: 'Keep the packaging until you have checked that everything suits you.',
    ar: 'احتفظ بالتغليف إلى أن تتأكد من أن كل شيء يناسبك.',
  },
  'Une question avant ou après la commande ? Écrivez-nous sur WhatsApp.': {
    en: 'A question before or after ordering? Message us on WhatsApp.',
    ar: 'لديك سؤال قبل الطلب أو بعده؟ راسلنا على واتساب.',
  },
  'Une question ? Posez-la lors de la confirmation de votre commande.': {
    en: 'A question? Ask it when we confirm your order.',
    ar: 'لديك سؤال؟ اطرحه عند تأكيد طلبك.',
  },
  'Bonjour, j’ai une question sur les tailles : ': { en: 'Hello, I have a question about sizes: ', ar: 'مرحبًا، لدي سؤال عن المقاسات: ' },
  'Un doute entre deux tailles ?': { en: 'Unsure between two sizes?', ar: 'متردد بين مقاسين؟' },
  'Écrivez-nous sur WhatsApp.': { en: 'Message us on WhatsApp.', ar: 'راسلنا على واتساب.' },
  '{0} : choix disponibles': { en: '{0}: available options', ar: '{0}: الخيارات المتوفرة' },
  'Tableau des tailles, défilement horizontal': { en: 'Size chart, scrolls horizontally', ar: 'جدول المقاسات، قابل للتمرير أفقيًا' },
  'épuisé': { en: 'sold out', ar: 'نفد' },
  'Comment mesurer': { en: 'How to measure', ar: 'كيفية أخذ القياسات' },
  'Comment prendre les mesures': { en: 'How to take your measurements', ar: 'طريقة أخذ القياسات' },
  '{0} · mesures en cm': { en: '{0} · measurements in cm', ar: '{0} · القياسات بالسنتيمتر' },
  'Confirmation sur WhatsApp': { en: 'Confirmation on WhatsApp', ar: 'التأكيد عبر واتساب' },
  'Rien à payer en ligne': { en: 'Nothing to pay online', ar: 'لا حاجة للدفع عبر الإنترنت' },
  'Questions fréquentes': { en: 'Frequently asked questions', ar: 'الأسئلة الشائعة' },
  'Comment se passe la livraison ?': { en: 'How does delivery work?', ar: 'كيف يتم التوصيل؟' },
  'Après votre commande, nous vous contactons sur WhatsApp pour confirmer l’adresse et la livraison.': {
    en: 'After you order, we contact you on WhatsApp to confirm the address and delivery.',
    ar: 'بعد طلبك، نتواصل معك عبر واتساب لتأكيد العنوان والتوصيل.',
  },
  'Comment payer ?': { en: 'How do I pay?', ar: 'كيف أدفع؟' },
  'En espèces, à la livraison, quand vous recevez votre colis. Aucun paiement en ligne n’est demandé.': {
    en: 'In cash, on delivery, when you receive your parcel. No online payment is required.',
    ar: 'نقدًا عند التوصيل، حين تستلم طردك. لا يُطلب أي دفع عبر الإنترنت.',
  },
  'Comment ma commande est-elle confirmée ?': { en: 'How is my order confirmed?', ar: 'كيف يتم تأكيد طلبي؟' },
  'Vous recevez un message WhatsApp au numéro indiqué dans le formulaire pour confirmer votre commande.': {
    en: 'You receive a WhatsApp message on the number given in the form to confirm your order.',
    ar: 'تصلك رسالة واتساب على الرقم المذكور في الاستمارة لتأكيد طلبك.',
  },
  'Puis-je retourner un produit ?': { en: 'Can I return a product?', ar: 'هل يمكنني إرجاع منتج؟' },
  'Une autre question ?': { en: 'Any other question?', ar: 'سؤال آخر؟' },
  'Écrivez-nous sur WhatsApp, nous vous répondons.': { en: 'Message us on WhatsApp and we will reply.', ar: 'راسلنا على واتساب وسنرد عليك.' },
  'Livraison et retours': { en: 'Delivery and returns', ar: 'التوصيل والإرجاع' },
  'Photos': { en: 'Photos', ar: 'الصور' },
  'Agrandir la photo {0}': { en: 'Enlarge photo {0}', ar: 'تكبير الصورة {0}' },

  // Product page
  'Ce produit n’est pas disponible pour le moment.': { en: 'This product is not available at the moment.', ar: 'هذا المنتج غير متوفر حاليًا.' },
  'Choisissez : {0}': { en: 'Choose: {0}', ar: 'اختر: {0}' },

  // Packs (components/storefront/PackChooser.tsx)
  'Packs': { en: 'Bundles', ar: 'الباقات' },
  'Contenu du pack': { en: 'What is in the bundle', ar: 'محتوى الباقة' },
  '{0} sur {1} choisis': { en: '{0} of {1} chosen', ar: 'تم اختيار {0} من {1}' },
  'Vendu seul : {0}': { en: 'Sold alone: {0}', ar: 'السعر منفردًا: {0}' },
  'Vous économisez {0} avec ce pack': { en: 'You save {0} with this bundle', ar: 'توفّر {0} مع هذه الباقة' },
  'Ce pack n’est pas disponible pour le moment.': { en: 'This bundle is not available at the moment.', ar: 'هذه الباقة غير متاحة حاليًا.' },
  'Cette combinaison n’est pas disponible.': { en: 'This combination is not available.', ar: 'هذا الاختيار غير متوفر.' },
  'En rupture de stock': { en: 'Out of stock', ar: 'نفد من المخزون' },
  'Photo {0}': { en: 'Photo {0}', ar: 'الصورة {0}' },
  '{0} (épuisé)': { en: '{0} (sold out)', ar: '{0} (نفد)' },
  'Offres': { en: 'Offers', ar: 'العروض' },
  'Quantité': { en: 'Quantity', ar: 'الكمية' },
  'Ajouter au panier': { en: 'Add to cart', ar: 'أضف إلى السلة' },
  'Commander maintenant': { en: 'Order now', ar: 'اطلب الآن' },
  'Fermer le formulaire': { en: 'Close the form', ar: 'إغلاق الاستمارة' },
  'Réf. {0}': { en: 'Ref. {0}', ar: 'المرجع: {0}' },
  'Commander': { en: 'Order now', ar: 'اطلب الآن' },
  'Vous aimerez aussi': { en: 'You may also like', ar: 'قد يعجبك أيضًا' },
  'Agrandir la photo : {0}': { en: 'Enlarge photo: {0}', ar: 'تكبير الصورة: {0}' },
  'Livraison gratuite': { en: 'Free delivery', ar: 'توصيل مجاني' },
  'Livraison incluse': { en: 'Delivery included', ar: 'التوصيل مشمول في السعر' },
  'Offre valable encore {0}': { en: 'Offer ends in {0}', ar: 'الوقت المتبقي للعرض: {0}' },
  'Retours possibles : voir les conditions': { en: 'Returns accepted: see conditions', ar: 'الإرجاع ممكن: اطّلع على الشروط' },
  // Photo viewer (Lightbox)
  'Fermer': { en: 'Close', ar: 'إغلاق' },
  'Photo précédente': { en: 'Previous photo', ar: 'الصورة السابقة' },
  'Photo suivante': { en: 'Next photo', ar: 'الصورة التالية' },
  'Zoomer': { en: 'Zoom in', ar: 'تكبير' },
  'Dézoomer': { en: 'Zoom out', ar: 'تصغير' },
  'Photo {0} sur {1}': { en: 'Photo {0} of {1}', ar: 'الصورة {0} من {1}' },

  // Cart and COD form
  'Votre panier': { en: 'Your cart', ar: 'سلة التسوق' },
  'Votre panier est vide.': { en: 'Your cart is empty.', ar: 'سلة التسوق فارغة.' },
  'Retirer {0}': { en: 'Remove {0}', ar: 'إزالة {0}' },
  'Sous-total': { en: 'Subtotal', ar: 'المجموع الفرعي' },
  'Diminuer la quantité': { en: 'Decrease quantity', ar: 'إنقاص الكمية' },
  'Augmenter la quantité': { en: 'Increase quantity', ar: 'زيادة الكمية' },
  'Nom complet': { en: 'Full name', ar: 'الاسم الكامل' },
  'Votre nom': { en: 'Your name', ar: 'اسمك' },
  'Téléphone': { en: 'Phone', ar: 'الهاتف' },
  'Adresse': { en: 'Address', ar: 'العنوان' },
  'Quartier, rue, numéro': { en: 'Neighbourhood, street, number', ar: 'الحي، الشارع، الرقم' },
  'Ajouter une note pour le livreur': { en: 'Add a note for the delivery driver', ar: 'أضف ملاحظة لعامل التوصيل' },
  'Note pour le livreur': { en: 'Note for the delivery driver', ar: 'ملاحظة لعامل التوصيل' },
  '(facultatif)': { en: '(optional)', ar: '(اختياري)' },
  'Ex : appelez-moi avant de venir, je suis là après 18h': {
    en: 'E.g. call me before you come, I am home after 6 pm',
    ar: 'مثال: اتصل بي قبل المجيء، أنا في المنزل بعد الساعة 6 مساءً',
  },
  'Plus que {0} pour la livraison gratuite': { en: 'Only {0} away from free delivery', ar: 'تبقّى {0} فقط للحصول على توصيل مجاني' },
  'Choisissez votre ville dans la liste': { en: 'Choose your city from the list', ar: 'اختر مدينتك من القائمة' },
  'Code promo invalide': { en: 'Invalid promo code', ar: 'رمز الخصم غير صالح' },
  'Trop de commandes en ce moment, réessayez dans une minute': {
    en: 'Too many orders right now, please try again in a minute',
    ar: 'طلبات كثيرة في هذه اللحظة، يرجى المحاولة بعد دقيقة',
  },
  'Commande non enregistrée, réessayez': { en: 'Order not placed, please try again', ar: 'لم يتم تسجيل الطلب، يرجى المحاولة مرة أخرى' },
  'Connexion impossible. Vérifiez votre connexion et réessayez.': {
    en: 'Unable to connect. Check your connection and try again.',
    ar: 'تعذّر الاتصال. تحقق من اتصالك بالإنترنت وحاول مرة أخرى.',
  },
  'Code {0}': { en: 'Code {0}', ar: 'الرمز {0}' },
  'Livraison': { en: 'Delivery', ar: 'التوصيل' },
  'Incluse': { en: 'Included', ar: 'مشمول' },
  'Gratuite': { en: 'Free', ar: 'مجاني' },
  'selon votre ville': { en: 'depends on your city', ar: 'حسب مدينتك' },
  'Total': { en: 'Total', ar: 'الإجمالي' },
  'Commandes désactivées (aperçu)': { en: 'Orders disabled (preview)', ar: 'الطلبات معطّلة (معاينة)' },
  'Commander — {0} à la livraison': { en: 'Order now — pay {0} on delivery', ar: 'اطلب الآن — ادفع {0} عند الاستلام' },
  'Paiement à la livraison. Confirmation sur WhatsApp.': { en: 'Cash on delivery. Confirmation on WhatsApp.', ar: 'الدفع عند الاستلام. التأكيد عبر واتساب.' },
  'Vérification du code…': { en: 'Checking the code…', ar: 'جارٍ التحقق من الرمز…' },
  'Code appliqué : -{0} et livraison offerte': { en: 'Code applied: -{0} and free delivery', ar: 'تم تطبيق الرمز: -{0} وتوصيل مجاني' },
  'Code appliqué : -{0}': { en: 'Code applied: -{0}', ar: 'تم تطبيق الرمز: -{0}' },
  'Code appliqué : livraison offerte': { en: 'Code applied: free delivery', ar: 'تم تطبيق الرمز: توصيل مجاني' },
  'Code appliqué': { en: 'Code applied', ar: 'تم تطبيق الرمز' },
  'Le code sera vérifié avec votre commande': { en: 'The code will be checked when you place your order', ar: 'سيتم التحقق من الرمز مع طلبك' },
  'Retirer': { en: 'Remove', ar: 'إزالة' },
  'Vous avez un code promo ?': { en: 'Have a promo code?', ar: 'لديك رمز خصم؟' },
  'Code promo': { en: 'Promo code', ar: 'رمز الخصم' },
  'Votre code': { en: 'Your code', ar: 'رمزك' },
  'Appliquer': { en: 'Apply', ar: 'تطبيق' },
  '{0} : {1}': { en: '{0}: {1}', ar: '{0}: {1}' },
  '({0} de produits)': { en: '(minimum {0} in products)', ar: '(حد أدنى {0} من المنتجات)' },
  '{0} articles maximum par produit et {1} produits au maximum': {
    en: 'Maximum {0} items per product and {1} products in total',
    ar: 'الحد الأقصى {0} قطع لكل منتج و{1} منتجًا في المجموع',
  },
  '{0} ajouté au panier': { en: '{0} added to cart', ar: 'تمت إضافة {0} إلى السلة' },
  'Voir le panier': { en: 'View cart', ar: 'عرض السلة' },

  // City field
  'Ville': { en: 'City', ar: 'المدينة' },
  'Votre ville': { en: 'Your city', ar: 'مدينتك' },
  'Choisir ma ville dans la liste': { en: 'Choose my city from the list', ar: 'اختيار مدينتي من القائمة' },
  'Choisissez votre ville': { en: 'Choose your city', ar: 'اختر مدينتك' },
  'Tapez le nom de votre ville': { en: 'Type the name of your city', ar: 'اكتب اسم مدينتك' },
  'Chargement des villes…': { en: 'Loading cities…', ar: 'جارٍ تحميل المدن…' },
  'Ville choisie dans la liste.': { en: 'City chosen from the list.', ar: 'تم اختيار المدينة من القائمة.' },
  'Changer': { en: 'Change', ar: 'تغيير' },
  'Aucune ville ne correspond.': { en: 'No matching city.', ar: 'لا توجد مدينة مطابقة.' },
  'Ma ville n’est pas listée': { en: 'My city is not listed', ar: 'مدينتي غير موجودة في القائمة' },
  'La livraison n’est pas disponible dans votre ville.': { en: 'Delivery is not available in your city.', ar: 'التوصيل غير متوفر في مدينتك.' },
  'Écrivez-nous sur WhatsApp': { en: 'Message us on WhatsApp', ar: 'راسلنا على واتساب' },
  'Bonjour {0}, livrez-vous à {1} ?': { en: 'Hello {0}, do you deliver to {1}?', ar: 'مرحبًا {0}، هل توصلون إلى {1}؟' },

  // Order checks (lib/storefront.ts checkOrder) and the Sellio API's answers to the order, the quote and the coupon
  'Indiquez votre nom': { en: 'Enter your name', ar: 'أدخل اسمك' },
  'Numéro de téléphone invalide (ex : 06 12 34 56 78)': { en: 'Invalid phone number (e.g. 06 12 34 56 78)', ar: 'رقم الهاتف غير صالح (مثال: 06 12 34 56 78)' },
  'Indiquez votre ville': { en: 'Enter your city', ar: 'أدخل مدينتك' },
  'Choisissez votre ville dans la liste, ou « Ma ville n’est pas listée »': {
    en: 'Choose your city from the list, or “My city is not listed”',
    ar: 'اختر مدينتك من القائمة، أو «مدينتي غير موجودة في القائمة»',
  },
  'Indiquez votre adresse': { en: 'Enter your address', ar: 'أدخل عنوانك' },
  'Choisissez un produit': { en: 'Choose a product', ar: 'اختر منتجًا' },
  '{0} produits au maximum': { en: '{0} products maximum', ar: '{0} منتجًا كحد أقصى' },
  'Quantité entre 1 et {0}': { en: 'Quantity between 1 and {0}', ar: 'الكمية بين 1 و{0}' },
  'Ville inconnue': { en: 'Unknown city', ar: 'مدينة غير معروفة' },
  'Commande refusée': { en: 'Order refused', ar: 'تم رفض الطلب' },
  'Produit introuvable ou plus en vente': { en: 'Product not found or no longer for sale', ar: 'المنتج غير موجود أو لم يعد معروضًا للبيع' },
  '{0} : il en reste {1}': { en: '{0}: only {1} left', ar: '{0}: تبقّى {1} فقط' },
  'Ce pack vient de changer : rechargez la page et choisissez à nouveau': {
    en: 'This bundle has just changed: reload the page and choose again',
    ar: 'تم تعديل هذه الباقة للتو: أعد تحميل الصفحة واختر من جديد',
  },
  // Size finder (lib/size-guide.ts)
  'Trouver ma taille': { en: 'Find my size', ar: 'اعرف مقاسك' },
  'Votre taille (cm)': { en: 'Your height (cm)', ar: 'طولك (سم)' },
  'Votre poids (kg)': { en: 'Your weight (kg)', ar: 'وزنك (كغ)' },
  'Taille de l’enfant (cm)': { en: 'Child’s height (cm)', ar: 'طول الطفل (سم)' },
  'Poids de l’enfant (kg)': { en: 'Child’s weight (kg)', ar: 'وزن الطفل (كغ)' },
  'Votre tour de taille (cm)': { en: 'Your waist (cm)', ar: 'محيط خصرك (سم)' },
  'Longueur de votre pied (cm)': { en: 'Length of your foot (cm)', ar: 'طول قدمك (سم)' },
  'si vous le connaissez': { en: 'if you know it', ar: 'إن كنت تعرفه' },
  'facultatif': { en: 'optional', ar: 'اختياري' },
  'Votre taille conseillée': { en: 'Your recommended size', ar: 'المقاس المناسب لك' },
  'Choisir {0}': { en: 'Choose {0}', ar: 'اختر {0}' },
  'Pour être plus à l’aise, prenez {0}.': { en: 'For a looser fit, take {0}.', ar: 'لراحة أكثر، خذ {0}.' },
  'Cette taille est épuisée pour le moment.': { en: 'This size is sold out for now.', ar: 'هذا المقاس غير متوفر حاليًا.' },
  'Ces mesures dépassent la plus grande taille ({0}).': { en: 'These measurements are above the largest size ({0}).', ar: 'هذه القياسات أكبر من أكبر مقاس متوفر ({0}).' },
  'Ces mesures sont en dessous de la plus petite taille ({0}).': { en: 'These measurements are below the smallest size ({0}).', ar: 'هذه القياسات أصغر من أصغر مقاس متوفر ({0}).' },
  'Voir toutes les tailles': { en: 'See all sizes', ar: 'عرض كل المقاسات' },
  'Conseillée pour vous : {0}': { en: 'Recommended for you: {0}', ar: 'المناسب لك: {0}' },
  'Convient à : {0}': { en: 'Fits: {0}', ar: 'يناسب: {0}' },
  'Posez le talon contre un mur et mesurez jusqu’au bout du plus long orteil.': {
    en: 'Put your heel against a wall and measure to the tip of your longest toe.',
    ar: 'ضع كعبك على الحائط وقِس حتى طرف أطول إصبع.',
  },
  'Passez un mètre autour de la taille, là où vous portez le pantalon.': {
    en: 'Put a tape measure around your waist, where you wear your trousers.',
    ar: 'لفّ شريط القياس حول خصرك، حيث تلبس السروال.',
  },
  'Poids (kg)': { en: 'Weight (kg)', ar: 'الوزن (كغ)' },
  'Hauteur (cm)': { en: 'Height (cm)', ar: 'الطول (سم)' },
  'Tour de taille (cm)': { en: 'Waist (cm)', ar: 'محيط الخصر (سم)' },
  'Longueur du pied (cm)': { en: 'Foot length (cm)', ar: 'طول القدم (سم)' },
  'Touchez votre taille pour la choisir.': { en: 'Tap your size to choose it.', ar: 'اضغط على مقاسك لاختياره.' },
  '{0} articles au maximum par commande': { en: '{0} items maximum per order', ar: '{0} منتجًا كحد أقصى في الطلب الواحد' },
  '{0} : en rupture de stock': { en: '{0}: out of stock', ar: '{0}: نفد من المخزون' },
  'La livraison n’est pas disponible dans votre ville': { en: 'Delivery is not available in your city', ar: 'التوصيل غير متوفر في مدينتك' },
  'Cette boutique n’est pas encore en ligne': { en: 'This store is not online yet', ar: 'هذا المتجر غير متاح على الإنترنت بعد' },
  'Trop de demandes, réessayez dans une minute': { en: 'Too many requests, please try again in a minute', ar: 'طلبات كثيرة، يرجى المحاولة بعد دقيقة' },
  'Vous avez déjà commandé plusieurs fois. Nous vous contactons sur WhatsApp.': {
    en: 'You have already ordered several times. We will contact you on WhatsApp.',
    ar: 'لقد طلبت عدة مرات بالفعل. سنتواصل معك عبر واتساب.',
  },
  'Boutique indisponible, réessayez': { en: 'Store unavailable, please try again', ar: 'المتجر غير متاح، يرجى المحاولة مرة أخرى' },
  'Erreur interne, réessayez': { en: 'Internal error, please try again', ar: 'خطأ داخلي، يرجى المحاولة مرة أخرى' },
  'Ce code promo n’est plus actif': { en: 'This promo code is no longer active', ar: 'رمز الخصم هذا لم يعد مفعّلًا' },
  'Ce code promo n’est pas encore valable': { en: 'This promo code is not valid yet', ar: 'رمز الخصم هذا غير صالح بعد' },
  'Ce code promo a expiré': { en: 'This promo code has expired', ar: 'انتهت صلاحية رمز الخصم هذا' },
  'Ce code promo a atteint sa limite d’utilisation': { en: 'This promo code has reached its usage limit', ar: 'بلغ رمز الخصم هذا حدّ الاستخدام' },
  'Vous avez déjà utilisé ce code promo': { en: 'You have already used this promo code', ar: 'لقد استخدمت رمز الخصم هذا من قبل' },
  'Montant minimum non atteint pour ce code promo': { en: 'Minimum amount not reached for this promo code', ar: 'لم يتم بلوغ الحد الأدنى للمبلغ لرمز الخصم هذا' },
  'Ce code promo ne s’applique pas aux produits de votre panier': {
    en: 'This promo code does not apply to the products in your cart',
    ar: 'رمز الخصم هذا لا ينطبق على المنتجات الموجودة في سلتك',
  },

  // Reviews
  'Voir la photo {0} de l’avis': { en: 'View photo {0} of the review', ar: 'عرض الصورة {0} من التقييم' },
  'Achat vérifié': { en: 'Verified purchase', ar: 'عملية شراء موثّقة' },
  'Photo de l’avis': { en: 'Review photo', ar: 'صورة التقييم' },
  'Avis clients': { en: 'Customer reviews', ar: 'آراء العملاء' },
  'Voir plus d’avis': { en: 'See more reviews', ar: 'عرض المزيد من التقييمات' },

  // Review page (/avis/<token>) and the API's answers to it
  'Décevant': { en: 'Disappointing', ar: 'مخيّب للآمال' },
  'Moyen': { en: 'Average', ar: 'متوسط' },
  'Bien': { en: 'Good', ar: 'جيد' },
  'Très bien': { en: 'Very good', ar: 'جيد جدًا' },
  'Excellent': { en: 'Excellent', ar: 'ممتاز' },
  'Ce lien n’est pas valide. Vérifiez le lien reçu sur WhatsApp.': {
    en: 'This link is not valid. Check the link you received on WhatsApp.',
    ar: 'هذا الرابط غير صالح. تحقق من الرابط الذي وصلك على واتساب.',
  },
  'Page indisponible, réessayez dans un instant.': { en: 'Page unavailable, please try again in a moment.', ar: 'الصفحة غير متاحة، يرجى المحاولة بعد قليل.' },
  'Page indisponible, vérifiez votre connexion.': { en: 'Page unavailable, check your connection.', ar: 'الصفحة غير متاحة، تحقق من اتصالك بالإنترنت.' },
  'Lien invalide': { en: 'Invalid link', ar: 'رابط غير صالح' },
  'Chargement': { en: 'Loading', ar: 'جارٍ التحميل' },
  'Avis indisponible': { en: 'Review unavailable', ar: 'التقييم غير متاح' },
  'Merci pour votre avis': { en: 'Thank you for your review', ar: 'شكرًا على تقييمك' },
  'Votre avis a bien été envoyé à {0}. Il sera publié après vérification.': {
    en: 'Your review has been sent to {0}. It will be published once checked.',
    ar: 'تم إرسال تقييمك إلى {0} بنجاح. سيُنشر بعد التحقق منه.',
  },
  'Merci': { en: 'Thank you', ar: 'شكرًا' },
  'Vous avez déjà donné votre avis sur les produits de cette commande.': {
    en: 'You have already reviewed the products of this order.',
    ar: 'لقد قيّمت منتجات هذا الطلب من قبل.',
  },
  'Indiquez votre prénom.': { en: 'Enter your first name.', ar: 'أدخل اسمك الأول.' },
  'Choisissez au moins un produit.': { en: 'Choose at least one product.', ar: 'اختر منتجًا واحدًا على الأقل.' },
  'Choisissez une note pour « {0} ».': { en: 'Choose a rating for “{0}”.', ar: 'اختر تقييمًا لـ«{0}».' },
  'Votre avis ne doit pas contenir de lien ni de numéro de téléphone.': {
    en: 'Your review must not contain a link or a phone number.',
    ar: 'يجب ألا يحتوي تقييمك على رابط أو رقم هاتف.',
  },
  'Envoi impossible, réessayez.': { en: 'Could not send, please try again.', ar: 'تعذّر الإرسال، يرجى المحاولة مرة أخرى.' },
  'Envoi impossible, vérifiez votre connexion.': { en: 'Could not send, check your connection.', ar: 'تعذّر الإرسال، تحقق من اتصالك بالإنترنت.' },
  'Votre avis sur votre commande': { en: 'Review your order', ar: 'رأيك في طلبك' },
  '{0} vous remercie. Votre avis aide les autres clients à choisir.': {
    en: '{0} thanks you. Your review helps other customers choose.',
    ar: '{0} يشكرك. رأيك يساعد العملاء الآخرين على الاختيار.',
  },
  'Votre avis (facultatif)': { en: 'Your review (optional)', ar: 'رأيك (اختياري)' },
  'Qualité, taille, livraison…': { en: 'Quality, size, delivery…', ar: 'الجودة، المقاس، التوصيل…' },
  'Prénom affiché': { en: 'Display name', ar: 'الاسم المعروض' },
  'Ville (facultatif)': { en: 'City (optional)', ar: 'المدينة (اختياري)' },
  'Seuls ce prénom et cette ville seront visibles, jamais votre numéro.': {
    en: 'Only this first name and city will be visible, never your number.',
    ar: 'سيظهر هذا الاسم وهذه المدينة فقط، ولن يظهر رقمك أبدًا.',
  },
  'Envoyer mon avis': { en: 'Send my review', ar: 'إرسال تقييمي' },
  'Note': { en: 'Rating', ar: 'التقييم' },
  'Choisissez une photo (JPG, PNG, WebP ou HEIC).': { en: 'Choose a photo (JPG, PNG, WebP or HEIC).', ar: 'اختر صورة (JPG أو PNG أو WebP أو HEIC).' },
  'Photo non envoyée, réessayez.': { en: 'Photo not sent, please try again.', ar: 'لم تُرسَل الصورة، يرجى المحاولة مرة أخرى.' },
  'Photos (facultatif, {0} au maximum)': { en: 'Photos (optional, {0} maximum)', ar: 'الصور (اختياري، {0} كحد أقصى)' },
  'Retirer la photo': { en: 'Remove the photo', ar: 'إزالة الصورة' },
  'Ajouter': { en: 'Add', ar: 'إضافة' },
  'Voir la boutique': { en: 'Visit the store', ar: 'زيارة المتجر' },
  'Votre commande n’est pas encore en route. Vous pourrez donner votre avis dès qu’elle sera en livraison.': {
    en: 'Your order is not on its way yet. You can leave a review as soon as it is out for delivery.',
    ar: 'طلبك لم يُشحن بعد. يمكنك تقديم رأيك فور خروجه للتوصيل.',
  },
  'Cette commande n’a pas été livrée : il n’est pas possible de laisser un avis.': {
    en: 'This order was not delivered: it is not possible to leave a review.',
    ar: 'لم يتم توصيل هذا الطلب: لا يمكن تقديم تقييم.',
  },
  'Ce lien a expiré : les avis sont acceptés pendant 60 jours après la commande.': {
    en: 'This link has expired: reviews are accepted for 60 days after the order.',
    ar: 'انتهت صلاحية هذا الرابط: تُقبل التقييمات خلال 60 يومًا بعد الطلب.',
  },
  'Indiquez votre prénom': { en: 'Enter your first name', ar: 'أدخل اسمك الأول' },
  'Le nom ne doit pas contenir de lien ni de numéro': { en: 'The name must not contain a link or a number', ar: 'يجب ألا يحتوي الاسم على رابط أو رقم' },
  'Ville invalide': { en: 'Invalid city', ar: 'مدينة غير صالحة' },
  'Choisissez au moins un produit': { en: 'Choose at least one product', ar: 'اختر منتجًا واحدًا على الأقل' },
  'Trop de produits': { en: 'Too many products', ar: 'عدد كبير جدًا من المنتجات' },
  'Ce produit ne fait pas partie de votre commande': { en: 'This product is not part of your order', ar: 'هذا المنتج ليس ضمن طلبك' },
  'Un seul avis par produit': { en: 'Only one review per product', ar: 'تقييم واحد فقط لكل منتج' },
  'Vous avez déjà donné votre avis sur ce produit': { en: 'You have already reviewed this product', ar: 'لقد قيّمت هذا المنتج من قبل' },
  'Choisissez une note de 1 à 5 étoiles': { en: 'Choose a rating from 1 to 5 stars', ar: 'اختر تقييمًا من 1 إلى 5 نجوم' },
  'Votre avis ne doit pas contenir de lien ni de numéro de téléphone': {
    en: 'Your review must not contain a link or a phone number',
    ar: 'يجب ألا يحتوي تقييمك على رابط أو رقم هاتف',
  },
  'Photos invalides': { en: 'Invalid photos', ar: 'صور غير صالحة' },
  '{0} photos au maximum': { en: '{0} photos maximum', ar: '{0} صور كحد أقصى' },
  'Photo invalide': { en: 'Invalid photo', ar: 'صورة غير صالحة' },
  'Service photo indisponible': { en: 'Photo service unavailable', ar: 'خدمة الصور غير متاحة' },
  'Photo vide': { en: 'Empty photo', ar: 'الصورة فارغة' },
  'Photo trop lourde (8 Mo maximum)': { en: 'Photo too large (8 MB maximum)', ar: 'حجم الصورة كبير جدًا (8 ميغابايت كحد أقصى)' },
  'Format accepté : JPG, PNG, WebP ou HEIC': { en: 'Accepted formats: JPG, PNG, WebP or HEIC', ar: 'الصيغ المقبولة: JPG أو PNG أو WebP أو HEIC' },
  'Format HEIC non pris en charge : choisissez une photo JPG': { en: 'HEIC format not supported: choose a JPG photo', ar: 'صيغة HEIC غير مدعومة: اختر صورة JPG' },
  'Photo illisible, essayez une autre photo': { en: 'Unreadable photo, try another one', ar: 'تعذّرت قراءة الصورة، جرّب صورة أخرى' },
  'Photo trop lourde, essayez une autre photo': { en: 'Photo too large, try another one', ar: 'حجم الصورة كبير جدًا، جرّب صورة أخرى' },
  'Trop de photos envoyées, réessayez plus tard': { en: 'Too many photos sent, please try again later', ar: 'تم إرسال عدد كبير من الصور، يرجى المحاولة لاحقًا' },
  'Aucune photo': { en: 'No photo', ar: 'لا توجد صورة' },
  'Trop d’envois, réessayez plus tard': { en: 'Too many submissions, please try again later', ar: 'محاولات إرسال كثيرة، يرجى المحاولة لاحقًا' },

  // Home page, catalogue, filters
  'Le produit de cette page arrive bientôt.': { en: 'The product on this page is coming soon.', ar: 'منتج هذه الصفحة سيتوفر قريبًا.' },
  'Nos produits': { en: 'Our products', ar: 'منتجاتنا' },
  'Rechercher un produit': { en: 'Search for a product', ar: 'ابحث عن منتج' },
  'Effacer la recherche': { en: 'Clear search', ar: 'مسح البحث' },
  'Tout': { en: 'All', ar: 'الكل' },
  // Home banners (HeroSlider, lib/store-banners.ts).
  'Bannières': { en: 'Banners', ar: 'اللافتات' },
  'Bannière précédente': { en: 'Previous banner', ar: 'اللافتة السابقة' },
  'Bannière suivante': { en: 'Next banner', ar: 'اللافتة التالية' },
  'Bannière {0} sur {1}': { en: 'Banner {0} of {1}', ar: 'اللافتة {0} من {1}' },
  'Voir': { en: 'View', ar: 'عرض' },
  'Découvrir': { en: 'Discover', ar: 'اكتشف' },
  // « Commander » scene (OrderCelebration).
  'Commande envoyée !': { en: 'Order sent!', ar: 'تم إرسال طلبك!' },
  'Un instant…': { en: 'One moment…', ar: 'لحظة من فضلك…' },
  // Menu of categories (StoreNav, lib/store-nav.ts).
  'Menu': { en: 'Menu', ar: 'القائمة' },
  'Tous les produits': { en: 'All products', ar: 'جميع المنتجات' },
  'Tout voir': { en: 'See all', ar: 'عرض الكل' },
  'Tout {0}': { en: 'All {0}', ar: 'كل {0}' },
  'Filtres': { en: 'Filters', ar: 'التصفية' },
  'Filtres ({0})': { en: 'Filters ({0})', ar: 'التصفية ({0})' },
  'Prix maximum : {0}': { en: 'Maximum price: {0}', ar: 'السعر الأقصى: {0}' },
  'Taille / pointure': { en: 'Size', ar: 'المقاس' },
  'Couleur': { en: 'Colour', ar: 'اللون' },
  'Homme / femme': { en: 'Men / women', ar: 'رجال / نساء' },
  'Famille olfactive': { en: 'Fragrance family', ar: 'العائلة العطرية' },
  'Marque': { en: 'Brand', ar: 'العلامة التجارية' },
  'Marque::véhicule': { en: 'Make', ar: 'الماركة' },
  'Modèle': { en: 'Model', ar: 'الطراز' },
  'Année': { en: 'Year', ar: 'السنة' },
  'Effacer les filtres': { en: 'Clear filters', ar: 'مسح عوامل التصفية' },
  'Les produits arrivent bientôt.': { en: 'Products are coming soon.', ar: 'المنتجات ستتوفر قريبًا.' },
  'Aucun produit ne correspond à « {0} ».': { en: 'No product matches “{0}”.', ar: 'لا يوجد منتج يطابق «{0}».' },
  'Aucun produit ne correspond à ces filtres.': { en: 'No product matches these filters.', ar: 'لا يوجد منتج يطابق عوامل التصفية هذه.' },
  'Trouvez la pièce de votre voiture': { en: 'Find the right part for your car', ar: 'اعثر على قطعة سيارتك' },
  'Voir les pièces compatibles': { en: 'See compatible parts', ar: 'عرض القطع المتوافقة' },

  // Thank-you page
  'Commande reçue, merci !': { en: 'Order received, thank you!', ar: 'تم استلام طلبك، شكرًا!' },
  'Merci !': { en: 'Thank you!', ar: 'شكرًا!' },
  'Nous vous écrivons sur WhatsApp pour confirmer votre commande.': {
    en: 'We will message you on WhatsApp to confirm your order.',
    ar: 'سنراسلك على واتساب لتأكيد طلبك.',
  },
  'Si vous venez de commander, nous vous écrivons sur WhatsApp pour confirmer votre commande.': {
    en: 'If you have just ordered, we will message you on WhatsApp to confirm your order.',
    ar: 'إذا كنت قد طلبت للتو، فسنراسلك على واتساب لتأكيد طلبك.',
  },
  'Quantité : {0}': { en: 'Quantity: {0}', ar: 'الكمية: {0}' },
  'Livraison ({0})': { en: 'Delivery ({0})', ar: 'التوصيل ({0})' },
  'Total à payer à la livraison': { en: 'Total to pay on delivery', ar: 'المبلغ الإجمالي المستحق عند الاستلام' },
  'Retour à la boutique': { en: 'Back to the store', ar: 'العودة إلى المتجر' },
}

/**
 * Words that depend on a count. Keyed by the French plural text; forms chosen with Intl.PluralRules (Arabic has
 * one / two / few (3-10) / many (11-99) / other). `other` carries the same placeholders in every language.
 */
export interface PluralForms { zero?: string; one?: string; two?: string; few?: string; many?: string; other: string }
export const STORE_PLURALS: Record<string, { fr: PluralForms; en: PluralForms; ar: PluralForms }> = {
  '{0} avis': {
    fr: { one: '{0} avis', other: '{0} avis' },
    en: { one: '{0} review', other: '{0} reviews' },
    ar: { one: 'تقييم واحد', two: 'تقييمان', few: '{0} تقييمات', many: '{0} تقييمًا', other: '{0} تقييم' },
  },
  'Ce pack contient {0} articles': {
    fr: { one: 'Ce pack contient {0} article', other: 'Ce pack contient {0} articles' },
    en: { one: 'This bundle has {0} item', other: 'This bundle has {0} items' },
    ar: { one: 'تحتوي هذه الباقة على منتج واحد', two: 'تحتوي هذه الباقة على منتجين', few: 'تحتوي هذه الباقة على {0} منتجات', many: 'تحتوي هذه الباقة على {0} منتجًا', other: 'تحتوي هذه الباقة على {0} منتج' },
  },
  'Pack · {0} articles': {
    fr: { one: 'Pack · {0} article', other: 'Pack · {0} articles' },
    en: { one: 'Bundle · {0} item', other: 'Bundle · {0} items' },
    ar: { one: 'باقة · منتج واحد', two: 'باقة · منتجان', few: 'باقة · {0} منتجات', many: 'باقة · {0} منتجًا', other: 'باقة · {0} منتج' },
  },
  '{0} produits': {
    fr: { one: '{0} produit', other: '{0} produits' },
    en: { one: '{0} product', other: '{0} products' },
    ar: { one: 'منتج واحد', two: 'منتجان', few: '{0} منتجات', many: '{0} منتجًا', other: '{0} منتج' },
  },
  '{0} pièces': {
    fr: { one: '{0} pièce', other: '{0} pièces' },
    en: { one: '{0} piece', other: '{0} pieces' },
    ar: { one: 'قطعة واحدة', two: 'قطعتان', few: '{0} قطع', many: '{0} قطعة', other: '{0} قطعة' },
  },
  'Ajoutez encore {0} produits pour la livraison gratuite': {
    fr: { one: 'Ajoutez encore {0} produit pour la livraison gratuite', other: 'Ajoutez encore {0} produits pour la livraison gratuite' },
    en: { one: 'Add {0} more item for free delivery', other: 'Add {0} more items for free delivery' },
    ar: {
      one: 'أضف منتجًا واحدًا آخر للحصول على توصيل مجاني', two: 'أضف منتجين آخرين للحصول على توصيل مجاني',
      few: 'أضف {0} منتجات أخرى للحصول على توصيل مجاني', many: 'أضف {0} منتجًا آخر للحصول على توصيل مجاني',
      other: 'أضف {0} منتج آخر للحصول على توصيل مجاني',
    },
  },
  '{0} couleurs : {1}': {
    fr: { one: '{0} couleur : {1}', other: '{0} couleurs : {1}' },
    en: { one: '{0} colour: {1}', other: '{0} colours: {1}' },
    ar: { one: 'لون واحد: {1}', two: 'لونان: {1}', few: '{0} ألوان: {1}', many: '{0} لونًا: {1}', other: '{0} لون: {1}' },
  },
  /** Days left on a countdown, before hh:mm:ss. */
  '{0} j': {
    fr: { one: '{0} j', other: '{0} j' },
    en: { one: '{0} d', other: '{0} d' },
    ar: { one: 'يوم واحد', two: 'يومان', few: '{0} أيام', many: '{0} يومًا', other: '{0} يوم' },
  },
}

// ─── Lookup ──────────────────────────────────────────────────────────────────

/** "{0} et {1}" + ['a', 'b'] → "a et b". A missing value leaves the placeholder empty. */
export function fill(text: string, vars?: ReadonlyArray<string | number>): string {
  if (!vars?.length) return text
  return text.replace(/\{(\d+)\}/g, (_, i: string) => String(vars[Number(i)] ?? ''))
}

/** The UI text `fr` in the buyer's language (French when the dictionary has no entry). */
export function st(lang: StoreLang, fr: string, vars?: ReadonlyArray<string | number>): string {
  const hit = lang === 'fr' ? null : STORE_DICT[fr]?.[lang]
  return fill(hit || frText(fr), vars)
}
/** The French text of a key (without its « ::context »). */
export const frText = (key: string) => {
  const at = key.indexOf('::')
  return at < 0 ? key : key.slice(0, at)
}

const PLURAL_LOCALE: Record<StoreLang, string> = { fr: 'fr', en: 'en', ar: 'ar' }
const pluralCategory = (lang: StoreLang, n: number): keyof PluralForms => {
  try { return new Intl.PluralRules(PLURAL_LOCALE[lang]).select(n) as keyof PluralForms } catch { return n === 1 ? 'one' : 'other' }
}

/** A text that depends on `n` (STORE_PLURALS); {0} is n unless `vars` says otherwise. Unknown key → st(). */
export function stn(lang: StoreLang, fr: string, n: number, vars?: ReadonlyArray<string | number>): string {
  const entry = STORE_PLURALS[fr]
  const v = vars ?? [n]
  if (!entry) return st(lang, fr, v)
  const forms = entry[lang]
  return fill(forms[pluralCategory(lang, n)] ?? forms.other, v)
}

/** A sentence with nodes in it ("Plus que {0} pour…"): its pieces in order, numbers standing for the placeholders. */
export function stParts(lang: StoreLang, fr: string): Array<string | number> {
  return st(lang, fr).split(/\{(\d+)\}/).map((x, i) => (i % 2 ? Number(x) : x)).filter((x) => x !== '')
}

/**
 * A message the Sellio API (or the page's own checks, same wording) sends in French: known ones in the buyer's
 * language, including those with a product name or a number in them; anything else as received.
 */
export function stApi(lang: StoreLang, msg: string | null | undefined): string {
  const m = String(msg ?? '')
  if (lang === 'fr' || !m) return m
  if (STORE_DICT[m]) return st(lang, m)
  const patterns: Array<[RegExp, string]> = [
    [/^([^]+) : il en reste (\d+)$/, '{0} : il en reste {1}'],
    [/^([^]+) : en rupture de stock$/, '{0} : en rupture de stock'],
    [/^(\d+) articles au maximum par commande$/, '{0} articles au maximum par commande'],
    [/^(\d+) produits au maximum$/, '{0} produits au maximum'],
    [/^Quantité entre 1 et (\d+)$/, 'Quantité entre 1 et {0}'],
    [/^(\d+) photos au maximum$/, '{0} photos au maximum'],
    [/^Choisissez une note pour « ([^]+) »\.$/, 'Choisissez une note pour « {0} ».'],
  ]
  for (const [re, key] of patterns) {
    const hit = re.exec(m)
    if (hit) return st(lang, key, hit.slice(1))
  }
  return m
}

// ─── Numbers, money, dates ──────────────────────────────────────────────────

/** Intl locale per store language. Arabic keeps Western digits (0-9), as Moroccan shops write prices. */
export const STORE_LOCALE: Record<StoreLang, string> = { fr: 'fr-MA', en: 'en-GB', ar: 'ar-MA-u-nu-latn' }
/** Open Graph locale of the store pages. */
export const OG_LOCALE: Record<StoreLang, string> = { fr: 'fr_MA', en: 'en_GB', ar: 'ar_MA' }

/** "1 234,5 DH" / "1,234.5 DH" / "1.234,5 درهم" (rounded to the centime like the API). */
export function fmtMoney(lang: StoreLang, n: number): string {
  const v = Math.round((Number(n) || 0) * 100) / 100
  const num = new Intl.NumberFormat(STORE_LOCALE[lang], { maximumFractionDigits: 2 }).format(v)
  return lang === 'ar' ? `${num} درهم` : `${num} DH`
}

/** A rating: "4,5" (fr, ar) / "4.5" (en). */
export const fmtRatingIn = (lang: StoreLang, n: number) => {
  const r = Math.round(n * 10) / 10
  return r.toLocaleString(STORE_LOCALE[lang], { minimumFractionDigits: r % 1 ? 1 : 0, maximumFractionDigits: 1 })
}

/** A review's day ("2026-12-10") in the buyer's language: "10 décembre 2026" / "10 December 2026" / "10 دجنبر 2026". */
export function fmtDayIn(lang: StoreLang, d: string): string {
  const t = Date.parse(`${d}T12:00:00Z`)
  return Number.isNaN(t) ? '' : new Intl.DateTimeFormat(STORE_LOCALE[lang], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(t)
}

// ─── Font ────────────────────────────────────────────────────────────────────

/**
 * The store's font stack with an Arabic-capable fallback right after the store's own font: Latin letters keep the
 * merchant's font, Arabic letters use Cairo (already loaded with the store fonts) or the system's Arabic font.
 */
export function arabicFontStack(css: string): string {
  const parts = css.split(',').map((x) => x.trim()).filter(Boolean)
  const extra = ["'Cairo'", "'Noto Sans Arabic'", "'Segoe UI'", 'Tahoma'].filter((f) => !parts.some((p) => p.replace(/['"]/g, '') === f.replace(/['"]/g, '')))
  return [parts[0] ?? 'system-ui', ...extra, ...parts.slice(1)].join(', ')
}
