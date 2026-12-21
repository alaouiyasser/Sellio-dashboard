// Store animations (stores.motion, phase 3 Dec 2026): how a store's blocks appear while the buyer scrolls.
// Pure: the presets, the CSS of the chosen one (components/storefront/kit.tsx StoreStyles) and the dashboard's demo
// (components/store/MotionPicker.tsx) come from the same numbers, so the preview shows exactly what the store does.
// Rules: only transform and opacity move; what is on screen when the page opens never waits (StoreMotion hides only
// blocks below the fold); the buyer's « reduce motion » setting always wins (CSS and script).
// API side: sellio/apps/api/src/modules/store-builder/store-builder.ts MOTIONS / motionOf.

export type Motion = 'aucune' | 'douce' | 'fluide' | 'dynamique' | 'elegante'
export const MOTION_DEFAULT: Motion = 'douce'

export interface MotionPreset {
  /** distance the block rises from, px */
  y: number
  /** scale it grows from (1 = none) */
  scale: number
  /** duration, ms */
  dur: number
  /** CSS easing */
  ease: string
  /** delay between blocks that appear together, ms (5 at most share a wave) */
  step: number
  /** lift of a product card under the mouse, px (0 = none) */
  lift: number
}

export const MOTIONS: Array<{ id: Motion; label: string; hint: string }> = [
  { id: 'aucune', label: 'Aucune', hint: 'Rien ne bouge, la page s’affiche telle quelle' },
  { id: 'douce', label: 'Douce', hint: 'Les blocs apparaissent en douceur, discret et rapide' },
  { id: 'fluide', label: 'Fluide', hint: 'Les blocs glissent vers le haut, un par un' },
  { id: 'dynamique', label: 'Dynamique', hint: 'Plus vif, avec un léger rebond' },
  { id: 'elegante', label: 'Élégante', hint: 'Un fondu lent et calme, pour le haut de gamme' },
]

const EASE = 'cubic-bezier(.2,.8,.2,1)'
export const MOTION_PRESETS: Record<Exclude<Motion, 'aucune'>, MotionPreset> = {
  douce: { y: 14, scale: 1, dur: 550, ease: EASE, step: 60, lift: 2 },
  fluide: { y: 28, scale: 1, dur: 750, ease: EASE, step: 90, lift: 4 },
  dynamique: { y: 22, scale: 0.96, dur: 480, ease: 'cubic-bezier(.34,1.45,.64,1)', step: 55, lift: 4 },
  elegante: { y: 8, scale: 1, dur: 1000, ease: 'cubic-bezier(.25,.1,.25,1)', step: 130, lift: 0 },
}

/** Any stored value (missing, null, junk) → a valid animation, « douce » by default (same rule as the API). */
export const motionOf = (v: unknown): Motion => (MOTIONS.some((m) => m.id === v) ? (v as Motion) : MOTION_DEFAULT)

/** The preset of an animation, null for « aucune ». */
export const presetOf = (m: Motion): MotionPreset | null => (m === 'aucune' ? null : MOTION_PRESETS[m])

/** The hidden starting point of a block: « translateY(14px) » / « translateY(22px) scale(0.96) ». */
export const fromTransform = (p: MotionPreset): string => `translateY(${p.y}px)${p.scale !== 1 ? ` scale(${p.scale})` : ''}`

/**
 * CSS of the store's animation, inside StoreStyles. `.sf-rv`: a block StoreMotion hid (below the fold), `.sf-in`: it
 * came into view; `--sf-i`: its place in its wave. `.sf-card`: product cards (lift under the mouse). '' for « aucune ».
 */
export function motionCss(m: Motion): string {
  const p = presetOf(m)
  if (!p) return ''
  return `@media (prefers-reduced-motion: no-preference) {
  .sf-rv { opacity: 0; transform: ${fromTransform(p)}; }
  .sf-rv.sf-in { opacity: 1; transform: none; transition: opacity ${p.dur}ms ${p.ease}, transform ${p.dur}ms ${p.ease}; transition-delay: calc(var(--sf-i, 0) * ${p.step}ms); }
${p.lift ? `  @media (hover: hover) { .sf-card { transition: transform .25s ${EASE}; } .sf-card:hover { transform: translateY(-${p.lift}px); } }\n` : ''}}`
}
