import { WORDMARK_CAP, WORDMARK_GEAR, WORDMARK_GEAR_HOLE, WORDMARK_GOLD, WORDMARK_LETTERS, WORDMARK_VIEWBOX } from './wordmark-paths'

/**
 * The SELLIO logo, the same as the real one: rounded bold letters traced from the logo, with the gold gear
 * above the I. Letters are Sellio blue (#1800AD) on the light theme and white on the dark theme
 * (`.sellio-wordmark` in globals.css), or white when `onBrand` (on a blue background).
 * `size` keeps the old meaning: about the font size, so the letters stand ~0.72 × size tall.
 */
export default function Wordmark({ size = 18, onBrand = false }: { size?: number; onBrand?: boolean }) {
  const { w, h } = WORDMARK_VIEWBOX
  const height = Math.round(((size * 0.72) / WORDMARK_CAP) * h * 10) / 10
  const width = Math.round(((height * w) / h) * 10) / 10
  // The gear is a thin outline: keep its line at least ~0.75 px wide at small sizes so it stays visible.
  const stroke = Math.max(3.8, 0.75 / (height / h))
  return (
    <svg
      role="img" aria-label="Sellio" viewBox={`0 0 ${w} ${h}`} width={width} height={height}
      className={onBrand ? 'sellio-wordmark sellio-wordmark-on-brand' : 'sellio-wordmark'}
      style={{ display: 'block', flexShrink: 0, overflow: 'visible' }}
    >
      <path d={WORDMARK_LETTERS} fill="currentColor" />
      <g fill="none" stroke={WORDMARK_GOLD} strokeWidth={stroke} strokeLinejoin="round">
        <path d={WORDMARK_GEAR} />
        <circle cx={WORDMARK_GEAR_HOLE.cx} cy={WORDMARK_GEAR_HOLE.cy} r={WORDMARK_GEAR_HOLE.r} />
      </g>
    </svg>
  )
}
