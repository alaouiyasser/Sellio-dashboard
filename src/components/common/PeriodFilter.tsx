'use client'
// One compact button showing the current period (« 30 jours · 21 nov. → 20 déc. »); a click opens the choices:
// today, yesterday, this week, this month, 7 / 30 / 90 days, or two dates. Same control on every merchant page.
import { useEffect, useRef, useState } from 'react'
import { CalendarRange, Check, ChevronDown } from 'lucide-react'
import { PRESETS, presetPeriod, customPeriod, dayInput, type Period, type PresetKey } from '@/lib/period'
import { tx } from '@/lib/i18n'
import { fmtDate } from '@/lib/tz'

export default function PeriodFilter({ value, onChange, presets }: {
  value: Period; onChange: (p: Period) => void; presets?: PresetKey[]
}) {
  const [open, setOpen] = useState(false)
  const [from, setFrom] = useState(dayInput(value.from))
  const [to, setTo] = useState(dayInput(new Date(value.to.getTime() - 1)))
  const [customOpen, setCustomOpen] = useState(value.key === 'custom')
  const box = useRef<HTMLDivElement>(null)
  const list = PRESETS.filter((p) => p.key !== 'custom' && (!presets || presets.includes(p.key)))
  const withCustom = !presets || presets.includes('custom')

  // Opening shows the current dates in the custom fields.
  const toggle = () => {
    if (!open) { setFrom(dayInput(value.from)); setTo(dayInput(new Date(value.to.getTime() - 1))); setCustomOpen(value.key === 'custom') }
    setOpen(!open)
  }
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc) }
  }, [open])

  const fmt = (d: Date) => fmtDate(d, { day: 'numeric', month: 'short' })
  const range = `${fmt(value.from)} → ${fmt(new Date(value.to.getTime() - 1))}`
  const name = value.key === 'custom' ? tx('Personnalisé') : PRESETS.find((p) => p.key === value.key)?.label() ?? ''
  const pick = (k: PresetKey) => { onChange(presetPeriod(k)); setOpen(false) }
  const apply = () => { const c = customPeriod(from, to); if (c) { onChange(c); setOpen(false) } }

  const item = (on: boolean): React.CSSProperties => ({
    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, width: '100%', padding: '8px 10px',
    borderRadius: 8, border: 'none', background: on ? 'color-mix(in srgb, var(--brand) 9%, transparent)' : 'transparent',
    color: on ? 'var(--brand)' : 'var(--text)', fontSize: 13, fontWeight: on ? 650 : 500, cursor: 'pointer', textAlign: 'start',
  })
  const input: React.CSSProperties = { width: '100%', padding: '7px 8px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 12.5 }

  return (
    <div ref={box} style={{ position: 'relative', display: 'inline-block' }}>
      <button type="button" onClick={toggle} aria-haspopup="dialog" aria-expanded={open} aria-label={tx('Période : {0}, {1}', [name, range])}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 8, height: 36, padding: '0 12px', borderRadius: 10,
          border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap',
        }}>
        <CalendarRange size={15} color="var(--brand)" />
        <span style={{ fontWeight: 650 }}>{name}</span>
        <span style={{ color: 'var(--text-muted)' }}>{range}</span>
        <ChevronDown size={15} style={{ color: 'var(--text-muted)', transform: open ? 'rotate(180deg)' : undefined, transition: 'transform .15s' }} />
      </button>
      {open && (
        <div role="dialog" aria-label={tx('Période')} style={{
          position: 'absolute', top: 'calc(100% + 6px)', insetInlineStart: 0, zIndex: 60, width: 250, padding: 6, borderRadius: 12,
          border: '1px solid var(--border)', background: 'var(--card)', boxShadow: '0 12px 32px rgba(0,0,0,.14)',
        }}>
          {list.map((p) => {
            const on = value.key === p.key
            return (
              <button key={p.key} type="button" onClick={() => pick(p.key)} aria-pressed={on} style={item(on)}>
                {p.label()} {on && <Check size={15} />}
              </button>
            )
          })}
          {withCustom && (
            <>
              <div style={{ height: 1, background: 'var(--border)', margin: '6px 4px' }} />
              <button type="button" onClick={() => setCustomOpen((v) => !v)} aria-expanded={customOpen} style={item(value.key === 'custom')}>
                {tx('Personnalisé')} {value.key === 'custom' ? <Check size={15} /> : <ChevronDown size={15} style={{ transform: customOpen ? 'rotate(180deg)' : undefined }} />}
              </button>
              {customOpen && (
                <div style={{ display: 'grid', gap: 8, padding: '6px 10px 8px', fontSize: 12, color: 'var(--text-muted)' }}>
                  <label style={{ display: 'grid', gap: 4 }}>{tx('Du')} <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} style={input} /></label>
                  <label style={{ display: 'grid', gap: 4 }}>{tx('au')} <input type="date" value={to} min={from} max={dayInput(new Date())} onChange={(e) => setTo(e.target.value)} style={input} /></label>
                  <button type="button" onClick={apply} disabled={!customPeriod(from, to)} style={{
                    height: 34, borderRadius: 8, border: 'none', background: 'var(--brand)', color: '#fff', fontSize: 13, fontWeight: 650,
                    cursor: 'pointer', opacity: customPeriod(from, to) ? 1 : 0.5,
                  }}>{tx('Appliquer')}</button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
