// The Sellio logo in depth, without any 3D library: the real wordmark and its gear drawn as thin slices, one behind the
// other. The browser moves the slices as layers (transform only), so it stays light on a phone.
import { WORDMARK_GEAR, WORDMARK_GEAR_HOLE, WORDMARK_LETTERS, WORDMARK_VIEWBOX } from '@/components/layout/wordmark-paths'

const { w, h } = WORDMARK_VIEWBOX
const { cx, cy, r } = WORDMARK_GEAR_HOLE
/** Half of the square drawn around the gear, in units of the logo. */
const HALF = 46
const slices = (n: number) => Array.from({ length: n }, (_, i) => n - 1 - i)
/** How many times larger than shown the slices of the logo are drawn: the camera goes through the gear. */
const FINE = { gear: 7, letters: 2 }
const fine = (z: number, times: number) => ({ width: `${times * 100}%`, height: `${times * 100}%`, transform: `translateZ(${z.toFixed(1)}px) scale(${1 / times})` })
/** From the edge in shadow to the edge in light. */
const mix = (a: number[], b: number[], p: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i]! - v) * p)).join(',')})`

/** `solid`: the gear of the last card, full, with what it carries drawn on its face. */
export function Gear3D({ solid, children }: { solid?: boolean; children?: React.ReactNode }) {
  const n = solid ? 12 : 8
  return (
    <div className="g3" aria-hidden>
      {slices(n).map((i) => (
        <svg key={i} viewBox={`${cx - HALF} ${cy - HALF} ${2 * HALF} ${2 * HALF}`} style={fine(-i * (solid ? 1.3 : 0.9), solid ? 1 : FINE.gear)}>
          {i === 0 && <defs><linearGradient id={solid ? 'g3-face' : 'g3-ring'} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFF0A3" /><stop offset=".45" stopColor="#FFDE59" /><stop offset="1" stopColor="#F2C12E" /></linearGradient></defs>}
          <g fill={solid ? (i ? mix([148, 104, 8], [222, 172, 40], 1 - i / n) : 'url(#g3-face)') : 'none'} stroke={i ? mix([140, 98, 6], [226, 178, 48], 1 - i / n) : `url(#${solid ? 'g3-face' : 'g3-ring'})`} strokeWidth={solid ? 3 : 7} strokeLinejoin="round">
            <path d={WORDMARK_GEAR} />{!solid && <circle cx={cx} cy={cy} r={r} />}
          </g>
          {i === 0 && children}
        </svg>
      ))}
    </div>
  )
}

export function Logo3D() {
  const n = 7
  return (
    <div role="img" aria-label="Sellio" className="l3">
      <div className="l3-letters">
        {slices(n).map((i) => (
          <svg key={i} viewBox={`0 0 ${w} ${h}`} style={fine(-i * 1.9, FINE.letters)} aria-hidden>
            {i === 0 && (
              <defs>
                <linearGradient id="l3-face" x1="0" y1="0" x2="0" y2="1"><stop offset=".35" stopColor="#fff" /><stop offset="1" stopColor="#D9D5FF" /></linearGradient>
                <linearGradient id="l3-glint"><stop offset="0" stopColor="#FFDE59" stopOpacity="0" /><stop offset=".5" stopColor="#FFDE59" stopOpacity=".95" /><stop offset="1" stopColor="#FFDE59" stopOpacity="0" /></linearGradient>
                <clipPath id="l3-clip"><path d={WORDMARK_LETTERS} /></clipPath>
              </defs>
            )}
            <path d={WORDMARK_LETTERS} fill={i ? mix([44, 26, 168], [132, 118, 240], 1 - i / n) : 'url(#l3-face)'} />
            {i === 0 && <g clipPath="url(#l3-clip)"><rect className="l3-glint" x="-260" y="0" width="190" height={h} fill="url(#l3-glint)" /></g>}
          </svg>
        ))}
      </div>
      <div className="l3-gear" style={{ left: `${((cx - HALF) / w) * 100}%`, top: `${((cy - HALF) / h) * 100}%`, width: `${((2 * HALF) / w) * 100}%` }}>
        <i className="l3-flash" />
        <div className="l3-turn"><Gear3D /></div>
      </div>
    </div>
  )
}

/** The hole of the gear, as a share of the gear's own square. */
export const GEAR_HOLE = r / (2 * HALF)
