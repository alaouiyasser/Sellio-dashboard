'use client'
// Ma boutique → Apparence → « Animation »: the five choices of lib/store-motion.ts, each with a small live demo drawn
// from the same numbers as the store (three cards appearing one after the other). The demo plays when a choice is
// picked, and on hover with a mouse; « Revoir » plays the chosen one again. Nothing moves with « reduce motion ».
import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { tx } from '@/lib/i18n'
import { MOTION_PRESETS, MOTIONS, fromTransform, presetOf, type Motion } from '@/lib/store-motion'
import { choice, label, muted } from './ui'

/** The demo's keyframes, one per animation, from the store's presets (the rise at 60 % of the store's: a small box). */
const DEMO_CSS = Object.entries(MOTION_PRESETS).map(([id, p]) =>
  `@keyframes sfm-${id} { from { opacity: 0; transform: ${fromTransform({ ...p, y: Math.round(p.y * 0.6) })}; } to { opacity: 1; transform: none; } }`,
).join('\n') + '\n@media (prefers-reduced-motion: reduce) { .sfm-demo > * { animation: none !important; } }'

function Demo({ motion, play }: { motion: Motion; play: number }) {
  const p = presetOf(motion)
  return (
    <div key={play} className="sfm-demo" aria-hidden style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, height: 54, alignItems: 'end' }}>
      {[0, 1, 2].map((i) => (
        <div key={i} style={{
          height: 44, borderRadius: 6, background: i === 1 ? 'var(--brand)' : 'var(--border)', opacity: i === 1 ? 0.8 : 1,
          animation: p ? `sfm-${motion} ${p.dur}ms ${p.ease} ${i * p.step}ms both` : 'none',
        }} />
      ))}
    </div>
  )
}

export default function MotionPicker({ value, onChange }: { value: Motion; onChange: (m: Motion) => void }) {
  // A new number replays a demo (its cards are drawn again).
  const [plays, setPlays] = useState<Record<string, number>>({})
  const replay = (m: Motion) => setPlays((x) => ({ ...x, [m]: (x[m] ?? 0) + 1 }))
  return (
    <div style={{ marginTop: 16 }}>
      <style>{DEMO_CSS}</style>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <span style={label}>{tx('Animation')}</span>
        {value !== 'aucune' && (
          <button type="button" onClick={() => replay(value)} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--brand)', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4, font: 'inherit' }}>
            <RotateCcw size={12} /> {tx('Revoir')}
          </button>
        )}
      </div>
      <p style={{ ...muted, fontSize: 12, margin: '0 0 8px' }}>{tx('Comment les blocs apparaissent quand le client fait défiler la page. Le haut de la page s’affiche toujours tout de suite.')}</p>
      <div role="radiogroup" aria-label={tx('Animation')} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
        {MOTIONS.map((m) => {
          const on = value === m.id
          return (
            <button key={m.id} type="button" role="radio" aria-checked={on} onClick={() => { onChange(m.id); replay(m.id) }} onMouseEnter={() => replay(m.id)}
              style={{ ...choice(on), padding: 10, display: 'flex', flexDirection: 'column', gap: 6, textAlign: 'start' }}>
              <Demo motion={m.id} play={plays[m.id] ?? 0} />
              <div style={{ fontWeight: 700, fontSize: 13 }}>{tx(m.label)}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{tx(m.hint)}</div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
