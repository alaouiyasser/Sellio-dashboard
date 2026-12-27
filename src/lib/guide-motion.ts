// Motion of the first-visit guide (founder, 27 Dec 2026: « cinématique, smooth, comme des 3D motions »).
// Everything that moves is a critically damped spring: it leaves softly, lands softly, never bounces, and a new goal in
// the middle of a move bends it without a jump (a merchant tapping « Suivant » fast is never held back).
// Pure (tests/guide.test.mjs); drawn by components/guide/stage.ts.

/** A value and its speed (per second). */
export interface Spring { x: number; v: number }
export const spring = (x: number): Spring => ({ x, v: 0 })

/** `dt` seconds later, on its way to `goal`. Exact solution: the same path at 30, 60 or 120 images per second. */
export function step(s: Spring, goal: number, speed: number, dt: number): void {
  const d = s.x - goal, k = s.v + speed * d, e = Math.exp(-speed * dt)
  s.x = goal + (d + k * dt) * e
  s.v = (s.v - speed * k * dt) * e
}
export const landed = (s: Spring, goal: number, near: number) => Math.abs(s.x - goal) < near && Math.abs(s.v) < near * 12
export function land(s: Spring, goal: number): void { s.x = goal; s.v = 0 }

/** Speeds (1/s): the light leads, the message follows a little later. About 0.55 s and 0.65 s from one place to the next. */
export const SPEED = { light: 12, card: 10, camera: 9.5, scroll: 11, veil: 14 } as const

/** Where the page stands in depth: scale, tilt (degrees). */
export interface Pose { s: number; rx: number; ry: number }
export const FLAT: Pose = { s: 1, rx: 0, ry: 0 }
/** Between two places the page leans back; behind the open menu it stays back; at rest it is flat and sharp. */
export function pose(moving: boolean, menu: boolean, dir: 1 | -1): Pose {
  if (menu) return { s: 0.94, rx: 1.5, ry: 5 * dir }
  return moving ? { s: 0.925, rx: 4.5, ry: -3 * dir } : FLAT
}

export const easeInOut = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2)
export const easeOut = (p: number) => 1 - (1 - p) ** 3
export const clamp01 = (p: number) => Math.min(1, Math.max(0, p))

/** Through the gear of the logo: how much closer the camera is at `p` (0 to 1), up to `far` times. */
export const dive = (p: number, far: number) => Math.exp(Math.log(far) * easeInOut(clamp01(p)))

/** Pixels per second of the light that runs around the frame (same rhythm as the loading bar of the dashboard). */
export const RUN = 430
