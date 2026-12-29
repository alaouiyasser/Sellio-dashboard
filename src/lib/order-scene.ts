// The scene played when a buyer presses « Commander » (components/storefront/OrderCelebration.tsx), chosen from what
// the store sells (stores.profile). No runtime import: tested with `node --test` (tests/order-scene.test.mjs).

export type SceneKind = 'spray' | 'bag' | 'jewel' | 'glow' | 'box'
export type SceneItem = 'tshirt' | 'abaya' | 'baby' | 'phone' | 'gear' | 'vase' | 'parcel'
export interface Particle { dx: number; dy: number; r: number; delay: number }
export interface Scene { kind: SceneKind; item: SceneItem; particles: Particle[]; drop: boolean }

/** Niche (store builder PROFILES id) → scene. Anything unknown: the parcel that leaves in the van. */
const BY_NICHE: Record<string, { kind: SceneKind; item: SceneItem }> = {
  parfums: { kind: 'spray', item: 'parcel' },
  streetwear: { kind: 'bag', item: 'tshirt' },
  mode: { kind: 'bag', item: 'tshirt' },
  modeste: { kind: 'bag', item: 'abaya' },
  enfants: { kind: 'bag', item: 'baby' },
  bijoux: { kind: 'jewel', item: 'parcel' },
  beaute: { kind: 'glow', item: 'parcel' },
  beldi: { kind: 'glow', item: 'parcel' },
  gadgets: { kind: 'box', item: 'phone' },
  auto: { kind: 'box', item: 'gear' },
  maison: { kind: 'box', item: 'vase' },
}

/** The mist of a spray (fanning out from the nozzle) or the bubbles of a jar: fixed numbers, same on every visit. */
function particles(kind: SceneKind): Particle[] {
  if (kind === 'spray') return Array.from({ length: 22 }, (_, i) => {
    const a = (-34 + (i % 11) * 5) * (Math.PI / 180)
    const d = 70 + (i % 4) * 40
    return { dx: Math.round(Math.cos(a) * d), dy: Math.round(Math.sin(a) * d), r: 3 + (i % 5), delay: 200 + i * 28 }
  })
  if (kind === 'glow') return Array.from({ length: 9 }, (_, i) => ({ dx: (i - 4) * 14, dy: -60 - (i % 3) * 22, r: 4 + (i % 3) * 2, delay: 350 + i * 70 }))
  return []
}

export function sceneOf(profile: string | null | undefined): Scene {
  const s = BY_NICHE[String(profile ?? '')] ?? { kind: 'box' as const, item: 'parcel' as const }
  return { ...s, particles: particles(s.kind), drop: profile === 'beldi' }
}

/** How long the scene plays before the thank-you page (ms). The order's own wait is not added: they overlap. */
export const SCENE_MS = 1900

/** sections.order_animation: on unless the merchant turned it off (false). */
export const orderAnimationOn = (sections: Record<string, boolean> | null | undefined) => sections?.order_animation !== false
