// Figures that count up from 0 to their value (components/common/CountUp.tsx): Tableau de bord, Bénéfice.
// No imports: tested with `node --test` (tests/count-up.test.mjs).

/** Fast start, long soft landing (easeOutExpo). */
export const easeOutExpo = (t: number) => (t >= 1 ? 1 : t <= 0 ? 0 : 1 - Math.pow(2, -10 * t))

/** Duration grows a little with the size of the jump, between 700 ms and 1.4 s. */
export function countDuration(from: number, to: number): number {
  const d = Math.abs(to - from)
  if (!(d > 0)) return 0
  return Math.round(Math.min(1400, 700 + Math.log10(d + 1) * 160))
}

/** Value shown at time t (0 → 1), rounded to the figure's own decimals so the last frame is exactly the value. */
export function frameValue(from: number, to: number, t: number, decimals = 0): number {
  if (t >= 1) return to
  const v = from + (to - from) * easeOutExpo(t)
  const f = Math.pow(10, decimals)
  return Math.round(v * f) / f
}
