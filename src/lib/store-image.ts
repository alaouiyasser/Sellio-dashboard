// Store speed (Dec 2026): which file of a store image the browser downloads.
// The API (sellio/apps/api/src/modules/store-builder/image-variants.ts) stores WebP copies next to every image of the
// store-images bucket: `<url>.w400.webp`, `<url>.w800.webp`, `<url>.w1200.webp`. The store gives the browser that list
// (srcset) and the width the photo takes on screen (sizes), so a phone on 4G downloads a 400 or 800 px WebP instead
// of the full upload. A copy may be missing (image uploaded before copies existed, not yet backfilled): StoreImg
// (components/storefront/StoreImg.tsx) then shows the original.
// No imports: tested with `node --test` (tests/store-image.test.mjs).

export const VARIANT_WIDTHS = [400, 800, 1200] as const

const BUCKET_PATH = '/storage/v1/object/public/store-images/'
const VARIANT_RE = /\.w\d+\.webp$/i

/** The srcset of an image of the store-images bucket; null for any other image (kept as is). */
export function variantSrcSet(url: string | null | undefined): string | null {
  const u = String(url ?? '')
  if (!/^https?:\/\//i.test(u) || !u.includes(BUCKET_PATH) || /[?#\s,]/.test(u) || VARIANT_RE.test(u)) return null
  return VARIANT_WIDTHS.map((w) => `${u}.w${w}.webp ${w}w`).join(', ')
}

/** Where a photo sits on the page (lib/store-photos.ts PhotoSpot), plus category banners and the hero. */
export type ImageSpot = 'main' | 'card' | 'thumb' | 'banner' | 'hero'

/**
 * The width a photo takes on screen, for the browser's choice in the srcset. Matches the store's CSS
 * (components/storefront/kit.tsx StoreStyles: page at most 1180 px, product grid 2 columns then 3 or 4 from 720 px,
 * product page 2 columns from 880 px). Slightly generous on purpose: a copy a bit too big beats a blurry one.
 */
export function imageSizes(spot: ImageSpot): string {
  switch (spot) {
    // Desktop: the photo column is about 600 px. The full-screen viewer (Lightbox) loads the original for the zoom.
    case 'main': return '(min-width: 880px) 640px, 100vw'
    case 'card': return '(min-width: 1180px) 300px, (min-width: 720px) 34vw, 50vw'
    case 'thumb': return '80px'
    case 'banner': return '(min-width: 720px) 50vw, 100vw'
    case 'hero': return '100vw'
  }
}
