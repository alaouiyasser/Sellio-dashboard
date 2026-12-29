// A ready look for each niche (store builder PROFILES id): the theme, palette and font a new store starts with, so a
// merchant who only picks « Parfums » gets a store that already looks like a perfume house. Everything stays editable
// in Apparence. Applied only while the store is being created (an existing store's look is never changed).
// No runtime import: tested with `node --test` (tests/niche-look.test.mjs).

export interface NicheLook { theme: 'impact' | 'essentiel' | 'elegance' | 'conversion'; palette: string; font: string }

export const NICHE_LOOK: Record<string, NicheLook> = {
  streetwear: { theme: 'essentiel', palette: 'or', font: 'Poppins' },
  mode: { theme: 'essentiel', palette: 'rose', font: 'Poppins' },
  modeste: { theme: 'elegance', palette: 'sahara', font: 'Playfair Display' },
  parfums: { theme: 'elegance', palette: 'or', font: 'Playfair Display' },
  beaute: { theme: 'elegance', palette: 'rose', font: 'Poppins' },
  beldi: { theme: 'elegance', palette: 'menthe', font: 'Playfair Display' },
  bijoux: { theme: 'elegance', palette: 'or', font: 'Playfair Display' },
  maison: { theme: 'essentiel', palette: 'sahara', font: 'Poppins' },
  enfants: { theme: 'essentiel', palette: 'ocean', font: 'Poppins' },
  gadgets: { theme: 'essentiel', palette: 'ocean', font: 'Poppins' },
  auto: { theme: 'impact', palette: 'ocean', font: 'Cairo' },
  mono: { theme: 'impact', palette: 'sahara', font: 'Cairo' },
  autre: { theme: 'essentiel', palette: 'ocean', font: 'Poppins' },
}

export const nicheLook = (profile: string | null | undefined): NicheLook => NICHE_LOOK[String(profile ?? '')] ?? NICHE_LOOK.autre
