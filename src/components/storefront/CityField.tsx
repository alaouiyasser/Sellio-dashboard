'use client'
// The buyer's city: picked in the closed list of cities (with search), or « Ma ville n'est pas listée »
// (free text, the store's default delivery fee). The list comes from GET /shipping-cities; if it cannot be
// loaded the field is plain text, so an order is never blocked by it.
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { API_BASE } from '@/lib/auth-client'
import { searchCities, type ShippingCity } from '@/lib/storefront'
import type { Look } from './kit'

/** Same origin as the other store calls: the dashboard's /storefront-api rewrite (next.config.ts), or the local API. */
const citiesUrl = () => (API_BASE ? `${API_BASE}/shipping-cities` : '/storefront-api/_cities')

let cached: Promise<ShippingCity[]> | null = null
/** One download per page view, shared by every form of the page; a failure is retried at the next view. */
export function loadCities(): Promise<ShippingCity[]> {
  cached ??= fetch(citiesUrl())
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((d: { cities?: ShippingCity[] }) => (Array.isArray(d.cities) && d.cities.length ? d.cities : Promise.reject(new Error('empty'))))
    .catch((e) => { cached = null; throw e })
  return cached
}

export interface CityValue {
  /** a city of the list, null = not listed / nothing chosen yet */
  key: string | null
  /** shown in the field: the list's name, or what the buyer typed */
  text: string
  /** « Ma ville n'est pas listée » was chosen (or the list is unavailable) */
  free: boolean
}
export const EMPTY_CITY: CityValue = { key: null, text: '', free: false }

export function CityField({ l, value, onChange, error, errorId }: {
  l: Look; value: CityValue; onChange: (v: CityValue) => void; error?: string; errorId: string
}) {
  const [cities, setCities] = useState<ShippingCity[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const listId = useId()

  useEffect(() => { loadCities().then(setCities).catch(() => setFailed(true)) }, [])
  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', away)
    return () => document.removeEventListener('mousedown', away)
  }, [open])

  const free = value.free || failed
  const results = useMemo(() => (cities && !value.key ? searchCities(cities, value.text) : []), [cities, value.key, value.text])
  // A city already picked is not searched again; typing over it starts a new search.
  const pick = (c: ShippingCity) => { onChange({ key: c.key, text: c.name, free: false }); setOpen(false) }
  const notListed = () => { onChange({ key: null, text: value.key ? '' : value.text, free: true }); setOpen(false) }

  const hint = { fontSize: 12.5, opacity: 0.7 } as const
  const linkBtn = { background: 'none', border: 'none', padding: 0, color: 'inherit', textDecoration: 'underline', cursor: 'pointer', font: 'inherit', fontSize: 12.5 } as const

  if (free) {
    return (
      <label style={{ display: 'grid', gap: 5, fontSize: 14, fontWeight: 600 }}>
        Ville
        <input className="sf-input" name="city" type="text" autoComplete="address-level2" placeholder="Votre ville" maxLength={60} required
          value={value.text} onChange={(e) => onChange({ key: null, text: e.target.value, free: true })}
          aria-invalid={!!error} aria-describedby={error ? errorId : undefined} />
        {!failed && <button type="button" style={{ ...linkBtn, justifySelf: 'start' }} onClick={() => onChange({ key: null, text: '', free: false })}>Choisir ma ville dans la liste</button>}
        {error && <span id={errorId} style={{ color: '#dc2626', fontWeight: 500, fontSize: 13 }}>{error}</span>}
      </label>
    )
  }

  const showList = open && !!cities && !value.key
  return (
    <div ref={box} style={{ display: 'grid', gap: 5, fontSize: 14, fontWeight: 600, position: 'relative' }}>
      <label htmlFor={`${listId}-in`}>Ville</label>
      <input id={`${listId}-in`} className="sf-input" name="city" type="text" role="combobox" aria-expanded={showList} aria-controls={listId} aria-autocomplete="list"
        autoComplete="off" placeholder={cities ? 'Tapez le nom de votre ville' : 'Chargement des villes…'} maxLength={60} required
        value={value.text}
        onChange={(e) => { onChange({ key: null, text: e.target.value, free: false }); setOpen(true); setActive(0) }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (!showList) return
          const n = results.length + 1                                  // + « Ma ville n'est pas listée »
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % n) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a + n - 1) % n) }
          else if (e.key === 'Escape') setOpen(false)
          else if (e.key === 'Enter') { e.preventDefault(); if (active < results.length) pick(results[active]!); else notListed() }
        }}
        aria-invalid={!!error} aria-describedby={error ? errorId : undefined} />
      {value.key && (
        <span style={hint}>Ville choisie dans la liste. <button type="button" style={linkBtn} onClick={() => { onChange(EMPTY_CITY); setOpen(true) }}>Changer</button></span>
      )}
      {showList && (
        <ul id={listId} role="listbox" style={{
          listStyle: 'none', margin: 0, padding: 4, position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 5, maxHeight: 280, overflowY: 'auto',
          background: l.c.background, color: l.s.text, border: `1px solid ${l.s.text}33`, borderRadius: Math.max(l.t.radius, 6), boxShadow: '0 10px 28px rgba(0,0,0,.18)',
        }}>
          {results.map((c, i) => (
            <li key={c.key} role="option" aria-selected={i === active} onMouseDown={(e) => { e.preventDefault(); pick(c) }} onMouseEnter={() => setActive(i)}
              style={{ padding: '10px 12px', cursor: 'pointer', fontWeight: 500, borderRadius: 6, background: i === active ? `${l.s.accentUi}22` : 'transparent' }}>
              {c.name}{c.ar && <span style={{ opacity: 0.6, marginInlineStart: 8 }} dir="rtl">{c.ar}</span>}
            </li>
          ))}
          {value.text.trim() && results.length === 0 && <li role="presentation" style={{ padding: '10px 12px', opacity: 0.7, fontWeight: 400 }}>Aucune ville ne correspond.</li>}
          <li role="option" aria-selected={active === results.length} onMouseDown={(e) => { e.preventDefault(); notListed() }} onMouseEnter={() => setActive(results.length)}
            style={{ padding: '10px 12px', cursor: 'pointer', fontWeight: 600, borderTop: results.length ? `1px solid ${l.s.text}1a` : 'none', borderRadius: 6, background: active === results.length ? `${l.s.accentUi}22` : 'transparent' }}>
            Ma ville n’est pas listée
          </li>
        </ul>
      )}
      {error && <span id={errorId} style={{ color: '#dc2626', fontWeight: 500, fontSize: 13 }}>{error}</span>}
    </div>
  )
}
