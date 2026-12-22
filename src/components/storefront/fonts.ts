// The 3 store fonts, self-hosted by next/font (lib/store-font-stack.ts explains why). preload: false: a store uses
// one of them, so none is preloaded; the browser downloads only the files of the font the page really uses.
// Same weights as the former Google Fonts stylesheet (Cairo 400/700/800, Poppins 400/600/800, Playfair 400/700).
// Playfair Display comes from files in ./fonts (Fontsource 5.3.1, latin, OFL): next/font/google's Playfair stopped
// building on Vercel (« next/font/google queries have exactly one entry »), so it no longer depends on Google at build.
import { Cairo, Poppins } from 'next/font/google'
import localFont from 'next/font/local'

const cairo = Cairo({ subsets: ['arabic', 'latin'], weight: ['400', '700', '800'], display: 'swap', preload: false, variable: '--sf-font-cairo' })
const poppins = Poppins({ subsets: ['latin'], weight: ['400', '600', '800'], display: 'swap', preload: false, variable: '--sf-font-poppins' })
const playfair = localFont({
  src: [
    { path: './fonts/playfair-display-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './fonts/playfair-display-latin-700-normal.woff2', weight: '700', style: 'normal' },
  ],
  display: 'swap', preload: false, variable: '--sf-font-playfair', fallback: ['Georgia', 'serif'], adjustFontFallback: 'Times New Roman',
})

/** Classes that define the 3 font variables: put on the store frame. */
export const STORE_FONT_CLASSES = [cairo.variable, poppins.variable, playfair.variable].join(' ')
