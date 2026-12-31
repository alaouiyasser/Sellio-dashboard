// How the store frames product photos (stores.image_display). Same shape and default as the API
// (sellio/apps/api/src/modules/store-builder/store-builder.ts imageDisplayOf): a store without the setting
// (older API, SQL not run yet) gets the default = the theme's frame with the WHOLE photo shown.
// Uploads are never cropped (lib/store-api.ts compressImage only scales them down): only the display changes.
// No imports: tested with `node --test` (tests/store-photos.test.mjs).

export const IMAGE_SHAPES = ['auto', 'square', 'portrait', 'original'] as const
export type ImageShape = (typeof IMAGE_SHAPES)[number]
/** shape: the frame; fill: false = whole photo (empty space in the store colour), true = photo fills the frame, edges cut. */
export interface ImageDisplay { shape: ImageShape; fill: boolean }
export const IMAGE_DISPLAY_DEFAULT: ImageDisplay = { shape: 'auto', fill: false }

/** Labels of the dashboard choice (French source strings, translated with tx() where shown). */
export const IMAGE_SHAPE_CHOICES: Array<{ id: ImageShape; label: string; hint: string }> = [
  { id: 'auto', label: 'Automatique', hint: 'Le cadre du thème (carré, 4:5 en Élégance)' },
  { id: 'square', label: 'Carré', hint: '1:1, idéal pour les photos carrées' },
  { id: 'portrait', label: 'Portrait', hint: '3:4, idéal pour les vêtements et les flacons' },
  { id: 'original', label: 'Originale', hint: 'La page produit garde les proportions de chaque photo ; les grilles restent alignées' },
]

/** Any stored value → a complete, valid setting. Never throws. */
export function imageDisplayOf(v: unknown): ImageDisplay {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
  return {
    shape: (IMAGE_SHAPES as readonly string[]).includes(o.shape as string) ? (o.shape as ImageShape) : IMAGE_DISPLAY_DEFAULT.shape,
    fill: o.fill === true,
  }
}

/**
 * Where a product photo shows:
 * - card: product cards, the gallery block, the phone preview's product tiles;
 * - main: the big photo of the product page;
 * - thumb: small squares (product page thumbnails, cart, thank-you): always square, so rows stay even.
 */
export type PhotoSpot = 'card' | 'main' | 'thumb'

/**
 * The frame of a product photo: `ratio` (CSS aspect-ratio, undefined = the photo's own proportions) and `fit`
 * (CSS object-fit). Whole photo by default ('contain'); 'cover' only when the merchant asked to fill the frame.
 */
export function photoFrame(display: ImageDisplay, theme: string | null | undefined, spot: PhotoSpot): { ratio: string | undefined; fit: 'contain' | 'cover' } {
  const fit = display.fill ? 'cover' : 'contain'
  if (spot === 'thumb') return { ratio: '1 / 1', fit }
  switch (display.shape) {
    case 'square': return { ratio: '1 / 1', fit }
    case 'portrait': return { ratio: '3 / 4', fit }
    // « Originale »: the product page keeps each photo's own proportions; cards keep one frame so a grid stays even
    // (a tall photo next to a wide one looked untidy, Dec 2026).
    case 'original': return spot === 'card' ? { ratio: themeCardRatio(theme), fit } : { ratio: undefined, fit: 'contain' }
    default: return { ratio: spot === 'card' ? themeCardRatio(theme) : '1 / 1', fit }
  }
}

/** The card frame of a theme: portrait for the fashion-like styles, square otherwise. */
function themeCardRatio(theme: string | null | undefined): string {
  return theme === 'elegance' || theme === 'editorial' || theme === 'naturel' ? '4 / 5' : '1 / 1'
}

/**
 * The whole photo or the frame filled, decided per photo once it has loaded (Dec 2026): a photo whose proportions
 * are close to the frame's (within 18 %) fills it, its edges barely cut, so cards look even; a much taller or wider
 * one is shown whole on the soft background rather than cropped. `fill` (the merchant's « Remplir le cadre ») always fills.
 */
export function smartFit(photo: { w: number; h: number } | null, frameRatio: string | undefined, fill: boolean): 'contain' | 'cover' {
  if (fill) return 'cover'
  if (!photo || !frameRatio || !photo.w || !photo.h) return 'contain'
  const [a, b] = frameRatio.split('/').map((x) => Number(x.trim()))
  if (!a || !b) return 'contain'
  return Math.abs(Math.log((photo.w / photo.h) / (a / b))) <= Math.log(1.18) ? 'cover' : 'contain'
}
