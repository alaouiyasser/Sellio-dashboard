// The 3 store fonts, all from files in ./fonts (lib/store-font-stack.ts explains why the store serves them itself):
// no build depends on Google Fonts. Cairo and Poppins are plain @font-face rules (fonts.css, which says why); Playfair
// Display goes through next/font/local (Fontsource 5.3.1, latin, OFL). Nothing is preloaded: a store uses one of them,
// and the browser downloads only the files the page really uses.
import './fonts.css'
import localFont from 'next/font/local'

const playfair = localFont({
  src: [
    { path: './fonts/playfair-display-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './fonts/playfair-display-latin-700-normal.woff2', weight: '700', style: 'normal' },
  ],
  display: 'swap', preload: false, variable: '--sf-font-playfair', fallback: ['Georgia', 'serif'], adjustFontFallback: 'Times New Roman',
})

/** Classes that define the 3 font variables: put on the store frame. */
export const STORE_FONT_CLASSES = ['sf-fonts', playfair.variable].join(' ')
