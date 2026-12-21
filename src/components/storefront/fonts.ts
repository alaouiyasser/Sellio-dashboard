// The 3 store fonts, self-hosted by next/font (lib/store-font-stack.ts explains why). preload: false: a store uses
// one of them, so none is preloaded; the browser downloads only the files of the font the page really uses.
// Same weights as the former Google Fonts stylesheet (Cairo 400/700/800, Poppins 400/600/800, Playfair 400/700).
import { Cairo, Playfair_Display, Poppins } from 'next/font/google'

const cairo = Cairo({ subsets: ['arabic', 'latin'], weight: ['400', '700', '800'], display: 'swap', preload: false, variable: '--sf-font-cairo' })
const poppins = Poppins({ subsets: ['latin'], weight: ['400', '600', '800'], display: 'swap', preload: false, variable: '--sf-font-poppins' })
const playfair = Playfair_Display({ subsets: ['latin'], weight: ['400', '700'], display: 'swap', preload: false, variable: '--sf-font-playfair' })

/** Classes that define the 3 font variables: put on the store frame. */
export const STORE_FONT_CLASSES = [cairo.variable, poppins.variable, playfair.variable].join(' ')
