// Star rating (SVG, no emoji). Partial stars by clipping: 4,5 shows four and a half.
import { useId } from 'react'
import { fmtRatingIn, st, type StoreLang } from '@/lib/store-i18n'

const PATH = 'M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.2 6.6L12 17.4l-5.8 3.2 1.2-6.6-4.9-4.6 6.6-.8z'
export const STAR_COLOR = '#f59e0b'

/** `label`: the accessible name ('' = decorative); default « 4,5 sur 5 » in `lang` (the buyer's language). */
export default function Stars({ value, size = 16, color = STAR_COLOR, empty = '#d4d4d8', label, lang = 'fr' }: {
  value: number; size?: number; color?: string; empty?: string; label?: string; lang?: StoreLang
}) {
  const id = useId().replace(/:/g, '')
  const v = Math.max(0, Math.min(5, Number(value) || 0))
  return (
    <span {...(label === '' ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label ?? st(lang, '{0} sur 5', [fmtRatingIn(lang, v)]) })} style={{ display: 'inline-flex', gap: 1, lineHeight: 0, verticalAlign: 'middle' }}>
      {[0, 1, 2, 3, 4].map((i) => {
        const fill = Math.max(0, Math.min(1, v - i))
        return (
          <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
            <defs><clipPath id={`${id}-${i}`}><rect x="0" y="0" width={24 * fill} height="24" /></clipPath></defs>
            <path d={PATH} fill={empty} />
            {fill > 0 && <path d={PATH} fill={color} clipPath={`url(#${id}-${i})`} />}
          </svg>
        )
      })}
    </span>
  )
}
