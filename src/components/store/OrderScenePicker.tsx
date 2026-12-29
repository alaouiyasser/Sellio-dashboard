'use client'
// Ma boutique → Apparence → « Animation du bouton Commander »: the scene of the store's niche (lib/order-scene.ts),
// on or off, with « Voir l'animation » to play it here exactly as the buyer will see it.
import { useEffect, useState } from 'react'
import { Play } from 'lucide-react'
import { tx } from '@/lib/i18n'
import { SCENE_MS, sceneOf } from '@/lib/order-scene'
import type { PublicStore } from '@/lib/storefront'
import OrderCelebration from '../storefront/OrderCelebration'
import { lookOf } from '../storefront/kit'
import { choice, label, muted } from './ui'

const SCENE_LABEL: Record<string, string> = {
  spray: 'Le flacon vaporise son parfum', bag: 'L’article entre dans un sac à votre logo, puis part en camion',
  jewel: 'L’écrin se ferme sur un éclat', glow: 'Le pot se remplit et brille', box: 'Le colis se ferme à votre logo, puis part en camion',
}

export default function OrderScenePicker({ on, onChange, store }: {
  on: boolean; onChange: (on: boolean) => void
  /** The store as the buyer will see it (draft values), for the demo's colours, logo and niche. */
  store: PublicStore
}) {
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (!playing) return
    const t = window.setTimeout(() => setPlaying(false), SCENE_MS + 900)
    return () => window.clearTimeout(t)
  }, [playing])
  const kind = sceneOf(store.profile).kind
  return (
    <div style={{ marginTop: 16 }}>
      <span style={label}>{tx('Animation du bouton Commander')}</span>
      <p style={{ ...muted, fontSize: 12, margin: '0 0 8px' }}>{tx('Quand le client commande, une courte animation selon votre niche, puis la page de remerciement. Elle ne retarde pas la commande.')}</p>
      <div role="radiogroup" aria-label={tx('Animation du bouton Commander')} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
        <button type="button" role="radio" aria-checked={on} onClick={() => { onChange(true); setPlaying(true) }} style={{ ...choice(on), textAlign: 'start' }}>
          <div style={{ fontWeight: 700, fontSize: 13 }}>{tx('Selon ma niche')}</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{tx(SCENE_LABEL[kind])}</div>
        </button>
        <button type="button" role="radio" aria-checked={!on} onClick={() => onChange(false)} style={{ ...choice(!on), textAlign: 'start' }}>
          <div style={{ fontWeight: 700, fontSize: 13 }}>{tx('Sans animation')}</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{tx('Le client arrive directement sur la page de remerciement')}</div>
        </button>
      </div>
      <button type="button" onClick={() => setPlaying(true)} style={{ marginTop: 8, background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--brand)', fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 5, font: 'inherit' }}>
        <Play size={13} /> {tx('Voir l’animation')}
      </button>
      {playing && <div onClick={() => setPlaying(false)}><OrderCelebration l={lookOf(store, '')} done /></div>}
    </div>
  )
}
