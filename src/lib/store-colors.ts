// Colour names → swatch colours, shared by the store builder and the public store. Pure (no
// imports): also run by tests/store-colors.test.mjs. Merchants type colour values freely
// (« Gris foncé », « BEIGE FONCé », « TABA », « Bordeaux / Bleu »…); this reads FR, EN, Moroccan
// Darija (Latin) and Arabic names, « clair / foncé » modifiers and 2-3 colour values. An unknown
// name gives null: no guessing (« Grouna » stays neutral until the merchant picks its colour).
// The merchant's own colour (option_defs[].swatches, see swatchColors) always wins.

/** An option item as stored in store_products.option_defs (extras optional, see the API's withOptionExtras). */
export interface ColorOptionDef {
  name: string; values: string[]
  /** Exact colour per value chosen by the merchant ("#rrggbb"). */
  swatches?: Record<string, string>
  /** Product photos showing each value (URLs from the product's images). */
  images?: Record<string, string[]>
}

export const isColorOption = (name: string) => /^(couleurs?|coloris|colou?rs?|اللون|لون|الألوان|ألوان)$/i.test(name.trim())

/** lowercase, accents stripped, trimmed, spaces collapsed (« BEIGE FONCé » → « beige fonce »). */
export function normalizeColor(s: string): string {
  return String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u0655\u0640]/g, '') // Arabic short vowels, hamza marks (أ → ا), tatweel
    .toLowerCase().replace(/[\u2019'`.]/g, ' ').replace(/\s+/g, ' ').trim()
}

// Names are written as people type them; normalizeColor() is applied to every key below.
const NAMES: Array<[string, string[]]> = [
  // Neutrals
  ['#111111', ['noir', 'black', 'kahla', 'k7la', 'kahl', 'k7el', 'كحلة', 'أسود', 'اسود', 'سوداء', 'كحل']],
  ['#ffffff', ['blanc', 'blanche', 'white', 'bayda', 'byda', 'beyda', 'abyad', 'أبيض', 'ابيض', 'بيضاء', 'بيضا']],
  ['#9ca3af', ['gris', 'grise', 'grey', 'gray', 'rmadi', 'rmade', 'ramadi', 'رمادي', 'رمادية', 'رمادى']],
  ['#5f6368', ['anthracite', 'charcoal', 'gris anthracite', 'gris charbon']],
  ['#c0c0c0', ['argent', 'argente', 'silver', 'fddi', 'fodi', 'فضي', 'فضية']],
  ['#e8d9bd', ['beige', 'bej', 'بيج']],
  ['#f3efe0', ['ecru', 'off white', 'off-white', 'blanc casse', 'cassé', 'ivory', 'ivoire']],
  ['#fffdd0', ['creme', 'cream', 'crème']],
  ['#e3bc9a', ['nude', 'chair', 'skin']],
  ['#c8ad7f', ['sable', 'sand']],
  ['#d6c6a8', ['lin', 'linen']],
  ['#b9a996', ['taupe', 'grege', 'greige']],
  ['#a89f91', ['mastic', 'stone', 'pierre']],
  // Browns
  ['#7c4a2d', ['marron', 'brown', 'brun', 'qahwi', '9ahwi', 'kahwi', 'qahwa', 'بني', 'بنية', 'قهوي', 'قهوة']],
  ['#5c3a21', ['chocolat', 'chocolate', 'choco']],
  ['#8b5a2b', ['taba', 'tabac', 'tobacco', 'طابا']],
  ['#c19a6b', ['camel', 'chameau']],
  ['#a47148', ['bois', 'wood']],
  ['#a0522d', ['cognac', 'caramel', 'rouille', 'rust']],
  ['#c4a484', ['cafe au lait', 'latte', 'mocha', 'moka']],
  ['#d2b48c', ['tan']],
  ['#6b7041', ['kaki', 'khaki', 'kaky', 'كاكي', 'خاكي']],
  // Reds and pinks
  ['#dc2626', ['rouge', 'red', 'hamra', '7amra', 'hmar', '7mar', 'أحمر', 'احمر', 'حمراء', 'حمرا']],
  ['#7f1d1d', ['bordeaux', 'bordo', 'burgundy', 'grenat', 'lie de vin', 'wine', 'عنابي', 'خمري', 'بوردو']],
  ['#b91c1c', ['rouge brique', 'brique', 'brick', 'carmin']],
  ['#e34234', ['corail', 'coral', 'vermillon']],
  ['#f472b6', ['rose', 'pink', 'wardi', 'wardia', 'وردي', 'وردية', 'زهري']],
  ['#e8b4b8', ['rose poudre', 'vieux rose', 'powder pink', 'blush', 'rose pale']],
  ['#ff1493', ['fuchsia', 'fushia', 'rose fuchsia', 'magenta', 'fuschia']],
  ['#fa8072', ['saumon', 'salmon', 'peche', 'peach']],
  ['#c08081', ['rose ancien', 'old rose', 'mauve rose']],
  // Purples
  ['#7c3aed', ['violet', 'purple', 'mov', 'bnafsaji', 'بنفسجي', 'بنفسجية', 'موف']],
  ['#b784a7', ['mauve', 'lilas', 'lilac', 'lavande', 'lavender', 'parme']],
  ['#5b2a86', ['aubergine', 'prune', 'plum']],
  // Blues
  ['#2563eb', ['bleu', 'blue', 'zar9a', 'zarqa', 'zr9a', 'zre9', 'azra9', 'أزرق', 'ازرق', 'زرقاء', 'زرقا']],
  ['#1e3a8a', ['bleu marine', 'marine', 'navy', 'navy blue', 'bleu nuit', 'kohli', 'k7li', 'كحلي', 'كحلية']],
  ['#87ceeb', ['bleu ciel', 'ciel', 'sky blue', 'sky', 'bleu bebe', 'baby blue', 'smawi', 'سماوي', 'سماوية']],
  ['#4169e1', ['bleu roi', 'bleu royal', 'royal blue', 'bleu electrique', 'electric blue']],
  ['#5b7fa6', ['bleu jean', 'jean', 'denim', 'bleu denim', 'bleu gris']],
  ['#0f766e', ['bleu canard', 'canard', 'teal', 'petrole', 'bleu petrole']],
  ['#40e0d0', ['turquoise', 'turquoise clair', 'فيروزي', 'تركواز']],
  ['#7fffd4', ['aqua', 'aquamarine', 'menthe a l eau']],
  ['#0047ab', ['cobalt', 'bleu cobalt']],
  ['#4682b4', ['bleu acier', 'steel blue']],
  // Greens
  ['#16a34a', ['vert', 'green', 'khdra', 'khadra', 'kh9ra', 'akhdar', 'أخضر', 'اخضر', 'خضراء', 'خضرا']],
  ['#006a4e', ['vert bouteille', 'bottle green', 'vert sapin', 'vert foret', 'forest green']],
  ['#9caf88', ['vert sauge', 'sauge', 'sage', 'sage green']],
  ['#808000', ['vert olive', 'olive', 'zitoni', 'zitouni', 'زيتي', 'زيتوني']],
  ['#98ff98', ['vert menthe', 'menthe', 'mint', 'mint green', 'vert d eau']],
  ['#50c878', ['vert emeraude', 'emeraude', 'emerald']],
  ['#32cd32', ['vert pomme', 'pomme', 'lime', 'vert anis', 'anis', 'vert fluo']],
  ['#4b5320', ['vert militaire', 'militaire', 'army green']],
  ['#2e8b57', ['vert empire']],
  // Yellows and oranges
  ['#facc15', ['jaune', 'yellow', 'sfar', 'sfra', 'safra', 'asfar', 'أصفر', 'اصفر', 'صفراء', 'صفرا']],
  ['#e1ad01', ['moutarde', 'mustard', 'jaune moutarde', 'ocre', 'ochre']],
  ['#f97316', ['orange', 'limouni', 'lchini', 'برتقالي', 'برتقالية', 'ليموني']],
  ['#fffacd', ['jaune pale', 'citron', 'lemon', 'vanille', 'vanilla']],
  ['#ffbf00', ['ambre', 'amber', 'miel', 'honey']],
  ['#cc5500', ['orange brule', 'terracotta', 'terre cuite', 'brique orange']],
  // Metals
  ['#d4a017', ['dore', 'doree', 'or', 'gold', 'golden', 'dhbi', 'dahbi', 'ذهبي', 'ذهبية']],
  ['#b76e79', ['rose gold', 'or rose']],
  ['#b87333', ['cuivre', 'copper', 'bronze']],
  // Misc
  ['#e5e4e2', ['platine', 'platinum', 'perle', 'pearl']],
  ['#0d0d0d', ['noir mat', 'jet black']],
]

const DICT = new Map<string, string>()
for (const [hex, names] of NAMES) for (const n of names) DICT.set(normalizeColor(n), hex)
/** Number of names the dictionary knows (all languages). */
export const COLOR_NAME_COUNT = DICT.size

const LIGHT_WORDS = ['clair', 'claire', 'clairs', 'claires', 'light', 'pale', 'pastel', 'fat7', 'fate7', 'فاتح', 'فاتحة']
const DARK_WORDS = ['fonce', 'foncee', 'fonces', 'foncees', 'dark', 'deep', 'profond', 'ghame9', 'gham9', 'غامق', 'غامقة', 'داكن', 'داكنة']
const LIGHT = new Set(LIGHT_WORDS.map(normalizeColor))
const DARK = new Set(DARK_WORDS.map(normalizeColor))

const hex2 = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0')
/** Mixes a colour with white (amount > 0) or black (amount < 0). */
export function shade(hex: string, amount: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return hex
  const n = parseInt(m[1], 16)
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  const to = amount > 0 ? 255 : 0, a = Math.min(1, Math.abs(amount))
  return `#${rgb.map((c) => hex2(c + (to - c) * a)).join('')}`
}

/** One colour name (with an optional clair / foncé word) → hex, or null. */
function single(name: string): string | null {
  const n = normalizeColor(name).replace(/-/g, ' ').replace(/\s+/g, ' ').trim()
  if (!n) return null
  const direct = DICT.get(n)
  if (direct) return direct
  const words = n.split(' ')
  for (const [set, amount] of [[LIGHT, 0.45], [DARK, -0.4]] as const) {
    for (const at of [words.length - 1, 0]) {
      if (words.length > 1 && set.has(words[at])) {
        const base = DICT.get(words.filter((_, i) => i !== at).join(' '))
        if (base) return shade(base, base === '#ffffff' && amount > 0 ? 0 : base === '#111111' && amount < 0 ? 0 : amount)
      }
    }
  }
  return null
}

// « Bordeaux / Bleu », « Bordeaux - Gris - Blanc », « noir et blanc », « rouge & noir », « أحمر و أسود ».
const SPLIT = /\s*(?:\/|\||&|\+|,|\s-\s|\s+et\s+|\s+and\s+|\s+و\s*)\s*/i

/**
 * Colours of an option value: 1 colour, or 2-3 for a multi-colour value (a split swatch).
 * null when any part is unknown: the swatch then stays neutral (never a guessed colour).
 */
export function colorsOf(value: string): string[] | null {
  const whole = single(value)
  if (whole) return [whole]
  let parts = String(value ?? '').split(SPLIT).map((x) => x.trim()).filter(Boolean)
  // « bleu-blanc » with no spaces: a plain hyphen also separates colours (after the whole value failed).
  if (parts.length < 2) parts = String(value ?? '').split('-').map((x) => x.trim()).filter(Boolean)
  if (parts.length < 2) return null
  const out = parts.slice(0, 3).map(single)
  return out.every((x): x is string => !!x) ? out : null
}

/** First colour of a value from the dictionary only ("Noir" → #111111), or null. */
export const swatchOf = (value: string): string | null => colorsOf(value)?.[0] ?? null

const HEX = /^#[0-9a-f]{6}$/i
/** The merchant's own colour of a value, if valid. */
export function merchantSwatch(def: Pick<ColorOptionDef, 'swatches'> | null | undefined, value: string): string | null {
  const v = def?.swatches?.[value]
  return typeof v === 'string' && HEX.test(v.trim()) ? v.trim().toLowerCase() : null
}

/** What to paint for a value: the merchant's colour, else the dictionary, else null (neutral dot). */
export function swatchColors(def: Pick<ColorOptionDef, 'swatches'> | null | undefined, value: string): string[] | null {
  const own = merchantSwatch(def, value)
  return own ? [own] : colorsOf(value)
}

/** CSS background of a swatch: plain colour, or hard-edged diagonal segments for 2-3 colours. */
export function swatchBackground(colors: string[]): string {
  if (colors.length <= 1) return colors[0] ?? 'transparent'
  const step = 100 / colors.length
  return `linear-gradient(135deg, ${colors.map((c, i) => `${c} ${i * step}%, ${c} ${(i + 1) * step}%`).join(', ')})`
}

/** The product's colour option (first one), if any. */
export function colorOptionOf<T extends ColorOptionDef>(defs: T[] | null | undefined): T | null {
  return (defs ?? []).find((d) => isColorOption(d.name) && d.values.length > 0) ?? null
}

/** Photos linked to a value, kept to the product's photos and their order of the link. */
export function linkedImages(def: Pick<ColorOptionDef, 'images'> | null | undefined, value: string | null | undefined, productImages: string[]): string[] {
  if (!def || !value) return []
  const list = def.images?.[value]
  if (!Array.isArray(list)) return []
  const have = new Set(productImages)
  return [...new Set(list.filter((u) => typeof u === 'string' && have.has(u)))]
}

/**
 * The photos to show for the buyer's choice:
 * - colour chosen with linked photos: that colour's photos, then the photos linked to NO colour
 *   (details, size chart, packaging); photos of the OTHER colours are hidden;
 * - otherwise: the variant's photo first (if any), then the whole gallery, as before.
 */
export function galleryFor(productImages: string[] | null | undefined, def: ColorOptionDef | null | undefined, chosenColor: string | null | undefined, variantImage?: string | null): string[] {
  const all = [...new Set((productImages ?? []).filter(Boolean))]
  const own = linkedImages(def, chosenColor, all)
  if (own.length && def) {
    const linked = new Set(def.values.flatMap((v) => linkedImages(def, v, all)))
    return [...own, ...all.filter((u) => !linked.has(u))]
  }
  return variantImage ? [variantImage, ...all.filter((u) => u !== variantImage)] : all
}

/**
 * What the builder sends: each option's swatches / photo links kept only for its current values
 * and the product's current photos (a removed value or photo leaves nothing behind). Items with
 * no extras are exactly { name, values }, as before. The API applies the same rule.
 */
export function pruneOptionExtras<T extends ColorOptionDef>(defs: T[], productImages: string[]): ColorOptionDef[] {
  const have = new Set(productImages)
  return defs.map(({ name, values, swatches, images }) => {
    const out: ColorOptionDef = { name, values }
    const sw = Object.fromEntries(values.flatMap((v) => {
      const hex = merchantSwatch({ swatches }, v)
      return hex ? [[v, hex]] : []
    }))
    if (Object.keys(sw).length) out.swatches = sw
    const im = Object.fromEntries(values.flatMap((v) => {
      const urls = [...new Set((images?.[v] ?? []).filter((u) => have.has(u)))]
      return urls.length ? [[v, urls]] : []
    }))
    if (Object.keys(im).length) out.images = im
    return out
  })
}
