// The 6 store styles of the editor (Dec 2026): each one changes the layout too (header, banner, product cards, category
// tiles, section titles), not only the colours. A style = a theme id (stores.theme) + the palette and font it starts with;
// the merchant can change colours and font afterwards. impact / essentiel stay for the stores that already use them.
// Mirrors THEMES in the API (sellio/apps/api/src/modules/store-builder/store-builder.ts).
// No runtime import: tested with `node --test` (tests/store-styles.test.mjs).

export type StyleId = 'elegance' | 'editorial' | 'vitrine' | 'naturel' | 'tech' | 'conversion'
/** Every theme a store can have (the 6 styles + the 2 older looks). */
export type AnyTheme = StyleId | 'impact' | 'essentiel'
/** The look family that the older parts of the store follow (radius, borders, title case…) for each theme. */
export type ThemeFamily = 'impact' | 'essentiel' | 'elegance'

export interface StyleDef {
  id: StyleId
  /** French label and one-line description (tx() in the dashboard). */
  label: string; hint: string
  /** For which niches it suits best (shown as a small pill). */
  fits: string
  /** Palette id (PALETTES in lib/store-api.ts) and font id (FONTS) the style starts with. */
  palette: string; font: string
}

export const STYLES: StyleDef[] = [
  { id: 'elegance', label: 'Luxe', hint: 'Noir et or, serif, grandes photos', fits: 'Parfums, bijoux', palette: 'or', font: 'Playfair Display' },
  { id: 'editorial', label: 'Éditorial', hint: 'Style magazine, très épuré', fits: 'Mode', palette: 'encre', font: 'Poppins' },
  { id: 'vitrine', label: 'Vitrine', hint: 'Beaucoup de produits, promos visibles', fits: 'Maison, enfants', palette: 'promo', font: 'Poppins' },
  { id: 'naturel', label: 'Naturel', hint: 'Formes douces, tons crème et vert', fits: 'Beldi, beauté', palette: 'nature', font: 'Playfair Display' },
  { id: 'tech', label: 'Tech', hint: 'Sombre et net, pour les gadgets', fits: 'Gadgets, auto', palette: 'neon', font: 'Poppins' },
  { id: 'conversion', label: 'Pub', hint: 'Formulaire ouvert sur la page produit, pour la pub', fits: 'Mono-produit', palette: 'flamme', font: 'Poppins' },
]

const FAMILY: Record<AnyTheme, ThemeFamily> = {
  impact: 'impact', essentiel: 'essentiel', elegance: 'elegance', conversion: 'essentiel',
  editorial: 'essentiel', vitrine: 'impact', naturel: 'essentiel', tech: 'essentiel',
}
const ALL = Object.keys(FAMILY) as AnyTheme[]

/** Any stored theme → a known one (unknown / null → impact, as before). */
export const themeIdOf = (v: unknown): AnyTheme => (ALL.includes(v as AnyTheme) ? (v as AnyTheme) : 'impact')
/** The family of a theme: what the parts that do not know the new styles draw. */
export const familyOf = (v: unknown): ThemeFamily => FAMILY[themeIdOf(v)]
export const styleById = (id: unknown): StyleDef | null => STYLES.find((s) => s.id === id) ?? null
/** The style card to show as chosen for a store's theme (impact → Vitrine, essentiel → Éditorial: the nearest). */
export const styleOfTheme = (v: unknown): StyleId => {
  const t = themeIdOf(v)
  return t === 'impact' ? 'vitrine' : t === 'essentiel' ? 'editorial' : t
}
