// A colour dot, shared by the public store and the store builder. 1 colour, or 2-3 diagonal
// segments for a multi-colour value; null = neutral dot (with « ? » when `unknownMark`).
// The edge stays visible whatever the background: a swatch close to the page colour (white /
// écru on white, black on a dark theme) gets a stronger border (Lot 0a contrast helpers).
import type { CSSProperties } from 'react'
import { contrastRatio, onColor } from '@/lib/store-contrast'
import { swatchBackground } from '@/lib/store-colors'

const NEUTRAL = '#e5e7eb'

/** Border of a swatch drawn on `bg`: subtle, or stronger when a segment nearly matches the page. */
export function swatchBorder(colors: string[] | null, bg = '#ffffff'): string {
  const list = colors?.length ? colors : [NEUTRAL]
  const close = list.some((c) => contrastRatio(c, bg) < 1.35)
  const ink = onColor(bg) === '#ffffff' ? '255,255,255' : '0,0,0'
  return `1px solid rgba(${ink},${close ? 0.38 : 0.16})`
}

export default function Swatch({ colors, size = 16, bg, unknownMark = false, style }: {
  colors: string[] | null; size?: number; bg?: string; unknownMark?: boolean; style?: CSSProperties
}) {
  return (
    <span aria-hidden style={{
      width: size, height: size, borderRadius: 999, flexShrink: 0, display: 'inline-grid', placeItems: 'center', boxSizing: 'border-box',
      background: colors?.length ? swatchBackground(colors) : NEUTRAL, border: swatchBorder(colors, bg),
      color: '#4b5563', fontSize: Math.max(9, Math.round(size * 0.6)), fontWeight: 700, lineHeight: 1, ...style,
    }}>{!colors?.length && unknownMark ? '?' : null}</span>
  )
}
