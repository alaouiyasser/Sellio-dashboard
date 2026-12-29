// A ready look for each niche (store builder PROFILES id): the theme, palette and font a new store starts with, so a
// merchant who only picks « Parfums » gets a store that already looks like a perfume house. Everything stays editable
// in Apparence. Applied only while the store is being created (an existing store's look is never changed).
// No runtime import: tested with `node --test` (tests/niche-look.test.mjs).

export interface NicheLook { theme: 'elegance' | 'editorial' | 'vitrine' | 'naturel' | 'tech' | 'conversion'; palette: string; font: string }

export const NICHE_LOOK: Record<string, NicheLook> = {
  // Dec 2026: each niche starts on one of the 6 styles (lib/store-styles.ts), with that style's palette and font.
  streetwear: { theme: 'editorial', palette: 'encre', font: 'Poppins' },
  mode: { theme: 'editorial', palette: 'encre', font: 'Poppins' },
  modeste: { theme: 'elegance', palette: 'sahara', font: 'Playfair Display' },
  parfums: { theme: 'elegance', palette: 'or', font: 'Playfair Display' },
  beaute: { theme: 'naturel', palette: 'rose', font: 'Playfair Display' },
  beldi: { theme: 'naturel', palette: 'nature', font: 'Playfair Display' },
  bijoux: { theme: 'elegance', palette: 'or', font: 'Playfair Display' },
  maison: { theme: 'vitrine', palette: 'sahara', font: 'Poppins' },
  enfants: { theme: 'vitrine', palette: 'ocean', font: 'Poppins' },
  gadgets: { theme: 'tech', palette: 'neon', font: 'Poppins' },
  auto: { theme: 'tech', palette: 'neon', font: 'Poppins' },
  mono: { theme: 'conversion', palette: 'flamme', font: 'Poppins' },
  autre: { theme: 'vitrine', palette: 'ocean', font: 'Poppins' },
}

export const nicheLook = (profile: string | null | undefined): NicheLook => NICHE_LOOK[String(profile ?? '')] ?? NICHE_LOOK.autre
