// The public store in French, English and Arabic (src/lib/store-i18n.ts): dictionary complete and consistent, every
// UI text of the store pages goes through it, the frame follows the buyer's language. Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import {
  STORE_DICT, STORE_PLURALS, STORE_LANGS, STORE_LANG_COOKIE, arabicFontStack, dirOf, fill, fmtDayIn, fmtMoney, fmtRatingIn,
  frText, isStoreLang, st, stApi, stn, stParts, storeLangCookie, storeLangFromCookieHeader, storeLangOf,
} from '../src/lib/store-i18n.ts'
import { BLOCK_TITLES, benefitItems, howToUseTips, sizeGuideHelp, sizeGuideIntro } from '../src/lib/store-blocks.ts'
import { buyBoxLines } from '../src/lib/store-buybox.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const placeholders = (s) => [...s.matchAll(/\{(\d+)\}/g)].map((m) => m[1]).sort().join(',')

function filesUnder(dir) {
  const root = new URL(dir, import.meta.url)
  const out = []
  for (const name of readdirSync(root)) {
    const url = new URL(`${dir}/${name}`, import.meta.url)
    if (statSync(url).isDirectory()) out.push(...filesUnder(`${dir}/${name}`))
    else if (/\.tsx?$/.test(name)) out.push(`${dir}/${name}`)
  }
  return out
}
const STORE_FILES = [...filesUnder('../src/components/storefront'), ...filesUnder('../src/app/storefront')]
const LIBS = ['../src/lib/storefront.ts', '../src/lib/store-buybox.ts', '../src/lib/store-blocks.ts', '../src/lib/store-reviews.ts', '../src/lib/store-visits.ts']

test('languages, cookie and direction', () => {
  assert.deepEqual([...STORE_LANGS], ['fr', 'en', 'ar'])
  assert.equal(STORE_LANG_COOKIE, 'sf_lang')
  for (const l of ['fr', 'en', 'ar']) assert.ok(isStoreLang(l))
  for (const x of ['es', 'FR', '', null, undefined, 3]) { assert.equal(isStoreLang(x), false); assert.equal(storeLangOf(x), 'fr') }
  assert.equal(dirOf('ar'), 'rtl')
  assert.equal(dirOf('fr'), 'ltr')
  assert.equal(dirOf('en'), 'ltr')
  assert.equal(storeLangCookie('ar'), 'sf_lang=ar; path=/; max-age=31536000; SameSite=Lax')
  assert.equal(storeLangFromCookieHeader('a=1; sf_lang=en; b=2'), 'en')
  assert.equal(storeLangFromCookieHeader('sf_lang=ar'), 'ar')
  assert.equal(storeLangFromCookieHeader('xsf_lang=ar'), 'fr')
  assert.equal(storeLangFromCookieHeader('sf_lang=de'), 'fr')
  assert.equal(storeLangFromCookieHeader(''), 'fr')
})

test('every dictionary entry has English and Arabic, with the same placeholders as the French key', () => {
  const keys = Object.keys(STORE_DICT)
  assert.ok(keys.length > 250, String(keys.length))
  for (const [fr, v] of Object.entries(STORE_DICT)) {
    assert.ok(typeof v.en === 'string' && v.en.trim().length > 0, `en: ${fr}`)
    assert.ok(typeof v.ar === 'string' && v.ar.trim().length > 0, `ar: ${fr}`)
    assert.equal(placeholders(v.en), placeholders(frText(fr)), `en placeholders: ${fr}`)
    assert.equal(placeholders(v.ar), placeholders(frText(fr)), `ar placeholders: ${fr}`)
  }
})

test('Arabic is Arabic: no French left in it, Western digits only', () => {
  // Latin words allowed in Arabic text: photo formats and the like.
  const allowed = new Set(['JPG', 'PNG', 'WebP', 'HEIC'])
  for (const [fr, v] of Object.entries(STORE_DICT)) {
    for (const w of v.ar.match(/[A-Za-zÀ-ÿ]{2,}/g) ?? []) assert.ok(allowed.has(w), `ar of « ${fr} » contains « ${w} »`)
    assert.doesNotMatch(v.ar, /[٠-٩۰-۹]/, `ar digits: ${fr}`)
    if (fr.replace(/\{\d+\}|[\s:]/g, '')) assert.match(v.ar, /[\u0600-\u06FF]/, `ar has Arabic letters: ${fr}`)
  }
})

test('plurals: every form filled, `other` with the key\'s placeholders, French `other` is the key', () => {
  for (const [key, langs] of Object.entries(STORE_PLURALS)) {
    assert.equal(langs.fr.other, key, key)
    for (const l of ['fr', 'en', 'ar']) {
      for (const [form, text] of Object.entries(langs[l])) assert.ok(text.trim().length > 0, `${l}.${form}: ${key}`)
      assert.equal(placeholders(langs[l].other), placeholders(key), `${l}.other placeholders: ${key}`)
    }
  }
  assert.equal(stn('fr', '{0} avis', 1), '1 avis')
  assert.equal(stn('fr', '{0} avis', 12), '12 avis')
  assert.equal(stn('en', '{0} avis', 1), '1 review')
  assert.equal(stn('en', '{0} avis', 12), '12 reviews')
  assert.equal(stn('ar', '{0} avis', 1), 'تقييم واحد')
  assert.equal(stn('ar', '{0} avis', 2), 'تقييمان')
  assert.equal(stn('ar', '{0} avis', 5), '5 تقييمات')
  assert.equal(stn('ar', '{0} avis', 12), '12 تقييمًا')
  assert.equal(stn('ar', '{0} avis', 100), '100 تقييم')
  assert.equal(stn('fr', '{0} pièces', 1), '1 pièce')
  assert.equal(stn('fr', 'Ajoutez encore {0} produits pour la livraison gratuite', 1), 'Ajoutez encore 1 produit pour la livraison gratuite')
  assert.equal(stn('en', '{0} couleurs : {1}', 3, [3, 'Noir, Blanc, Rouge']), '3 colours: Noir, Blanc, Rouge')
})

test('st: French is the key, a missing entry falls back to French, placeholders filled', () => {
  assert.equal(st('fr', 'Ajouter au panier'), 'Ajouter au panier')
  assert.equal(st('en', 'Ajouter au panier'), 'Add to cart')
  assert.equal(st('ar', 'Ajouter au panier'), 'أضف إلى السلة')
  assert.equal(st('en', 'Texte inconnu {0}', ['x']), 'Texte inconnu x')
  assert.equal(st('en', 'Commander — {0} à la livraison', ['199 DH']), 'Order now — pay 199 DH on delivery')
  assert.equal(st('fr', 'Commander — {0} à la livraison', ['199 DH']), 'Commander — 199 DH à la livraison')
  assert.equal(fill('{1} {0} {2}', ['a', 'b']), 'b a ')
  // A context key: French shows the word itself, the other languages their own word for that meaning.
  assert.equal(st('fr', 'Marque::véhicule'), 'Marque')
  assert.equal(st('en', 'Marque::véhicule'), 'Make')
  assert.equal(st('en', 'Marque'), 'Brand')
  assert.equal(st('fr', 'Inconnu::x'), 'Inconnu')
  assert.deepEqual(stParts('fr', 'Plus que {0} pour la livraison gratuite'), ['Plus que ', 0, ' pour la livraison gratuite'])
  assert.deepEqual(stParts('en', 'Plus que {0} pour la livraison gratuite'), ['Only ', 0, ' away from free delivery'])
})

test('key wording of the store exists in every language (natural Arabic for cash on delivery)', () => {
  const must = [
    'Commander', 'Commander maintenant', 'Ajouter au panier', 'Paiement à la livraison', 'Commander — paiement à la livraison',
    'Commander — {0} à la livraison', 'Nom complet', 'Votre nom', 'Téléphone', 'Ville', 'Votre ville', 'Adresse', 'Quartier, rue, numéro',
    'Indiquez votre nom', 'Numéro de téléphone invalide (ex : 06 12 34 56 78)', 'Indiquez votre ville', 'Indiquez votre adresse',
    'Choisissez votre ville dans la liste', 'Ma ville n’est pas listée', 'Code promo', 'Appliquer', 'Votre panier', 'Votre panier est vide.',
    'Sous-total', 'Total', 'Livraison', 'Livraison gratuite', 'Commande reçue, merci !', 'Avis clients', 'Guide des tailles',
    'Questions fréquentes', 'Comment ça marche', 'Nos produits', 'Rechercher un produit', 'Filtres', 'Page introuvable',
    'Boutique momentanément indisponible', 'Langue', 'Fermer', 'Photo précédente', 'Photo suivante', 'Zoomer', 'Dézoomer', 'Photo {0} sur {1}',
  ]
  for (const k of must) assert.ok(STORE_DICT[k], k)
  assert.equal(st('ar', 'Paiement à la livraison'), 'الدفع عند الاستلام')
  assert.equal(st('ar', 'Commander'), 'اطلب الآن')
  assert.equal(st('en', 'Paiement à la livraison'), 'Cash on delivery')
})

test('every literal text the store pages translate exists in the dictionary', () => {
  const calls = [
    /\b(?:l\.tr|tr|t)\(\s*(['"])((?:(?!\1)[^\\]|\\.)*)\1/g,                       // l.tr('…'), t('…')
    /\bst\(\s*[\w.]+\s*,\s*(['"])((?:(?!\1)[^\\]|\\.)*)\1/g,                       // st(lang, '…')
    /\brich\(\s*[\w.]+\s*,\s*(['"])((?:(?!\1)[^\\]|\\.)*)\1/g,                     // rich(lang, '…')
  ]
  const plural = [/\b(?:l\.tn|tn)\(\s*(['"])((?:(?!\1)[^\\]|\\.)*)\1/g, /\bstn\(\s*[\w.]+\s*,\s*(['"])((?:(?!\1)[^\\]|\\.)*)\1/g]
  let n = 0
  for (const f of [...STORE_FILES, ...LIBS]) {
    const src = read(f)
    for (const re of calls) for (const m of src.matchAll(re)) { n++; assert.ok(STORE_DICT[m[2]], `${f}: « ${m[2]} » is not in STORE_DICT`) }
    for (const re of plural) for (const m of src.matchAll(re)) { n++; assert.ok(STORE_PLURALS[m[2]], `${f}: « ${m[2]} » is not in STORE_PLURALS`) }
  }
  assert.ok(n > 200, String(n))
})

test('French texts kept as data in the store components (labels, errors, viewer labels) are in the dictionary', () => {
  const src = (f) => read(`../src/components/storefront/${f}`)
  // Field labels / placeholders, review rating words, French error messages shown through l.api().
  const cart = src('cart.tsx')
  for (const m of cart.matchAll(/(?:label|placeholder): '([^']+)'/g)) if (m[1] !== '06 12 34 56 78') assert.ok(STORE_DICT[m[1]], m[1])
  for (const m of cart.matchAll(/setErrors\(\{ \w+: '([^']+)' \}\)|'(Code promo invalide|Trop de commandes[^']*|Commande non enregistrée[^']*|Choisissez votre ville dans la liste)'/g))
    assert.ok(STORE_DICT[m[1] ?? m[2]], m[1] ?? m[2])
  const review = src('ReviewForm.tsx')
  for (const m of review.matchAll(/(?:setLoadError|setError|new Error|onError)\([^'"]*'([^']+)'/g)) assert.ok(STORE_DICT[m[1]], m[1])
  for (const m of review.matchAll(/\|\| '([^']+)'/g)) assert.ok(STORE_DICT[m[1]], m[1])
  for (const w of ['Décevant', 'Moyen', 'Bien', 'Très bien', 'Excellent']) assert.ok(STORE_DICT[w], w)
  const lb = src('Lightbox.tsx')
  const fr = /LIGHTBOX_FR: LightboxLabels = \{([^}]+)\}/.exec(lb)
  assert.ok(fr)
  for (const m of fr[1].matchAll(/\w+: '([^']+)'/g)) assert.ok(STORE_DICT[m[1]], m[1])
  const city = src('CityField.tsx')
  for (const m of city.matchAll(/'((?:Choisissez|Tapez|Chargement)[^']*)'/g)) assert.ok(STORE_DICT[m[1]], m[1])
  assert.ok(STORE_DICT['La livraison n’est pas disponible dans votre ville.'])
  // The coupon box's sentences picked by a condition.
  for (const k of ['Code appliqué : -{0} et livraison offerte', 'Code appliqué : -{0}', 'Code appliqué : livraison offerte', 'Code appliqué']) assert.ok(STORE_DICT[k], k)
})

test('the generic blocks, the buy box and the order checks of the libs are all translated', () => {
  for (const v of Object.values(BLOCK_TITLES)) assert.ok(STORE_DICT[v], v)
  for (const b of benefitItems(null)) { assert.ok(STORE_DICT[b.title], b.title); assert.ok(STORE_DICT[b.text], b.text) }
  for (const niche of ['enfants', 'modeste', 'streetwear', 'mode', 'beaute', 'beldi', 'parfums', 'auto', 'autre']) {
    assert.ok(STORE_DICT[sizeGuideIntro(niche)], `intro ${niche}`)
    for (const wa of [true, false]) for (const tip of howToUseTips(niche, wa)) assert.ok(STORE_DICT[tip], tip)
  }
  for (const wa of [true, false]) assert.ok(STORE_DICT[sizeGuideHelp(wa)])
  const lines = buyBoxLines({ delivery_text: 'x', return_text: 'y' }, { delivery: true, faq: true })
  for (const x of lines.filter((y) => y.kind !== 'delivery')) assert.ok(STORE_DICT[x.text], x.text)
  const lib = read('../src/lib/storefront.ts')
  for (const m of lib.matchAll(/message: '([^']+)'/g)) assert.ok(STORE_DICT[m[1]], m[1])
  for (const m of lib.matchAll(/(?:label|value): '([^']+)'/g)) assert.ok(STORE_DICT[m[1]], m[1])
  for (const k of ['Livraison gratuite', 'Livraison incluse']) assert.ok(lib.includes(`'${k}'`) && STORE_DICT[k], k)
  assert.equal(stApi('en', '20 produits au maximum'), '20 products maximum')
  assert.equal(stApi('ar', 'Quantité entre 1 et 10'), 'الكمية بين 1 و10')
})

test('the Sellio API\'s French answers shown to buyers are translated (stApi), names and numbers kept', () => {
  const api = [
    // store-builder/storefront.ts, routes/storefront.routes.ts
    'Choisissez un produit', 'Produit introuvable', 'Ville inconnue', 'Commande refusée', 'Indiquez votre nom', 'Numéro de téléphone invalide (ex : 06 12 34 56 78)',
    'Indiquez votre ville', 'Indiquez votre adresse', 'Produit introuvable ou plus en vente', 'Cette boutique n’est pas encore en ligne', 'Boutique introuvable',
    'Trop de demandes, réessayez dans une minute', 'Trop de commandes en ce moment, réessayez dans une minute', 'Commande non enregistrée, réessayez',
    'Vous avez déjà commandé plusieurs fois. Nous vous contactons sur WhatsApp.',
    // shipping-fees/shipping-fee.ts CITY_NOT_DELIVERED (no period) and the page's own (with one)
    'La livraison n’est pas disponible dans votre ville', 'La livraison n’est pas disponible dans votre ville.',
    // coupons/coupons.ts COUPON_MESSAGES
    'Code promo invalide', 'Ce code promo n’est plus actif', 'Ce code promo n’est pas encore valable', 'Ce code promo a expiré',
    'Ce code promo a atteint sa limite d’utilisation', 'Vous avez déjà utilisé ce code promo', 'Montant minimum non atteint pour ce code promo',
    'Ce code promo ne s’applique pas aux produits de votre panier',
    // reviews (reviews.ts, review-photos.ts, reviews.routes.ts)
    'Votre commande n’est pas encore en route. Vous pourrez donner votre avis dès qu’elle sera en livraison.',
    'Cette commande n’a pas été livrée : il n’est pas possible de laisser un avis.',
    'Ce lien a expiré : les avis sont acceptés pendant 60 jours après la commande.',
    'Indiquez votre prénom', 'Le nom ne doit pas contenir de lien ni de numéro', 'Ville invalide', 'Choisissez au moins un produit', 'Trop de produits',
    'Ce produit ne fait pas partie de votre commande', 'Un seul avis par produit', 'Vous avez déjà donné votre avis sur ce produit',
    'Choisissez une note de 1 à 5 étoiles', 'Votre avis ne doit pas contenir de lien ni de numéro de téléphone', 'Photos invalides', 'Photo invalide',
    'Service photo indisponible', 'Photo vide', 'Photo trop lourde (8 Mo maximum)', 'Format accepté : JPG, PNG, WebP ou HEIC',
    'Format HEIC non pris en charge : choisissez une photo JPG', 'Photo illisible, essayez une autre photo', 'Photo trop lourde, essayez une autre photo',
    'Trop de photos envoyées, réessayez plus tard', 'Aucune photo', 'Trop d’envois, réessayez plus tard', 'Lien invalide', 'Erreur interne, réessayez',
  ]
  for (const m of api) {
    assert.ok(STORE_DICT[m], m)
    assert.equal(stApi('fr', m), m)
    assert.notEqual(stApi('en', m), m, m)
    assert.notEqual(stApi('ar', m), m, m)
  }
  assert.equal(stApi('en', 'Robe Lina — M / Noir : il en reste 2'), 'Robe Lina — M / Noir: only 2 left')
  assert.equal(stApi('ar', 'Robe Lina : en rupture de stock'), 'Robe Lina: نفد من المخزون')
  assert.equal(stApi('en', '4 photos au maximum'), '4 photos maximum')
  assert.equal(stApi('en', 'Choisissez une note pour « Robe Lina ».'), 'Choose a rating for “Robe Lina”.')
  assert.equal(stApi('en', 'Un message que personne ne connaît'), 'Un message que personne ne connaît')
  assert.equal(stApi('ar', null), '')
})

test('money, ratings and dates in the buyer\'s language (Western digits in Arabic)', () => {
  assert.match(fmtMoney('fr', 1234.5), /^1[\s\u202f\u00a0.]?234,5 DH$/)
  assert.equal(fmtMoney('en', 1234.5), '1,234.5 DH')
  assert.match(fmtMoney('ar', 199), /^199 درهم$/)
  assert.doesNotMatch(fmtMoney('ar', 1234.5), /[٠-٩]/)
  assert.equal(fmtRatingIn('fr', 4.5), '4,5')
  assert.equal(fmtRatingIn('en', 4.5), '4.5')
  assert.equal(fmtRatingIn('en', 4), '4')
  assert.equal(fmtDayIn('fr', '2026-12-10'), '10 décembre 2026')
  assert.equal(fmtDayIn('en', '2026-12-10'), '10 December 2026')
  assert.match(fmtDayIn('ar', '2026-12-10'), /^10 .+ 2026$/)
  assert.equal(fmtDayIn('ar', 'bad'), '')
})

test('Arabic font: the store font first, then Arabic-capable fallbacks', () => {
  assert.equal(arabicFontStack("'Poppins', system-ui, sans-serif"), "'Poppins', 'Cairo', 'Noto Sans Arabic', 'Segoe UI', Tahoma, system-ui, sans-serif")
  assert.equal(arabicFontStack("'Cairo', system-ui, sans-serif"), "'Cairo', 'Noto Sans Arabic', 'Segoe UI', Tahoma, system-ui, sans-serif")
})

test('StoreShell: language state, direction and lang from it (no more hard-coded French), switcher in the header', () => {
  const shell = read('../src/components/storefront/StoreShell.tsx')
  assert.doesNotMatch(shell, /dir="ltr"/)
  assert.doesNotMatch(shell, /lang="fr"/)
  // The store frame also carries the self-hosted font variables (components/storefront/fonts.ts) when the layout gives them.
  assert.match(shell, /<div className=\{fontClasses \? `sf-root \$\{fontClasses\}` : 'sf-root'\} dir=\{l\.dir\} lang=\{lang\}>/)
  assert.match(shell, /<StoreLangProvider value=\{langValue\}>/)
  assert.match(shell, /document\.cookie = storeLangCookie\(next\)/)
  assert.match(shell, /<Header l=\{l\} cart=\{cart \? <CartButton l=\{l\} \/> : undefined\} onLang=\{setLang\} nav=\{nav\} \/>/)
  const layout = read('../src/app/storefront/[slug]/layout.tsx')
  assert.match(layout, /lang=\{await storeLang\(\)\}/)
  const server = read('../src/lib/storefront-server.ts')
  assert.match(server, /\(await cookies\(\)\)\.get\(STORE_LANG_COOKIE\)/)
  const kit = read('../src/components/storefront/kit.tsx')
  assert.match(kit, /role="group" aria-label=\{l\.tr\('Langue'\)\}/)
  assert.match(kit, /aria-pressed=\{on\}/)
  assert.match(kit, /export const lookOf = \(store: PublicStore, base: string, lang: StoreLang = 'fr'\): Look =>/)
  // Every store component builds its look in the buyer's language.
  for (const f of STORE_FILES) {
    const src = read(f)
    for (const m of src.matchAll(/lookOf\(([^)]*)\)/g)) if (!f.endsWith('kit.tsx')) assert.match(m[1], /,\s*[^,]+,\s*[^,]+/, `${f}: lookOf without the language`)
  }
})

test('page metadata follows the language cookie', () => {
  for (const f of ['../src/app/storefront/[slug]/layout.tsx', '../src/app/storefront/[slug]/products/[productSlug]/page.tsx',
    '../src/app/storefront/[slug]/merci/page.tsx', '../src/app/storefront/[slug]/avis/[token]/page.tsx']) {
    const src = read(f)
    assert.match(src, /export async function generateMetadata/, f)
    assert.match(src, /await storeLang\(\)/, f)
    assert.doesNotMatch(src, /export const metadata/, f)
  }
})

test('the photo viewer gets translated labels and the direction', () => {
  const pv = read('../src/components/storefront/ProductView.tsx')
  assert.match(pv, /<Lightbox [^>]*labels=\{viewerLabels\} dir=\{l\.dir\}/)
})

test('Arabic: nothing is pushed off screen, or the buyer scrolls sideways into an empty page', () => {
  // The document is left to right around an Arabic store: 10 000 px on the inline start is 10 000 px of page on the right.
  for (const f of STORE_FILES) assert.ok(!/(?:insetInline(?:Start|End)|left|right): ?'?-\d{3,}/.test(read(f)), f)
  assert.match(read('../src/components/storefront/cart.tsx'), /name="sf_x7q"[\s\S]{0,700}clipPath: 'inset\(50%\)'/)
})
