'use client'
// « Choisissez le style de votre boutique »: the 6 styles of lib/store-styles.ts, each drawn as a small store page in its
// own layout and palette (with the merchant's own photos when there are some), so the difference shows before choosing.
import type { CSSProperties, ReactNode } from 'react'
import { Check, ImageIcon, Menu, ShoppingBag } from 'lucide-react'
import { PALETTES, type Colors } from '@/lib/store-api'
import { STYLES, type StyleId } from '@/lib/store-styles'
import { tx } from '@/lib/i18n'

const paletteOf = (id: string): Colors => (PALETTES.find((p) => p.id === id) ?? PALETTES[0]).colors

export default function StylePicker({ value, photos, name, onPick, compact }: {
  value: StyleId | null
  /** The merchant's product photos (first ones), shown in the thumbnails; none = drawn shapes. */
  photos: string[]
  name: string
  onPick: (id: StyleId) => void
  /** Narrow panel (editor's side panel): 2 per row, smaller thumbnails. */
  compact?: boolean
}) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: compact ? 'repeat(2, minmax(0, 1fr))' : 'repeat(auto-fill, minmax(260px, 1fr))', gap: compact ? 10 : 16 }}>
      {STYLES.map((s) => {
        const on = value === s.id
        return (
          <button key={s.id} type="button" onClick={() => onPick(s.id)} aria-pressed={on}
            style={{
              textAlign: 'start', padding: 0, cursor: 'pointer', font: 'inherit', color: 'var(--text)', background: 'var(--surface, #fff)', borderRadius: 14, overflow: 'hidden',
              border: on ? '2px solid var(--brand)' : '1px solid var(--border)', boxShadow: on ? '0 0 0 4px color-mix(in srgb, var(--brand) 18%, transparent)' : '0 1px 2px rgba(0,0,0,.04)',
            }}>
            <div style={{ height: compact ? 120 : 200, overflow: 'hidden', position: 'relative' }}>
              <Thumb id={s.id} c={paletteOf(s.palette)} photos={photos} name={name} small={!!compact} />
              {on && <span style={{ position: 'absolute', top: 8, insetInlineEnd: 8, width: 24, height: 24, borderRadius: 999, background: 'var(--brand)', color: '#fff', display: 'grid', placeItems: 'center' }}><Check size={15} strokeWidth={3} /></span>}
            </div>
            <div style={{ padding: compact ? '8px 10px' : '12px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: compact ? 13 : 15 }}>{tx(s.label)}</div>
                {!compact && <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{tx(s.hint)}</div>}
              </div>
              {!compact && <span style={{ fontSize: 11.5, padding: '3px 8px', borderRadius: 999, background: 'var(--bg)', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{tx(s.fits)}</span>}
            </div>
          </button>
        )
      })}
    </div>
  )
}

/** A photo of the merchant, else a soft block with an image mark. */
function Pic({ src, style }: { src?: string; style: CSSProperties }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (src) return <img src={src} alt="" style={{ objectFit: 'cover', display: 'block', ...style }} />
  return <div aria-hidden style={{ display: 'grid', placeItems: 'center', background: 'rgba(127,127,127,.18)', color: 'rgba(127,127,127,.7)', ...style }}><ImageIcon size={18} /></div>
}

/** The small page of each style (layout, palette and type of the style: what really changes on the store). */
function Thumb({ id, c, photos, name, small }: { id: StyleId; c: Colors; photos: string[]; name: string; small: boolean }) {
  const p = (i: number) => photos[i % Math.max(1, photos.length)]
  const k = small ? 0.62 : 1
  const z = (n: number) => Math.round(n * k)
  const serif = "'Playfair Display', Georgia, serif"
  const bar = (children: ReactNode, style?: CSSProperties) => (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: `${z(9)}px ${z(12)}px`, fontSize: z(11), fontWeight: 700, ...style }}>{children}</div>
  )
  const nm = name || 'Ma boutique'
  switch (id) {
    case 'elegance': return (
      <div style={{ height: '100%', background: '#141210', color: '#e7c98a' }}>
        {bar(<><Menu size={z(12)} /><span style={{ fontFamily: serif, letterSpacing: z(3), textTransform: 'uppercase', fontWeight: 400 }}>{nm}</span><ShoppingBag size={z(12)} /></>)}
        <div style={{ display: 'grid', gridTemplateColumns: '1.1fr .9fr', alignItems: 'center', gap: z(10), padding: `0 ${z(12)}px` }}>
          <div style={{ fontFamily: serif, fontStyle: 'italic', fontSize: z(20), lineHeight: 1.1 }}>L’art du détail<div style={{ marginTop: z(8), display: 'inline-block', border: '1px solid #e7c98a', fontStyle: 'normal', fontSize: z(8), letterSpacing: 2, padding: `${z(4)}px ${z(8)}px` }}>DÉCOUVRIR</div></div>
          <Pic src={p(0)} style={{ width: '100%', height: z(96) }} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: z(6), padding: z(12) }}>{[1, 2, 3].map((i) => <Pic key={i} src={p(i)} style={{ width: '100%', height: z(46) }} />)}</div>
      </div>
    )
    case 'editorial': return (
      <div style={{ height: '100%', background: '#fff', color: '#111' }}>
        {bar(<><span style={{ letterSpacing: z(3), textTransform: 'uppercase', fontWeight: 800 }}>{nm}</span><span style={{ fontSize: z(9), letterSpacing: 1.5 }}>HOMME · FEMME</span></>)}
        <div style={{ padding: `0 ${z(12)}px`, fontWeight: 900, fontSize: z(34), lineHeight: 0.9, letterSpacing: -1.5 }}>NEW<br />SEASON</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: z(6), padding: `${z(8)}px ${z(12)}px` }}>
          <Pic src={p(0)} style={{ width: '100%', height: z(92) }} /><Pic src={p(1)} style={{ width: '100%', height: z(92), marginTop: z(18) }} />
        </div>
      </div>
    )
    case 'vitrine': return (
      <div style={{ height: '100%', background: '#fff', color: '#18181b' }}>
        <div style={{ background: c.button, color: '#fff', fontSize: z(8), fontWeight: 800, textAlign: 'center', padding: z(4) }}>LIVRAISON GRATUITE · PAIEMENT À LA LIVRAISON</div>
        {bar(<><span>{nm}</span><span style={{ flex: 1, height: z(14), margin: `0 ${z(10)}px`, borderRadius: 99, background: '#f1f1f4' }} /><ShoppingBag size={z(12)} /></>)}
        <div style={{ display: 'flex', gap: z(8), padding: `0 ${z(12)}px` }}>{[0, 1, 2, 3, 4].map((i) => <Pic key={i} src={p(i)} style={{ width: z(26), height: z(26), borderRadius: 99 }} />)}</div>
        <div style={{ margin: `${z(8)}px ${z(12)}px`, borderRadius: z(8), background: `linear-gradient(110deg, ${c.button}, ${c.primary})`, color: '#fff', padding: `${z(8)}px ${z(10)}px`, fontWeight: 900, fontSize: z(14) }}>SOLDES -50%</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: z(6), padding: `0 ${z(12)}px` }}>
          {[0, 1, 2].map((i) => <div key={i} style={{ position: 'relative' }}><Pic src={p(i)} style={{ width: '100%', height: z(52), borderRadius: z(6) }} /><span style={{ position: 'absolute', top: 3, left: 3, background: c.button, color: '#fff', fontSize: z(8), fontWeight: 800, padding: '1px 4px', borderRadius: 3 }}>-30%</span></div>)}
        </div>
      </div>
    )
    case 'naturel': return (
      <div style={{ height: '100%', background: c.background, color: c.text, textAlign: 'center' }}>
        {bar(<span style={{ margin: '0 auto', fontFamily: serif, fontWeight: 400, fontSize: z(13) }}>{nm}</span>)}
        <div style={{ margin: `0 auto`, width: '70%', height: z(92), borderRadius: `${z(99)}px ${z(99)}px ${z(12)}px ${z(12)}px`, overflow: 'hidden', background: c.secondary }}><Pic src={p(0)} style={{ width: '100%', height: '100%' }} /></div>
        <div style={{ fontFamily: serif, fontSize: z(15), margin: `${z(8)}px 0 ${z(6)}px` }}>Pur et naturel</div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: z(10) }}>{[1, 2, 3, 4].map((i) => <Pic key={i} src={p(i)} style={{ width: z(26), height: z(26), borderRadius: 99, border: `2px solid ${c.background}`, boxShadow: `0 0 0 1px ${c.secondary}` }} />)}</div>
        <div style={{ display: 'inline-block', marginTop: z(8), background: c.button, color: '#fff', borderRadius: 99, padding: `${z(5)}px ${z(12)}px`, fontSize: z(9), fontWeight: 700 }}>Découvrir</div>
      </div>
    )
    case 'tech': return (
      <div style={{ height: '100%', background: '#0b1020', color: '#e5e7eb' }}>
        {bar(<><span>{nm}</span><ShoppingBag size={z(12)} /></>, { borderBottom: '1px solid rgba(56,189,248,.18)' })}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: z(10), alignItems: 'center', padding: z(12) }}>
          <div><div style={{ fontWeight: 800, fontSize: z(17), lineHeight: 1.05 }}>Le futur<br />en poche</div><div style={{ display: 'inline-block', marginTop: z(8), background: '#38bdf8', color: '#0b1020', borderRadius: z(6), padding: `${z(4)}px ${z(9)}px`, fontSize: z(9), fontWeight: 800, boxShadow: '0 0 14px rgba(56,189,248,.5)' }}>Commander</div></div>
          <div style={{ borderRadius: z(12), padding: z(8), background: 'radial-gradient(circle, rgba(56,189,248,.45), #141d38 68%)' }}><Pic src={p(0)} style={{ width: '100%', height: z(70), borderRadius: z(8) }} /></div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: z(6), padding: `0 ${z(12)}px` }}>{[1, 2, 3].map((i) => <div key={i} style={{ background: '#141d38', border: '1px solid rgba(56,189,248,.2)', borderRadius: z(8), padding: z(4) }}><Pic src={p(i)} style={{ width: '100%', height: z(36), borderRadius: z(5) }} /></div>)}</div>
      </div>
    )
    case 'conversion': return (
      <div style={{ height: '100%', background: c.background, color: c.text, textAlign: 'center', padding: `${z(10)}px ${z(12)}px` }}>
        <div style={{ fontWeight: 900, fontSize: z(14), color: c.primary }}>Le produit qui change tout</div>
        <div style={{ fontWeight: 900, fontSize: z(13), color: c.button }}>199 DH <s style={{ color: '#9ca3af', fontSize: z(10) }}>299 DH</s></div>
        <Pic src={p(0)} style={{ width: z(80), height: z(64), margin: `${z(6)}px auto`, borderRadius: z(10) }} />
        <div style={{ display: 'flex', gap: z(5) }}>{['1 pièce', '2 pièces', '3 pièces'].map((t, i) => <div key={t} style={{ flex: 1, border: `2px solid ${i === 1 ? c.button : `${c.button}55`}`, borderRadius: z(6), fontSize: z(8), fontWeight: 700, padding: z(3), background: i === 1 ? c.secondary : '#fff' }}>{t}</div>)}</div>
        <div style={{ marginTop: z(6), background: c.button, color: '#fff', borderRadius: z(8), padding: z(6), fontSize: z(9), fontWeight: 900 }}>COMMANDER — PAIEMENT À LA LIVRAISON</div>
      </div>
    )
  }
}
