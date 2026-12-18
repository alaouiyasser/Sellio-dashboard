'use client'
// The buyer's city: picked in the closed list of cities (with search), or « Ma ville n'est pas listée »
// (free text, the store's default delivery fee). The list comes from GET /shipping-cities; if it cannot be
// loaded the field is plain text, so an order is never blocked by it.
// Merchant delivering to its zones only (CityRule, GET /s/<slug> → shipping): the list is those cities, there
// is no free text, and a city outside them says delivery is not available (with the store's WhatsApp).
// The API refuses the same orders (422, field city).
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { API_BASE } from '@/lib/auth-client'
import { searchCities, waLink, type ShippingCity } from '@/lib/storefront'
import type { CityRule } from '@/lib/store-extras'
import type { Look } from './kit'

const RuleCtx = createContext<CityRule | null>(null)
/** The store's city policy for every COD form of the page (StoreShell). null = any city. */
export function CityRuleProvider({ rule, children }: { rule: CityRule | null; children: ReactNode }) {
  return <RuleCtx.Provider value={rule}>{children}</RuleCtx.Provider>
}
export const useCityRule = () => useContext(RuleCtx)

/** French (the API's own wording, with its period): shown through l.tr() / l.api(). */
export const CITY_NOT_DELIVERED = 'La livraison n’est pas disponible dans votre ville.'

/** The zones as list entries: the full list's entry (Arabic name, spellings) when loaded, else the zone's name. */
export function zoneCities(rule: CityRule, all: ShippingCity[] | null): ShippingCity[] {
  const byKey = new Map((all ?? []).map((c) => [c.key, c]))
  return rule.zones.map((z) => byKey.get(z.key) ?? { key: z.key, name: z.name })
}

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
  const rule = useCityRule()

  useEffect(() => { loadCities().then(setCities).catch(() => setFailed(true)) }, [])
  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', away)
    return () => document.removeEventListener('mousedown', away)
  }, [open])

  // Zones only: the list is the zones (usable even when the full list failed), never free text.
  const list = useMemo(() => (rule ? zoneCities(rule, cities) : cities), [rule, cities])
  const free = !rule && (value.free || failed)
  const results = useMemo(() => {
    if (!list || value.key) return []
    // Zones only and nothing typed yet: show them all (there are few), so the buyer sees where the store delivers.
    if (rule && !value.text.trim()) return list.slice(0, 50)
    return searchCities(list, value.text, rule ? 50 : 8)
  }, [list, rule, value.key, value.text])
  // A city already picked is not searched again; typing over it starts a new search.
  const pick = (c: ShippingCity) => { onChange({ key: c.key, text: c.name, free: false }); setOpen(false) }
  const notListed = () => { onChange({ key: null, text: value.key ? '' : value.text, free: true }); setOpen(false) }

  const hint = { fontSize: 12.5, opacity: 0.7 } as const
  const linkBtn = { background: 'none', border: 'none', padding: 0, color: 'inherit', textDecoration: 'underline', cursor: 'pointer', font: 'inherit', fontSize: 12.5 } as const

  if (free) {
    return (
      <label style={{ display: 'grid', gap: 5, fontSize: 14, fontWeight: 600 }}>
        {l.tr('Ville')}
        <input className="sf-input" name="city" type="text" autoComplete="address-level2" placeholder={l.tr('Votre ville')} maxLength={60} required
          value={value.text} onChange={(e) => onChange({ key: null, text: e.target.value, free: true })}
          aria-invalid={!!error} aria-describedby={error ? errorId : undefined} />
        {!failed && <button type="button" style={{ ...linkBtn, justifySelf: 'start' }} onClick={() => onChange({ key: null, text: '', free: false })}>{l.tr('Choisir ma ville dans la liste')}</button>}
        {error && <span id={errorId} style={{ color: '#dc2626', fontWeight: 500, fontSize: 13 }}>{error}</span>}
      </label>
    )
  }

  const showList = open && !!list && !value.key && (!rule || results.length > 0)
  const notDelivered = !!rule && !value.key && value.text.trim().length >= 2 && results.length === 0
  const wa = rule ? waLink(l.store.whatsapp, l.tr('Bonjour {0}, livrez-vous à {1} ?', [l.store.name, value.text.trim()])) : null
  return (
    <div ref={box} style={{ display: 'grid', gap: 5, fontSize: 14, fontWeight: 600, position: 'relative' }}>
      <label htmlFor={`${listId}-in`}>{l.tr('Ville')}</label>
      <input id={`${listId}-in`} className="sf-input" name="city" type="text" role="combobox" aria-expanded={showList} aria-controls={listId} aria-autocomplete="list"
        autoComplete="off" placeholder={l.tr(list ? (rule ? 'Choisissez votre ville' : 'Tapez le nom de votre ville') : 'Chargement des villes…')} maxLength={60} required
        value={value.text}
        onChange={(e) => { onChange({ key: null, text: e.target.value, free: false }); setOpen(true); setActive(0) }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (!showList) return
          const n = results.length + (rule ? 0 : 1)                     // + « Ma ville n'est pas listée »
          if (n === 0) return
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % n) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a + n - 1) % n) }
          else if (e.key === 'Escape') setOpen(false)
          else if (e.key === 'Enter') { e.preventDefault(); if (active < results.length) pick(results[active]!); else if (!rule) notListed() }
        }}
        aria-invalid={!!error} aria-describedby={error ? errorId : undefined} />
      {value.key && (
        <span style={hint}>{l.tr('Ville choisie dans la liste.')} <button type="button" style={linkBtn} onClick={() => { onChange(EMPTY_CITY); setOpen(true) }}>{l.tr('Changer')}</button></span>
      )}
      {showList && (
        <ul id={listId} role="listbox" style={{
          listStyle: 'none', margin: 0, padding: 4, position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 5, maxHeight: 280, overflowY: 'auto',
          background: l.c.background, color: l.s.text, border: `1px solid ${l.s.text}33`, borderRadius: Math.max(l.t.radius, 6), boxShadow: '0 10px 28px rgba(0,0,0,.18)',
        }}>
          {results.map((c, i) => (
            <li key={c.key} role="option" aria-selected={i === active} onMouseDown={(e) => { e.preventDefault(); pick(c) }} onMouseEnter={() => setActive(i)}
              style={{ padding: '10px 12px', cursor: 'pointer', fontWeight: 500, borderRadius: 6, background: i === active ? `${l.s.accentUi}22` : 'transparent' }}>
              {/* Arabic store: the Arabic name first, the usual (Latin) name beside it. */}
              {l.lang === 'ar' && c.ar
                ? <>{c.ar}<span style={{ opacity: 0.6, marginInlineStart: 8 }} dir="ltr">{c.name}</span></>
                : <>{c.name}{c.ar && <span style={{ opacity: 0.6, marginInlineStart: 8 }} dir="rtl">{c.ar}</span>}</>}
            </li>
          ))}
          {value.text.trim() && results.length === 0 && !rule && <li role="presentation" style={{ padding: '10px 12px', opacity: 0.7, fontWeight: 400 }}>{l.tr('Aucune ville ne correspond.')}</li>}
          {!rule && <li role="option" aria-selected={active === results.length} onMouseDown={(e) => { e.preventDefault(); notListed() }} onMouseEnter={() => setActive(results.length)}
            style={{ padding: '10px 12px', cursor: 'pointer', fontWeight: 600, borderTop: results.length ? `1px solid ${l.s.text}1a` : 'none', borderRadius: 6, background: active === results.length ? `${l.s.accentUi}22` : 'transparent' }}>
            {l.tr('Ma ville n’est pas listée')}
          </li>}
        </ul>
      )}
      {notDelivered && (
        <div role="alert" style={{ fontSize: 13.5, fontWeight: 500, lineHeight: 1.5, padding: '10px 12px', borderRadius: Math.max(l.t.radius, 6), border: `1px solid ${l.s.text}26` }}>
          <strong>{l.tr(CITY_NOT_DELIVERED)}</strong>
          {wa && <> <a href={wa} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit', textDecoration: 'underline' }}>{l.tr('Écrivez-nous sur WhatsApp')}</a></>}
        </div>
      )}
      {error && <span id={errorId} style={{ color: '#dc2626', fontWeight: 500, fontSize: 13 }}>{error}</span>}
    </div>
  )
}
