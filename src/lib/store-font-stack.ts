// The store's font, served by the store itself (next/font, components/storefront/fonts.ts) instead of a Google Fonts
// stylesheet: no extra server to reach before the page can show (it cost about 0.7 s on 4G) and only the font the
// store uses is downloaded. Each family is a CSS variable set on the store frame (StoreShell); the merchant's choice
// (stores.font: Cairo, Poppins, Playfair Display) picks one. Arabic text always gets Cairo after the store's font.
// No imports: tested with `node --test` (tests/store-font-stack.test.mjs).

export const STORE_FONT_VARS: Record<string, { cssVar: string; generic: 'sans-serif' | 'serif' }> = {
  Cairo: { cssVar: '--sf-font-cairo', generic: 'sans-serif' },
  Poppins: { cssVar: '--sf-font-poppins', generic: 'sans-serif' },
  'Playfair Display': { cssVar: '--sf-font-playfair', generic: 'serif' },
}

/** font-family of the store frame. Unknown or empty font → Cairo (the first choice, as fontCss in lib/store-api.ts). */
export function storeFontStack(font: string | null | undefined, lang: string): string {
  const f = STORE_FONT_VARS[String(font ?? '')] ?? STORE_FONT_VARS.Cairo!
  const main = `var(${f.cssVar})`
  const generic = f.generic === 'serif' ? 'Georgia, serif' : 'system-ui, sans-serif'
  if (lang !== 'ar') return `${main}, ${generic}`
  const arabic = f.cssVar === '--sf-font-cairo' ? [] : ['var(--sf-font-cairo)']
  return [main, ...arabic, "'Noto Sans Arabic'", "'Segoe UI'", 'Tahoma', generic].join(', ')
}
