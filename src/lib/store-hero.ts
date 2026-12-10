// The boutique hero (stores.hero jsonb, sellio/docs/sql/2026-12-10-store-hero.sql):
// {"mode":"dark"|"light","opacity":0-70,"image_url":string|null}. Same defaults as heroOf in the API
// (sellio/apps/api/src/modules/store-builder/store-builder.ts): a store without the setting (or before the column
// exists) gets a dark layer at 35 % over the first product photo, then the logo. No image at all → the solid hero.
// No imports: tested with `node --test` (tests/store-hero.test.mjs).

export type HeroMode = 'dark' | 'light'
export interface Hero { mode: HeroMode; opacity: number; image_url: string | null }
export const HERO_DEFAULT: Hero = { mode: 'dark', opacity: 35, image_url: null }
export const HERO_MAX_OPACITY = 70

export function heroOf(v: unknown): Hero {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
  const mode: HeroMode = o.mode === 'light' ? 'light' : 'dark'
  const opacity = typeof o.opacity === 'number' && Number.isFinite(o.opacity) ? Math.min(HERO_MAX_OPACITY, Math.max(0, Math.round(o.opacity))) : HERO_DEFAULT.opacity
  const image_url = typeof o.image_url === 'string' && /^https:\/\//i.test(o.image_url) ? o.image_url : null
  return { mode, opacity, image_url }
}

/** The hero's background image: the merchant's choice, else the first product photo, else the logo, else null. */
export function heroImageOf(hero: Hero, products: Array<{ images?: string[] | null }>, logoUrl: string | null | undefined): string | null {
  return hero.image_url || products.find((p) => p.images?.[0])?.images?.[0] || logoUrl || null
}

/**
 * Look of a hero with a background image. `layer`: the merchant's dark / light layer over the whole image.
 * `scrim`: a soft radial patch of the same colour behind the title only, strongest when the merchant's layer is light
 * (0 % → 50 %, fading to nothing at 50 % and above), so the title stays readable on any photo even at 0 %.
 * Title: white on dark, near-black on light, with a soft shadow.
 */
export function heroOverlay(hero: Hero): { layer: string; scrim: string | null; text: string; shadow: string } {
  const a = Math.min(HERO_MAX_OPACITY, Math.max(0, hero.opacity)) / 100
  const rgb = hero.mode === 'light' ? '255, 255, 255' : '0, 0, 0'
  const local = Math.round(Math.max(0, 0.5 - a) * 100) / 100
  const scrim = local > 0
    ? `radial-gradient(ellipse 60% 55% at 50% 50%, rgba(${rgb}, ${local}) 0%, rgba(${rgb}, ${Math.round(local * 60) / 100}) 55%, rgba(${rgb}, 0) 100%)`
    : null
  return hero.mode === 'light'
    ? { layer: `rgba(${rgb}, ${a})`, scrim, text: '#111111', shadow: '0 1px 2px rgba(255,255,255,.9), 0 0 16px rgba(255,255,255,.8)' }
    : { layer: `rgba(${rgb}, ${a})`, scrim, text: '#ffffff', shadow: '0 1px 3px rgba(0,0,0,.8), 0 0 16px rgba(0,0,0,.55)' }
}
