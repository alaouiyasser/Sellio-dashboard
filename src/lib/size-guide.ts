// Size guides made easy (founder, 29 Dec 2026): the merchant picks the kind of article and the table fills itself; the
// buyer types his height and weight (or the length of his foot) and reads his size. Pure rules shared by the merchant's
// editor and the store pages. No runtime import: tested with `node --test` (tests/size-guide.test.mjs).
//
// The values are the usual ones: shoes = Paris point (size × 2/3 cm, less the room in front of the toes), trousers =
// French / inch waist sizes, children = French age heights. Weight and height per letter size are common shop values, not
// a standard: the editor says so, and the merchant can shift them (« taille petit / grand ») or edit every cell.

export type GuideKind = 'weight' | 'height' | 'waist' | 'foot'
export const GUIDE_KINDS: readonly GuideKind[] = ['weight', 'height', 'waist', 'foot']
export type GuideType = 'haut' | 'bas' | 'robe' | 'ensemble' | 'chaussures' | 'enfant'
export type GuideWho = 'homme' | 'femme' | 'mixte'
/** How the article runs: « small » = the buyer should take more than usual. */
export type GuideFit = 'small' | 'normal' | 'large'

export interface GuideColumn { key: string; label: string; kind?: GuideKind | null }
export interface GuideRow { size: string; values: Record<string, string> }
export interface GuideTable { columns: GuideColumn[]; rows: GuideRow[] }

/** Names of the columns as they are saved: French. Every screen shows them in its own language (columnLabel). */
export const KIND_LABEL: Record<GuideKind, string> = {
  weight: 'Poids (kg)', height: 'Hauteur (cm)', waist: 'Tour de taille (cm)', foot: 'Longueur du pied (cm)',
}
export const kindUnit = (k: GuideKind | null | undefined) => (k === 'weight' ? 'kg' : 'cm')

// ─── Words of a guide, in every language ─────────────────────────────────────
// A guide is saved once, in French, and read in French, English, Arabic (store) and Spanish (dashboard). The usual words
// (measurements, sizes in years, « Taille unique ») are known here in the four languages, whichever one the merchant
// typed them in; any other word is his own and stays as he wrote it.

export type GuideLang = 'fr' | 'en' | 'ar' | 'es'
type Words = readonly [fr: string, en: string, ar: string, es: string]
const LANG: Record<GuideLang, 0 | 1 | 2 | 3> = { fr: 0, en: 1, ar: 2, es: 3 }

/** The body, not the garment: « Hauteur » is how tall the buyer is. */
const KIND_WORDS: Record<GuideKind, Words> = {
  weight: ['Poids', 'Weight', 'الوزن', 'Peso'], height: ['Hauteur', 'Height', 'الطول', 'Estatura'],
  waist: ['Tour de taille', 'Waist', 'محيط الخصر', 'Contorno de cintura'], foot: ['Longueur du pied', 'Foot length', 'طول القدم', 'Longitud del pie'],
}
/** Measurements merchants use, then other French ways to write the same one. */
export const MEASURES: ReadonlyArray<readonly [...Words, ...string[]]> = [
  ['Longueur', 'Length', 'الطول', 'Largo'],
  ['Largeur', 'Width', 'العرض', 'Ancho'],
  ['Largeur (poitrine)', 'Width (chest)', 'العرض (الصدر)', 'Ancho (pecho)'],
  ['Poitrine', 'Chest', 'الصدر', 'Pecho'],
  ['Tour de poitrine', 'Chest circumference', 'محيط الصدر', 'Contorno de pecho'],
  ['Épaules', 'Shoulders', 'الأكتاف', 'Hombros'],
  ['Carrure', 'Shoulder width', 'عرض الأكتاف', 'Ancho de hombros', 'Largeur des épaules', 'Largeur d’épaules'],
  ['Manches', 'Sleeves', 'الأكمام', 'Mangas'],
  ['Longueur des manches', 'Sleeve length', 'طول الأكمام', 'Largo de manga'],
  KIND_WORDS.waist.concat('Taille') as [...Words, ...string[]],
  ['Hanches', 'Hips', 'الأرداف', 'Caderas'],
  ['Tour de hanches', 'Hip circumference', 'محيط الأرداف', 'Contorno de cadera'],
  ['Cuisse', 'Thigh', 'الفخذ', 'Muslo', 'Tour de cuisse'],
  ['Entrejambe', 'Inseam', 'طول الساق الداخلي', 'Entrepierna', 'Longueur entrejambe'],
  ['Bas de jambe', 'Leg opening', 'فتحة الساق', 'Bajo de la pierna', 'Ouverture de jambe'],
  ['Longueur totale', 'Total length', 'الطول الكلي', 'Largo total'],
  ['Encolure', 'Neck', 'الرقبة', 'Cuello', 'Col', 'Cou', 'Tour de cou'],
  ['Bras', 'Arm', 'الذراع', 'Brazo', 'Tour de bras'],
  ['Poignet', 'Wrist', 'المعصم', 'Muñeca', 'Tour de poignet'],
  ['Tour de tête', 'Head circumference', 'محيط الرأس', 'Contorno de cabeza'],
  ['Tour de doigt', 'Finger circumference', 'محيط الإصبع', 'Contorno de dedo'],
  ['Hauteur', 'Garment height', 'الارتفاع', 'Altura'],
  ['Hauteur du talon', 'Heel height', 'ارتفاع الكعب', 'Altura del tacón', 'Talon'],
  KIND_WORDS.foot,
  ['Semelle', 'Insole', 'النعل الداخلي', 'Plantilla', 'Longueur de la semelle', 'Semelle intérieure'],
  ['Diamètre', 'Diameter', 'القطر', 'Diámetro'],
  ['Circonférence', 'Circumference', 'المحيط', 'Circunferencia'],
  ['Profondeur', 'Depth', 'العمق', 'Profundidad'],
  KIND_WORDS.weight,
  ['Stature', 'Body height', 'طول القامة', 'Estatura', 'Taille du corps'],
  ['Âge', 'Age', 'العمر', 'Edad'],
]
const UNITS: Record<string, string> = { cm: 'سم', kg: 'كغ', mm: 'مم' }
/** « cm » → « سم » in Arabic, the same letters everywhere else. */
export const unitText = (unit: string, lang: GuideLang) => (lang === 'ar' ? UNITS[unit] ?? unit : unit)

/** Same word whatever the case, the accents, the plural or the little words: « Largeurs de poitrine » = « largeur (poitrine) ». */
const wordKey = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').replace(/[^\p{L}\p{M}\d]+/gu, ' ')
  .trim().split(' ').filter((w) => !/^(de|du|des|d|la|le|les|l|del)$/.test(w)).map((w) => (/^[a-z]{4,}[sx]$/.test(w) ? w.slice(0, -1) : w)).join(' ')
const BY_WORD = new Map(MEASURES.flatMap((m) => m.map((w) => [wordKey(w), m] as const)))
/** « Longueur (cm) » → the measurement and its unit; null = the merchant's own word. */
function measureOf(label: string): { words: readonly string[]; unit: string | null; french: boolean } | null {
  const m = /^(.*?)(?:\s*\(\s*(cm|kg|mm|سم|كغ|مم)\s*\)|\s+(?:en\s+)?(cm|kg|mm|سم|كغ|مم))?\s*$/i.exec(label.trim())
  const key = m ? wordKey(m[1]) : '', words = BY_WORD.get(key)
  if (!m || !words) return null
  const u = (m[2] ?? m[3] ?? '').toLowerCase()
  return { words, unit: Object.keys(UNITS).find((k) => k === u || UNITS[k] === u) ?? null, french: words.some((w, i) => (i === 0 || i > 3) && wordKey(w) === key) }
}
/** A label the merchant typed, in the form that is saved: French when he used a known word of another language, else his own. */
export function savedLabel(label: string): string {
  const m = measureOf(label)
  return m && !m.french ? `${m.words[0]}${m.unit ? ` (${m.unit})` : ''}` : label.trim()
}

/** Name of a column in the reader's language. */
export function columnLabel(c: Pick<GuideColumn, 'label'>, lang: GuideLang): string {
  const kind = GUIDE_KINDS.find((k) => KIND_LABEL[k] === c.label)
  const m = kind ? { words: KIND_WORDS[kind], unit: kindUnit(kind), french: true } : measureOf(c.label)
  if (!m || (lang === 'fr' && m.french)) return c.label
  return `${m.words[LANG[lang]]}${m.unit ? ` (${unitText(m.unit, lang)})` : ''}`
}

const ONE_SIZE: Words = ['Taille unique', 'One size', 'مقاس واحد', 'Talla única']
const STANDARD: Words = ['Standard', 'Standard', 'مقاس موحّد', 'Estándar']
/** « 2-3 ans », « 6 mois »: the numbers and whether they are months. */
function yearsOf(size: string): { n: string; last: number; months: boolean } | null {
  const s = size.trim()
  if (/^(سنتان|سنتين)$/.test(s)) return { n: '2', last: 2, months: false }
  if (/^(شهران|شهرين)$/.test(s)) return { n: '2', last: 2, months: true }
  const m = /^(\d{1,2})(?:\s*[-/]\s*(\d{1,2}))?\s*(ans?|mois|years?|months?|años?|mes(?:es)?|سنوات|سنة|أشهر|شهر|شهرًا)$/i.exec(s)
  return m && { n: m[2] ? `${m[1]}-${m[2]}` : m[1], last: Number(m[2] ?? m[1]), months: /^(mo|mes|أشهر|شهر)/i.test(m[3]) }
}
/** A size in the reader's language. Letters and numbers are the same everywhere. */
export function sizeText(size: string, lang: GuideLang): string {
  const word = [ONE_SIZE, STANDARD].find((x) => x.some((w) => wordKey(w) === wordKey(size)))
  if (word) return lang === 'fr' && wordKey(size) === wordKey(word[0]) ? size : word[LANG[lang]]
  const y = yearsOf(size)
  if (!y) return size
  const { n, last, months } = y, one = last === 1
  if (lang === 'fr') return `${n} ${months ? 'mois' : one ? 'an' : 'ans'}`
  if (lang === 'en') return `${n} ${months ? 'month' : 'year'}${one ? '' : 's'}`
  if (lang === 'es') return `${n} ${months ? (one ? 'mes' : 'meses') : one ? 'año' : 'años'}`
  if (n === '2') return months ? 'شهران' : 'سنتان'
  const few = last >= 3 && last <= 10
  return `${n} ${months ? (few ? 'أشهر' : 'شهرًا') : few ? 'سنوات' : 'سنة'}`
}
/** The same size, whichever language or case it was typed in. */
export const sizeKey = (size: string) => sizeText(size, 'fr').trim().toLowerCase()

/** « S, M, L »: sizes one after the other, with the comma of the language. */
export const sizeList = (sizes: string[], lang: GuideLang) => sizes.map((x) => sizeText(x, lang)).join(lang === 'ar' ? '، ' : ', ')

/** Options of a product that the store names itself (« Taille », « Pointure »); any other name is the merchant's. */
const OPTIONS: readonly Words[] = [
  ['Taille', 'Size', 'المقاس', 'Talla'], ['Pointure', 'Shoe size', 'مقاس الحذاء', 'Número'], ['Couleur', 'Colour', 'اللون', 'Color'],
  ['Longueur', 'Length', 'الطول', 'Largo'], ['Âge', 'Age', 'العمر', 'Edad'], ['Taille de bague', 'Ring size', 'مقاس الخاتم', 'Talla de anillo'],
]
export const optionName = (name: string, lang: GuideLang) => {
  const o = OPTIONS.find((x) => x.some((w) => wordKey(w) === wordKey(name)))
  return !o || (lang === 'fr' && !/[\u0600-\u06ff]/.test(name)) ? name : o[LANG[lang]]
}

/** What a column measures. Guides made before `kind` existed: a foot length or a weight is recognised by its name. */
export function kindOf(c: GuideColumn): GuideKind | null {
  if (c.kind && GUIDE_KINDS.includes(c.kind)) return c.kind
  if (/\bpied\b/i.test(c.label)) return 'foot'
  return /\bpoids\b/i.test(c.label) ? 'weight' : null
}
export const columnOf = (g: Pick<GuideTable, 'columns'>, kind: GuideKind) => g.columns.find((c) => kindOf(c) === kind)

// ─── Sizes ───────────────────────────────────────────────────────────────────

const norm = (s: string) => s.trim().toUpperCase().replace(/\s+/g, ' ')
const LETTERS: Record<string, number> = { XXS: -1, XS: 0, S: 1, M: 2, L: 3, XL: 4, XXL: 5, '2XL': 5, XXXL: 6, '3XL': 6, XXXXL: 7, '4XL': 7, '5XL': 8, '6XL': 9 }
const NUMBER = /^\d{1,3}(?:[.,]5)?$/
const num = (s: string) => Number(s.replace(',', '.'))
/** « S/M », « 36-37 » → its two sizes; a plain size → itself. */
const parts = (size: string) => norm(size).split(/\s*[/-]\s*/).filter(Boolean)
const isLetter = (size: string) => { const p = parts(size); return p.length > 0 && p.length < 3 && p.every((x) => x in LETTERS) }
const isNumber = (size: string) => { const p = parts(size); return p.length > 0 && p.length < 3 && p.every((x) => NUMBER.test(x)) }

/** « 3 ans », « 6 mois », « 2-3A », « 8Y » → months [from, to]; a plain number is an age in years. */
export function ageOf(size: string): [number, number] | null {
  const m = /^(\d{1,2})(?:\s*(?:[-/]|À|A(?=\s*\d))\s*(\d{1,2}))?\s*(MOIS|M|ANS?|A|Y|YEARS?|سنوات|سنة|أشهر|شهر)?$/.exec(norm(sizeText(size, 'fr')))
  if (!m) return null
  const k = /^(MOIS|M|أشهر|شهر)$/.test(m[3] ?? '') ? 1 : 12
  const a = Number(m[1]) * k, b = Number(m[2] ?? m[1]) * k
  return a <= b && b <= 16 * 12 ? [a, b] : null
}

const uniq = (sizes: string[]) => {
  const seen = new Set<string>()
  return sizes.map((s) => s.trim()).filter((s) => s && !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase()))
}

/** Smallest to largest, whatever the order the merchant typed them in; sizes that are not understood stay last. */
export function sortSizes(sizes: string[]): string[] {
  const rank = (s: string) => {
    if (isLetter(s)) return LETTERS[parts(s)[0]]
    if (isNumber(s)) return 1000 + num(parts(s)[0])
    const a = ageOf(s)
    return a ? 5000 + a[0] : 9999
  }
  return uniq(sizes).map((s, i) => ({ s, i, r: rank(s) })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.s)
}

export const DEFAULT_SIZES: Record<GuideType, string[]> = {
  haut: ['S', 'M', 'L', 'XL', 'XXL'], bas: ['S', 'M', 'L', 'XL', 'XXL'], robe: ['S', 'M', 'L', 'XL', 'XXL'], ensemble: ['S', 'M', 'L', 'XL', 'XXL'],
  chaussures: ['38', '39', '40', '41', '42', '43', '44', '45'], enfant: ['2 ans', '4 ans', '6 ans', '8 ans', '10 ans', '12 ans', '14 ans'],
}

// ─── The merchant's table ────────────────────────────────────────────────────

/** Value of a list at a fractional place, carried on past both ends. */
function at(list: number[], i: number): number {
  const a = Math.max(0, Math.min(list.length - 2, Math.floor(i)))
  return list[a] + (list[a + 1] - list[a]) * (i - a)
}
// Between two sizes, from the bottom of XS (0) to the top of 6XL. XS = 0, S = 1, M = 2…
const WEIGHT = { homme: [40, 50, 60, 70, 80, 90, 100, 115, 130, 145, 160], femme: [38, 46, 53, 60, 68, 76, 85, 95, 107, 120, 135] }
/** Men's trousers in numbers follow the waist (72 cm + 4 per step), closer together than the letters. */
const WEIGHT_WAIST = [52, 59, 65, 72, 79, 86, 93, 101, 110, 120]
const HEIGHT = { homme: [155, 160, 165, 170, 175, 178, 180, 182, 183, 184], femme: [150, 153, 157, 160, 163, 165, 167, 168, 169, 170] }
const HEIGHT_SPAN = 9

/** French age sizes: the height a size goes up to (cm), and the weight (kg). */
const AGES: Array<[months: number, height: number, weight: number]> = [
  [1, 54, 4], [3, 60, 6], [6, 67, 8], [9, 71, 9], [12, 74, 10], [18, 81, 11], [24, 86, 12], [36, 94, 14], [48, 102, 16], [60, 108, 18], [72, 114, 20],
  [84, 120, 23], [96, 126, 26], [108, 132, 29], [120, 138, 32], [132, 144, 35], [144, 150, 39], [156, 156, 44], [168, 162, 49], [180, 167, 54], [192, 172, 60],
]
const BIRTH: [number, number] = [50, 3]
const ageTop = (months: number) => AGES.find((a) => a[0] >= months) ?? AGES[AGES.length - 1]

const range = (a: number, b: number) => `${Math.round(a)}-${Math.round(b)}`
/** Foot length of a European size, to the half centimetre: 36 → 22.5, 40 → 25.5, 44 → 28. */
export const footOf = (eu: number) => Math.round((eu * 2 / 3 - 1.3) * 2) / 2

/** Place of each size on the XS, S, M… scale, and its waist (trousers); null = a size that is not understood. */
function places(type: GuideType, who: GuideWho, sizes: string[]): { inches: boolean; list: Array<{ from: number; to: number; waist: number; number: boolean } | null> } {
  const woman = who === 'femme'
  const base = woman ? 62 : 72
  const numbers = sizes.filter(isNumber).flatMap((s) => parts(s).map(num))
  // Trousers « 30, 31, 32 » are inches; « 38, 40, 42 » French sizes. A men's shirt « 39, 41 » is a collar, « 46, 48 » a jacket.
  const inches = type === 'bas' && numbers.some((n) => n < (woman ? 32 : 36) || n % 2 !== 0)
  const place = (n: number) => {
    if (type === 'bas') return ((inches ? n * 2.54 : woman ? 2 * n - 6 : 2 * n) - base) / 4
    if (woman) return (n - 34) / 2
    return n >= 46 ? (n - 44) / 2 : (n - 35.5) / 2
  }
  const list = sizes.map((s) => {
    const p = isLetter(s) ? parts(s).map((x) => LETTERS[x]) : isNumber(s) ? parts(s).map(num).map(place) : null
    // A number far from any clothing size (« 5 », « 200 ») is not guessed.
    if (!p || p.some((x) => x < -2 || x > 9)) return null
    const from = Math.min(...p), to = Math.max(...p)
    return { from, to, waist: Math.round(base + 4 * ((from + to) / 2)), number: isNumber(s) }
  })
  return { inches, list }
}

/** The table filled for a kind of article. A size that is not understood (« Standard ») keeps empty cells. */
export function buildGuide({ type, who, fit, sizes }: { type: GuideType; who: GuideWho; fit: GuideFit; sizes: string[] }): GuideTable {
  const list = sortSizes(sizes.length ? sizes : DEFAULT_SIZES[type])
  const cols = (...kinds: GuideKind[]): GuideColumn[] => kinds.map((kind, i) => ({ key: `c${i + 1}`, label: KIND_LABEL[kind], kind }))
  const shift = fit === 'small' ? -1 : fit === 'large' ? 1 : 0

  if (type === 'chaussures') {
    return {
      columns: cols('foot'),
      rows: list.map((size): GuideRow => {
        const n = isNumber(size) ? Math.max(...parts(size).map(num)) : NaN
        return { size, values: n >= 15 && n <= 52 ? { c1: String(footOf(n) + shift * 0.5) } : {} }
      }),
    }
  }

  if (type === 'enfant') {
    const ages = list.map(ageOf)
    return {
      columns: cols('height', 'weight'),
      rows: list.map((size, i): GuideRow => {
        const a = ages[i]
        if (!a) return { size, values: {} }
        // Each size starts where the one before it in THIS product stops (« 6 ans, 8 ans »: the 8 also dresses a 7-year-old).
        const before = ages.slice(0, i).reverse().find(Boolean)
        const [, hTop, wTop] = ageTop(a[1])
        const same = AGES.filter((x) => x[0] < a[0]).pop()
        const [hFrom, wFrom] = before && before[1] < a[1] ? [ageTop(before[1])[1] + 1, ageTop(before[1])[2]] : same ? [same[1] + 1, same[2]] : BIRTH
        return { size, values: { c1: range(hFrom + shift * 3, hTop + shift * 3), c2: range(wFrom + shift, wTop + shift) } }
      }),
    }
  }

  const g = who === 'femme' ? 'femme' : 'homme'
  const { inches, list: ps } = places(type, who, list)
  const known = ps.filter((x) => x !== null).map((x) => x.from).sort((a, b) => a - b)
  const gaps = known.slice(1).map((x, i) => x - known[i]).filter((x) => x > 0.05)
  // Half the way to the next size: 1 step in letters and French sizes, 1.27 between two even inch sizes.
  const half = Math.min(inches ? 0.635 : 0.5, gaps.length ? Math.min(...gaps) / 2 : 0.5)
  // Trousers go by the waist, not by the height: a tall buyer does not need a wider one.
  const columns = type === 'bas' ? cols('weight', 'waist') : cols('weight', 'height')
  return {
    columns,
    rows: list.map((size, i): GuideRow => {
      const p = ps[i]
      if (!p) return { size, values: {} }
      const s = shift * 0.5, mid = (p.from + p.to) / 2 + s
      const kg = type === 'bas' && g === 'homme' && p.number ? WEIGHT_WAIST : WEIGHT[g]
      const h = Math.round(at(HEIGHT[g], mid))
      return {
        size,
        values: {
          c1: range(at(kg, p.from - half + 0.5 + s), at(kg, p.to + half + 0.5 + s)),
          c2: type === 'bas' ? String(p.waist + shift * 2) : range(h, h + HEIGHT_SPAN),
        },
      }
    }),
  }
}

const whoOf = (name: string): GuideWho => {
  const n = name.toLowerCase()
  return /femme|fille|women|woman|dame|نساء|نسائي|للنساء|امرأة/.test(n) ? 'femme' : /homme|garçon|\bmen\b|\bman\b|رجال|رجالي|للرجال/.test(n) ? 'homme' : 'mixte'
}

/** What the name of a product says about it, so the merchant finds the right model already chosen. */
export function guessGuide(name: string, sizeOption: string, sizes: string[]): { type: GuideType; who: GuideWho } | null {
  const n = name.toLowerCase()
  const who = whoOf(name)
  const ages = sizes.length > 0 && sizes.every((s) => ageOf(s) && !NUMBER.test(norm(s)) && !isLetter(s))
  if (/pointure/i.test(sizeOption) || /chaussure|basket|sneaker|sandale|espadrille|mocassin|bottine|\bbottes?\b|babouche|claquette|\btalons?\b|حذاء|سبادري|صندل/.test(n)) return { type: 'chaussures', who }
  if (ages || /enfant|bébé|bebe|\bkids?\b|أطفال|اطفال/.test(n)) return { type: 'enfant', who }
  if (/ensemble|survêtement|survetement|tracksuit|pyjama|costume|tenue|طقم|بيجام/.test(n)) return { type: 'ensemble', who }
  if (/robe|abaya|caftan|kaftan|djellaba|jellaba|gandoura|takchita|combinaison|عباية|قفطان|جلاب|فستان/.test(n)) return { type: 'robe', who: who === 'mixte' && !/djellaba|jellaba|gandoura|combinaison|جلاب/.test(n) ? 'femme' : who }
  if (/pantalon|jeans?\b|jogging|short|cargo|legging|jupe|chino|سروال|جينز|تنورة/.test(n)) return { type: 'bas', who: who === 'mixte' && /jupe|legging|تنورة/.test(n) ? 'femme' : who }
  if (/t-?shirt|tee\b|chemis|pull|sweat|hoodie|veste|jacket|manteau|polo|top\b|blouse|gilet|doudoune|cardigan|débardeur|maillot|blouson|تيشيرت|قميص|جاكيت|معطف/.test(n)) return { type: 'haut', who }
  return null
}

// ─── The buyer's size ────────────────────────────────────────────────────────

/** « 60-70 », « 60 à 70 », « 25,5 » → [60, 70], [25.5, 25.5]. */
export function rangeOf(v: string | undefined): [number, number] | null {
  const m = /^\D*(\d+(?:[.,]\d+)?)(?:\s*(?:-|–|—|à|a|\/)\s*(\d+(?:[.,]\d+)?))?\D*$/i.exec(String(v ?? '').trim())
  if (!m) return null
  const a = num(m[1]), b = m[2] === undefined ? a : num(m[2])
  return a <= b ? [a, b] : [b, a]
}

/** What the buyer typed, as he typed it. */
export interface BodyInput { height?: string; weight?: string; waist?: string; foot?: string }
export type BodyField = keyof BodyInput
const LIMITS = { height: [40, 230], weight: [2, 250], waist: [40, 170], foot: [8, 35] } as const
/** « 1,75 », « 1m75 », « 175 » → 175; empty or impossible → null. */
export function bodyNumber(kind: keyof typeof LIMITS, v: string | undefined): number | null {
  const s = String(v ?? '').trim().replace(',', '.').replace(/(\d)\s*m\s*(\d{2})$/i, '$1.$2').replace(/\s*(cm|kg|m)$/i, '')
  if (!/^\d+(\.\d+)?$/.test(s)) return null
  let n = Number(s)
  if (kind === 'height' && n > 0 && n < 2.5) n = Math.round(n * 100)
  return n >= LIMITS[kind][0] && n <= LIMITS[kind][1] ? n : null
}

/** What the finder asks for this guide; [] = the guide only has a table to read. */
export function finderFields(g: GuideTable): BodyField[] {
  const filled = (k: GuideKind) => { const c = columnOf(g, k); return !!c && g.rows.filter((r) => rangeOf(r.values?.[c.key])).length > 1 }
  if (filled('foot')) return ['foot']
  const w = filled('weight'), h = filled('height')
  if (filled('waist')) return w ? ['weight', 'waist'] : ['waist']
  return w && h ? ['height', 'weight'] : w ? ['weight'] : h ? ['height'] : []
}

export type Advice =
  | { state: 'empty' }
  /** outside the guide: smaller than the smallest size, or bigger than the biggest */
  | { state: 'small' | 'big' }
  /** next: the size above, when the buyer is close to it */
  | { state: 'ok'; size: string; next: string | null }

/** The size of a buyer. Weight decides, a tall buyer takes one more; children go by height, trousers by the waist, shoes by the foot. */
export function adviseSize(g: GuideTable, body: BodyInput): Advice {
  const fields = finderFields(g)
  if (!fields.length) return { state: 'empty' }
  const child = isChildGuide(g)
  // Trousers: the waist when the buyer knows it, else his weight.
  const main: BodyField = fields.includes('waist') && (bodyNumber('waist', body.waist) !== null || fields.length === 1) ? 'waist'
    : fields.length === 1 ? fields[0] : child ? 'height' : 'weight'
  const value = bodyNumber(main, body[main])
  if (value === null) return { state: 'empty' }
  const key = columnOf(g, main)!.key
  const rows = g.rows.flatMap((r) => { const x = rangeOf(r.values?.[key]); return x ? [{ r, lo: x[0], hi: x[1] }] : [] }).sort((a, b) => a.hi - b.hi || a.lo - b.lo)
  const last = rows.length - 1
  // How far outside the table a buyer can be and still get its first or last size.
  const slack = main === 'foot' ? 0.3 : main === 'weight' ? 3 : main === 'waist' ? 2 : 4
  const exact = main !== 'weight'   // « 60-70 » then « 70-80 »: 70 kg is the bigger one. A height or a foot of 25.5 fits 25.5.
  // One waist size is worn 1 cm above its number.
  let i = rows.findIndex((x) => (exact ? value <= x.hi + (main === 'waist' ? 1 : 0) : value < x.hi))
  if (i < 0) { if (value > rows[last].hi + slack) return { state: 'big' }; i = last }
  if (i === 0 && value < rows[0].lo - (main === 'foot' ? 1 : main === 'waist' ? 6 : slack)) return { state: 'small' }
  const near = main === 'weight' && i < last && value >= rows[i].hi - 2
  if (main === 'weight') {
    const hCol = columnOf(g, 'height'), h = bodyNumber('height', body.height)
    const tall = hCol && h !== null ? rangeOf(rows[i].r.values?.[hCol.key]) : null
    if (tall && h !== null && h > tall[1] + 1 && i < last) return { state: 'ok', size: rows[i + 1].r.size, next: null }
  }
  return { state: 'ok', size: rows[i].r.size, next: near ? rows[i + 1].r.size : null }
}

// ─── On the store page ───────────────────────────────────────────────────────

export const sameSize = (a: string, b: string | undefined) => !!b && sizeKey(a) === sizeKey(b)

/** The guide without the sizes this product does not offer (every row when none matches: a guide written another way). */
export function guideForSizes<G extends Pick<GuideTable, 'rows'>>(guide: G, sizes: string[]): G {
  const rows = guide.rows.filter((r) => sizes.some((x) => sameSize(r.size, x)))
  return rows.length ? { ...guide, rows } : guide
}

/** « Poids (kg) » → « Poids »; « Largeur (poitrine) » keeps its detail. */
export const withoutUnit = (label: string) => label.replace(/\s*\((?:cm|kg|mm|سم|كغ|مم)\)$/i, '')

/** The measurements of one size, shown under the sizes. A plain number has its unit apart (unitText). */
export function sizeMeasures(guide: GuideTable, size: string | undefined): Array<{ column: GuideColumn; value: string; unit: 'cm' | 'kg' | null; kind: GuideKind | null }> {
  const row = guide.rows.find((r) => sameSize(r.size, size))
  if (!row) return []
  return guide.columns.flatMap((c) => {
    const v = String(row.values?.[c.key] ?? '').trim(), kind = kindOf(c)
    if (!v || v === '-' || v === '–') return []
    return [{ column: c, value: v, unit: /^[\d.,\s–-]+$/.test(v) ? kindUnit(kind) : null, kind }]
  })
}

/** Children's guide: the finder speaks about the child. */
export const isChildGuide = (g: GuideTable) => !!g.columns[0] && kindOf(g.columns[0]) === 'height' && !!columnOf(g, 'weight')

// ─── In the merchant's store ─────────────────────────────────────────────────
// Like delivery: the merchant sets a guide once per kind of article (applies_to), every product of that kind uses it, and
// one product can still have a guide of its own (applies_to null). A product always points to its guide (size_guide_id):
// saving a store guide gives it to the products it fits, and a new product takes the one that fits it (matchGuide).

/** « autre »: a category the merchant names himself (belts, rings…). */
export type GuideKindOfArticle = GuideType | 'autre'
export interface GuideScope { type: GuideKindOfArticle; who: GuideWho }
export interface SizedArticle { name: string; category?: string | null; sizeLabel: string; sizes: string[] }
interface GuideProduct { id: string; name: string; pack?: unknown; size_guide_id?: string | null; category_id?: string | null; option_defs?: Array<{ name: string; values: string[] }> | null }
export interface SizedProduct<P> extends SizedArticle { product: P; guess: { type: GuideType; who: GuideWho } | null }

/** What an article is: from its name, else from the name of its category. */
export function guessArticle(a: SizedArticle): { type: GuideType; who: GuideWho } | null {
  const byName = guessGuide(a.name, a.sizeLabel, a.sizes), byCategory = a.category ? guessGuide(a.category, a.sizeLabel, a.sizes) : null
  const type = byName?.type ?? byCategory?.type
  if (!type) return null
  // « Femme » as a category says who wears it even when the name does not.
  const who = byName && byName.who !== 'mixte' ? byName.who : a.category ? whoOf(a.category) : 'mixte'
  return { type, who: who === 'mixte' ? byName?.who ?? 'mixte' : who }
}

/** Products with a size option, and what each one is. A pack has no size of its own. */
export function sizedProducts<P extends GuideProduct>(products: P[], isSize: (option: string) => boolean, categories: Array<{ id: string; name: string }> = []): SizedProduct<P>[] {
  const names = new Map(categories.map((c) => [c.id, c.name]))
  return products.flatMap((product) => {
    const o = product.pack ? undefined : (product.option_defs ?? []).find((d) => isSize(d.name) && d.values.length > 0)
    if (!o) return []
    const a = { name: product.name, category: product.category_id ? names.get(product.category_id) : null, sizeLabel: o.name, sizes: o.values }
    return [{ ...a, product, guess: guessArticle(a) }]
  })
}
/** The ones whose buyer has to choose between sizes with nothing to help him (a single size needs no guide). */
export const withoutGuide = <P extends GuideProduct>(list: SizedProduct<P>[]) => list.filter((x) => !x.product.size_guide_id && x.sizes.length > 1)

/** The sizes of a product all have their place in the guide of this kind, next to the sizes it already has. */
export function sizesFit(type: GuideType, who: GuideWho, own: string[], sizes: string[]): boolean {
  const known = buildGuide({ type, who, fit: 'normal', sizes }).rows.every((r) => Object.keys(r.values).length > 0)
  // Trousers: « 30, 32 » (inches) and « 40, 42 » (French sizes) cannot share a table.
  const system = (list: string[]) => (list.some(isNumber) ? places(type, who, list).inches : null)
  const a = system(own), b = system(sizes)
  return known && (type !== 'bas' || a === null || b === null || a === b)
}

const count = (from: number, to: number, step = 1) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => String(from + i * step))
/** Sizes of a store guide: the usual ones of the kind, so the next products find theirs, and every size already sold. */
export function storeSizes({ type, who }: { type: GuideType; who: GuideWho }, used: string[]): string[] {
  const usual = type === 'chaussures' ? (who === 'femme' ? count(35, 42) : who === 'homme' ? count(39, 46) : count(35, 46))
    : type === 'enfant' ? DEFAULT_SIZES.enfant
      : type !== 'bas' ? DEFAULT_SIZES[type]
        : [...DEFAULT_SIZES.bas, ...(used.some(isNumber) && places(type, who, used).inches ? count(28, 38) : who === 'femme' ? count(34, 46, 2) : count(36, 50, 2))]
  return sortSizes([...usual, ...used])
}

/** A men's article and a women's one of the same kind exist: each needs its own guide. Otherwise one guide does for all. */
const apart = (whos: GuideWho[]) => whos.includes('homme') && whos.includes('femme')

/** Shoes and children's clothes: the same measurements for everyone. */
export const forAll = (type: GuideKindOfArticle) => type === 'chaussures' || type === 'enfant'

/** Products without a guide that a store guide of this kind suits. */
export function suitedTo<P extends GuideProduct>(all: SizedProduct<P>[], { type, who }: GuideScope, own: string[] = []): SizedProduct<P>[] {
  if (type === 'autre') return []
  const two = apart(all.filter((x) => x.guess?.type === type).map((x) => x.guess!.who))
  const suits = (w: GuideWho) => forAll(type) || w === who || (!two && (w === 'mixte' || who === 'mixte'))
  return withoutGuide(all).filter((x) => x.guess?.type === type && suits(x.guess.who) && sizesFit(type, who, own, x.sizes))
}

export interface GuideGroup<P> { type: GuideType; who: GuideWho; items: SizedProduct<P>[] }
/** Products without a guide, by the store guide that would suit them; the biggest group first. */
export function guideGroups<P extends GuideProduct>(all: SizedProduct<P>[]): GuideGroup<P>[] {
  const groups: GuideGroup<P>[] = []
  for (const x of withoutGuide(all)) {
    if (!x.guess) continue
    const { type } = x.guess
    const whos = forAll(type) ? [] : all.filter((y) => y.guess?.type === type).map((y) => y.guess!.who)
    const said = whos.filter((w) => w !== 'mixte')
    const who = apart(whos) ? x.guess.who : said.length > 0 && said.length * 2 >= whos.length ? said[0] : 'mixte'
    const g = groups.find((y) => y.type === type && y.who === who && sizesFit(type, who, y.items.flatMap((z) => z.sizes), x.sizes))
    if (g) g.items.push(x)
    else if (sizesFit(type, who, [], x.sizes)) groups.push({ type, who, items: [x] })
  }
  return groups.sort((a, b) => b.items.length - a.items.length)
}

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
/** « Ceintures » is the guide of « Ceinture en cuir », or of the products of a category of that name. */
export function namedLike(guideName: string, a: Pick<SizedArticle, 'name' | 'category'>): boolean {
  const word = plain(guideName).trim().replace(/[sx]$/, '')
  return word.length > 2 && [a.name, a.category ?? ''].some((x) => ` ${plain(x)}`.includes(` ${word}`))
}

interface StoreGuide { id: string; name: string; rows: GuideRow[]; applies_to?: GuideScope | null }
/** The store guide of an article, or null: a category the merchant named, else the kind, for the right person and sizes. */
export function matchGuide<G extends StoreGuide>(a: SizedArticle, guides: G[]): G | null {
  const covered = (g: G) => a.sizes.filter((x) => g.rows.some((r) => sameSize(r.size, x))).length
  const best = (list: G[]) => list.filter((g) => covered(g) > 0).sort((x, y) => covered(y) - covered(x))[0] ?? null
  const named = best(guides.filter((g) => g.applies_to?.type === 'autre' && namedLike(g.name, a)))
  if (named) return named
  const guess = guessArticle(a)
  if (!guess) return null
  const { type, who } = guess
  const kind = guides.filter((g) => g.applies_to?.type === type && sizesFit(type, g.applies_to.who, g.rows.map((r) => r.size), a.sizes))
  const of = (w: GuideWho) => best(kind.filter((g) => g.applies_to?.who === w))
  return of(who) ?? of('mixte') ?? (who === 'mixte' && !apart(kind.map((g) => g.applies_to!.who)) ? best(kind) : null)
}
