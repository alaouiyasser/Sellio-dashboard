// Landing page of one product (sellio/apps/api/src/modules/store-builder/landing.ts: same shape and limits).
// Pure rules shared by the merchant's editor and the public product page. Tested: tests/store-landing.test.mjs.
import type { StoreLang } from './store-i18n'

export interface LandingTexts {
  title: string; subtitle: string
  benefits: Array<{ title: string; text: string }>
  faq: Array<{ q: string; a: string }>
}
/** `enabled`: online (absent on the public page: what the API sends there is always meant to be shown). */
export interface Landing { v: 1; enabled?: boolean; main: StoreLang; texts: Partial<Record<StoreLang, LandingTexts>> }

export const LANDING_LANGS: readonly StoreLang[] = ['fr', 'ar', 'en']
export const LANDING_MAX = { title: 90, subtitle: 240, benefits: 6, benefitTitle: 60, benefitText: 220, faq: 8, question: 140, answer: 500, facts: 1500, photos: 10 } as const

export const emptyTexts = (title = ''): LandingTexts => ({ title, subtitle: '', benefits: [], faq: [] })

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {})
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const str = (v: unknown) => (typeof v === 'string' ? v : '')

function textsOf(raw: unknown): LandingTexts | null {
  const t = obj(raw)
  const out: LandingTexts = {
    title: str(t.title), subtitle: str(t.subtitle),
    benefits: arr(t.benefits).map((b) => ({ title: str(obj(b).title), text: str(obj(b).text) })).slice(0, LANDING_MAX.benefits),
    faq: arr(t.faq).map((x) => ({ q: str(obj(x).q), a: str(obj(x).a) })).slice(0, LANDING_MAX.faq),
  }
  return out.title || out.subtitle || out.benefits.length || out.faq.length ? out : null
}

/** What the API sent (or an older API: nothing) → a landing page, or null. Never throws. */
export function landingOf(raw: unknown): Landing | null {
  const r = obj(raw), t = obj(r.texts)
  const texts: Landing['texts'] = {}
  for (const l of LANDING_LANGS) { const x = textsOf(t[l]); if (x) texts[l] = x }
  const langs = LANDING_LANGS.filter((l) => texts[l])
  if (!langs.length) return null
  const main = LANDING_LANGS.find((l) => l === r.main && texts[l]) ?? langs[0]!
  return { v: 1, ...(typeof r.enabled === 'boolean' && { enabled: r.enabled }), main, texts }
}

/**
 * The text a buyer reads: his language when the merchant wrote it, else the page's main language (`lang` says which,
 * for the direction of the text). Empty lines are left out; a page without a title shows the product's name.
 */
export function landingFor(l: Landing, lang: StoreLang, productName: string): LandingTexts & { lang: StoreLang } {
  const used = l.texts[lang]?.title.trim() ? lang : l.main
  const t = l.texts[used] ?? emptyTexts()
  return {
    lang: used, title: t.title.trim() || productName, subtitle: t.subtitle.trim(),
    benefits: t.benefits.filter((b) => b.title.trim() || b.text.trim()), faq: t.faq.filter((x) => x.q.trim() && x.a.trim()),
  }
}

export type LandingState = 'none' | 'draft' | 'online'
/** Online only when the page is published AND the product is on sale. */
export function landingState(p: { status?: string; landing?: unknown }): LandingState {
  const l = landingOf(p.landing)
  return !l ? 'none' : l.enabled === true && p.status === 'active' ? 'online' : 'draft'
}

/** What stops this page from going online, in words for the merchant (French source, translated by tx), or null. */
export function landingBlocker(l: Landing, p: { images: string[]; price: number; stock: number }): string | null {
  if (!p.images.length) return 'Ajoutez au moins une photo'
  if (!(p.price > 0)) return 'Indiquez le prix du produit'
  if (!l.texts[l.main]?.title.trim()) return 'Écrivez le titre de la page'
  for (const lang of LANDING_LANGS) {
    const half = l.texts[lang]?.faq.some((x) => !!x.q.trim() !== !!x.a.trim())
    if (half) return 'Une question n’a pas de réponse : complétez-la ou retirez-la'
  }
  if (!(p.stock > 0)) return 'Ajoutez du stock : sans stock, personne ne peut commander'
  return null
}

/** What is sent to the API: empty lines and empty languages removed. */
export function landingToSave(l: Landing, enabled: boolean): Landing {
  const texts: Landing['texts'] = {}
  for (const lang of LANDING_LANGS) {
    const t = l.texts[lang]
    if (!t) continue
    const clean = {
      title: t.title.trim(), subtitle: t.subtitle.trim(),
      benefits: t.benefits.map((b) => ({ title: b.title.trim(), text: b.text.trim() })).filter((b) => b.title || b.text),
      faq: t.faq.map((x) => ({ q: x.q.trim(), a: x.a.trim() })).filter((x) => x.q || x.a),
    }
    if (clean.title || clean.subtitle || clean.benefits.length || clean.faq.length) texts[lang] = clean
  }
  return { v: 1, enabled, main: texts[l.main] ? l.main : LANDING_LANGS.find((x) => texts[x]) ?? l.main, texts }
}

/** Facts the AI did not find: words for the merchant (French source, translated by tx). */
export const MISSING_LABELS: Record<string, string> = {
  material: 'La matière', size: 'Les dimensions ou le poids', contents: 'Ce que contient le colis', usage: 'Comment l’utiliser', care: 'L’entretien',
  compatibility: 'Avec quoi il est compatible', warranty: 'La garantie, si vous en donnez une', origin: 'Où il est fabriqué',
}

/** The page's address for an ad in one language: the visitor arrives in that language (proxy.ts). */
export const landingAdUrl = (productUrl: string, lang: StoreLang) => `${productUrl}?lang=${lang}`

/** The editor → its preview frame (same page, same origin): what is being typed, before it is saved. */
export const LANDING_PREVIEW_MESSAGE = 'sellio-landing-preview'
export const PREVIEW_PARAM = 'apercu'
