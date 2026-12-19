'use client'
// Small shared pieces of « Analyse clients » and « Agent IA »: figure cards and the segment badge.
import type { ReactNode } from 'react'
import { SEGMENTS, type Segment } from '@/lib/customers'
import { tx } from '@/lib/i18n'

export const card: React.CSSProperties = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 14 }

const TONE: Record<string, { bg: string; color: string }> = {
  positive: { bg: 'color-mix(in srgb, var(--success) 14%, transparent)', color: 'var(--success)' },
  negative: { bg: 'rgba(239,68,68,0.13)', color: '#DC2626' },
  info: { bg: 'color-mix(in srgb, var(--brand) 12%, transparent)', color: 'var(--brand)' },
  neutral: { bg: 'var(--bg)', color: 'var(--text-muted)' },
}

export function SegmentBadge({ segment }: { segment: Segment }) {
  const s = SEGMENTS[segment]
  const t = TONE[s.tone]!
  return (
    <span title={tx(s.hint)} style={{
      display: 'inline-flex', alignItems: 'center', height: 22, padding: '0 9px', borderRadius: 999, fontSize: 11.5,
      fontWeight: 650, background: t.bg, color: t.color, border: segment === 'regular' ? '1px solid var(--border)' : 'none', whiteSpace: 'nowrap',
    }}>{tx(s.label)}</span>
  )
}

export function Figure({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'positive' | 'negative' }) {
  return (
    <div style={{ ...card, padding: '14px 16px', minWidth: 0 }}>
      <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 550 }}>{label}</div>
      <div style={{
        fontSize: 24, fontWeight: 750, marginTop: 4, letterSpacing: '-0.01em', fontVariantNumeric: 'tabular-nums',
        color: tone === 'positive' ? 'var(--success)' : tone === 'negative' ? '#DC2626' : 'var(--text)',
      }}>{value}</div>
      {hint != null && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>{hint}</div>}
    </div>
  )
}

export const grid = (min: number): React.CSSProperties => ({ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${min}px, 1fr))`, gap: 12 })
