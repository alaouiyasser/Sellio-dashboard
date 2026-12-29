// Which photo files the dashboard takes (Dec 2026). No runtime import: tests/image-file.test.mjs reads it.
//
// Every <input type="file"> for a photo uses IMAGE_ACCEPT. The browser then lets the merchant pick any picture
// (JPEG, PNG, WebP, AVIF, GIF, HEIC from an iPhone…); compressImage (store-api.ts) redraws it as WebP or JPEG
// ≤ 1 MB, the formats the API stores. HEIC, which Chrome and Firefox cannot draw, is converted in the browser first.

/** image/* plus the extensions some systems give no image type to (macOS reports HEIC / AVIF without one at times). */
export const IMAGE_ACCEPT = 'image/*,.jpg,.jpeg,.jfif,.png,.webp,.avif,.gif,.heic,.heif,.bmp'

/** A photo bigger than this is refused before reading it (a phone photo is 2 to 8 MB). */
export const IMAGE_INPUT_MAX_BYTES = 30 * 1024 * 1024

const PHOTO_EXT = /\.(jpe?g|jfif|png|webp|avif|gif|heic|heif|bmp|tiff?)$/i

/** The file is a picture by its type or, when the system gave none, by its name. */
export function isPhotoFile(f: { type: string; name: string }): boolean {
  return /^image\//i.test(f.type) || PHOTO_EXT.test(f.name)
}

const HEIC_BRANDS = ['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx']

/**
 * The first bytes are an HEIC / HEIF file (ISO box "ftyp" with an HEVC brand), whatever its name says.
 * AVIF ("avif" / "avis") is not HEIC: browsers draw it themselves.
 */
export function isHeicBytes(head: Uint8Array): boolean {
  if (head.length < 12) return false
  const ascii = (a: number, b: number) => String.fromCharCode(...head.subarray(a, b))
  if (ascii(4, 8) !== 'ftyp') return false
  const major = ascii(8, 12).toLowerCase()
  if (major === 'avif' || major === 'avis') return false
  if (HEIC_BRANDS.includes(major)) return true
  // mif1 / msf1 (any HEIF) as major brand: the compatible brands say whether it is HEVC (HEIC) or AV1 (AVIF).
  const size = Math.min(head.length, (head[0] << 24 | head[1] << 16 | head[2] << 8 | head[3]) >>> 0 || head.length)
  for (let i = 16; i + 4 <= size; i += 4) {
    const b = ascii(i, i + 4).toLowerCase()
    if (b === 'avif' || b === 'avis') return false
    if (HEIC_BRANDS.includes(b)) return true
  }
  return false
}

export function isHeicName(f: { type: string; name: string }): boolean {
  return /^image\/hei[cf](-sequence)?$/i.test(f.type) || /\.hei[cf]$/i.test(f.name)
}
