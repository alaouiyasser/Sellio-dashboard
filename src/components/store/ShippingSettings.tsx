'use client'
// Delivery fees of the store: default fee, fee per city (zones, « Gratuite » = 0), and the free-delivery rules
// (order amount, number of products, product price). Saved on its own (PUT /store/shipping), not with the wizard's
// draft. Cities come from the closed list of the API (the same one the buyer picks from): no free text. Each
// product's delivery mode (store fee, own fee, supplement, free, included) is set in the product editor.
import { useEffect, useMemo, useState } from 'react'
import { Loader2, Plus, Save, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { tx } from '@/lib/i18n'
import { FREE_MIN_ITEMS_MAX, storeApi, type ShippingSettings as Settings } from '@/lib/store-api'
import { searchCities, type ShippingCity } from '@/lib/storefront'
import { loadCities } from '@/components/storefront/CityField'
import { btn, card, h2, input, label, muted } from './ui'

interface ZoneRow { cityKey: string; cityName: string; fee: string }
const num = (s: string) => Number(String(s).replace(',', '.').trim())
const text = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n))
const toRows = (s: Settings): ZoneRow[] => s.zones.map((z) => ({ cityKey: z.cityKey, cityName: z.cityName, fee: String(z.fee) }))
const validFee = (s: string) => s.trim() !== '' && Number.isFinite(num(s)) && num(s) >= 0

export default function ShippingSettings() {
  const [loaded, setLoaded] = useState<Settings | null>(null)
  const [error, setError] = useState(false)
  const [fee, setFee] = useState('')
  const [threshold, setThreshold] = useState('')
  const [zones, setZones] = useState<ZoneRow[]>([])
  const [cities, setCities] = useState<ShippingCity[]>([])
  const [query, setQuery] = useState('')
  const [saving, setSaving] = useState(false)
  // « Livrer uniquement aux villes de mes zones » = acceptOtherCities false. Absent (older API) = off.
  const [zonesOnly, setZonesOnly] = useState(false)
  // Free delivery from N products / for a product priced ≥ X DH. Hidden while the API does not know them (undefined).
  const [minItems, setMinItems] = useState('')
  const [minPrice, setMinPrice] = useState('')

  const apply = (s: Settings) => {
    setLoaded(s); setFee(text(s.shippingFee)); setThreshold(text(s.freeShippingThreshold)); setZones(toRows(s)); setZonesOnly(s.acceptOtherCities === false)
    setMinItems(text(s.freeMinItems)); setMinPrice(text(s.freeMinProductPrice))
  }
  useEffect(() => {
    storeApi.shipping().then(apply).catch(() => setError(true))
    loadCities().then(setCities).catch(() => { /* zones cannot be added without the list; the rest works */ })
  }, [])

  const results = useMemo(() => searchCities(cities, query).filter((c) => !zones.some((z) => z.cityKey === c.key)), [cities, query, zones])

  if (error) return <div style={card}><p style={muted}>{tx('Frais de livraison indisponibles pour le moment. Rechargez la page.')}</p></div>
  if (!loaded) return <div style={card}><Loader2 size={16} className="animate-spin" /></div>

  const zonesOnlyChanged = zonesOnly !== (loaded.acceptOtherCities === false)
  const rulesKnown = loaded.freeMinItems !== undefined
  const minItemsChanged = rulesKnown && minItems !== text(loaded.freeMinItems)
  const minPriceChanged = rulesKnown && minPrice !== text(loaded.freeMinProductPrice)
  const dirty = fee !== text(loaded.shippingFee) || threshold !== text(loaded.freeShippingThreshold) || JSON.stringify(zones) !== JSON.stringify(toRows(loaded))
    || zonesOnlyChanged || minItemsChanged || minPriceChanged
  const configured = num(fee) > 0 || threshold.trim() !== '' || zones.length > 0 || minItems.trim() !== '' || minPrice.trim() !== ''

  async function save() {
    if (fee.trim() !== '' && !validFee(fee)) { toast.error(tx('Frais par défaut invalides')); return }
    if (threshold.trim() !== '' && !validFee(threshold)) { toast.error(tx('Seuil de livraison gratuite invalide')); return }
    if (zones.length && !validFee(fee)) { toast.error(tx('Indiquez le frais par défaut (0 si la livraison est gratuite dans les autres villes)')); return }
    const bad = zones.find((z) => !validFee(z.fee))
    if (bad) { toast.error(tx('Indiquez le frais pour {0}', [bad.cityName])); return }
    const n = num(minItems)
    if (minItems.trim() !== '' && !(Number.isInteger(n) && n >= 2 && n <= FREE_MIN_ITEMS_MAX)) {
      toast.error(tx('Livraison gratuite à partir de : un nombre de produits entre 2 et {0}', [FREE_MIN_ITEMS_MAX])); return
    }
    if (minPrice.trim() !== '' && !(num(minPrice) > 0)) { toast.error(tx('Prix du produit pour la livraison gratuite : plus de 0 DH')); return }
    setSaving(true)
    try {
      const saved = await storeApi.updateShipping({
        // The default fee is always restated with zones: the API cannot tell a typed 0 from « never set ».
        ...(fee.trim() !== '' && { shippingFee: num(fee) }),
        freeShippingThreshold: threshold.trim() === '' ? null : num(threshold),
        zones: zones.map((z) => ({ cityKey: z.cityKey, cityName: z.cityName, fee: num(z.fee) })),
        // Only when changed: before its SQL runs the API cannot store it, and the fees must still save.
        ...(zonesOnlyChanged && { acceptOtherCities: !zonesOnly }),
        ...(minItemsChanged && { freeMinItems: minItems.trim() === '' ? null : num(minItems) }),
        ...(minPriceChanged && { freeMinProductPrice: minPrice.trim() === '' ? null : num(minPrice) }),
      })
      apply(saved)
      toast.success(tx('Frais de livraison enregistrés'))
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : tx('Erreur réseau'))
    } finally { setSaving(false) }
  }

  return (
    <div style={card}>
      <h2 style={h2}>{tx('Frais de livraison')}</h2>
      <p style={{ ...muted, marginBottom: 14 }}>
        {tx('Le client voit les frais avant de commander et paie une seule livraison par commande : le frais de sa ville (sinon le frais par défaut), ou le plus élevé de ses produits si un produit a son propre mode de livraison.')}
      </p>
      {!configured && (
        <p style={{ ...muted, marginBottom: 14, color: 'var(--warning)' }}>{tx('Aucune livraison configurée : vos clients ne voient aucun frais. Indiquez 0 pour afficher « Livraison gratuite ».')}</p>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
        <div>
          <span style={label}>{tx('Frais par défaut (DH)')}</span>
          <input inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} style={input} placeholder="30" />
        </div>
        <div>
          <span style={label}>{tx('Livraison gratuite à partir de (DH, facultatif)')}</span>
          <input inputMode="decimal" value={threshold} onChange={(e) => setThreshold(e.target.value)} style={input} placeholder="500" />
        </div>
        {rulesKnown && (
          <div>
            <span style={label}>{tx('Livraison gratuite à partir de (produits, facultatif)')}</span>
            <input inputMode="numeric" value={minItems} onChange={(e) => setMinItems(e.target.value)} style={input} placeholder="2" />
            <p style={{ ...muted, marginTop: 4, fontSize: 12 }}>{tx('Nombre d’articles dans la commande (2 fois le même produit compte 2).')}</p>
          </div>
        )}
        {rulesKnown && (
          <div>
            <span style={label}>{tx('Livraison gratuite pour un produit à partir de (DH, facultatif)')}</span>
            <input inputMode="decimal" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} style={input} placeholder="400" />
            <p style={{ ...muted, marginTop: 4, fontSize: 12 }}>{tx('Un produit à ce prix ou plus est livré gratuitement. Un produit moins cher dans la même commande paie sa livraison.')}</p>
          </div>
        )}
      </div>

      <div style={{ marginTop: 20 }}>
        <span style={label}>{tx('Frais par ville (facultatif)')}</span>
        <p style={{ ...muted, marginBottom: 10, fontSize: 12 }}>{tx('Remplace le frais par défaut pour cette ville. Les autres villes gardent le frais par défaut. « Gratuite » met la livraison à 0 dans cette ville.')}</p>
        {zones.map((z, i) => (
          <div key={z.cityKey} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <span style={{ flex: 1, fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>{z.cityName}</span>
            <input inputMode="decimal" aria-label={tx('Frais pour {0}', [z.cityName])} value={z.fee} placeholder="DH"
              onChange={(e) => setZones((zs) => zs.map((x, j) => (j === i ? { ...x, fee: e.target.value } : x)))} style={{ ...input, width: 110 }} />
            {validFee(z.fee) && num(z.fee) === 0
              ? <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--success)', minWidth: 64, textAlign: 'center' }}>{tx('Gratuite')}</span>
              : <button type="button" onClick={() => setZones((zs) => zs.map((x, j) => (j === i ? { ...x, fee: '0' } : x)))} style={{ ...btn('ghost'), minWidth: 64 }}>{tx('Gratuite')}</button>}
            <button type="button" aria-label={tx('Retirer {0}', [z.cityName])} onClick={() => setZones((zs) => zs.filter((_, j) => j !== i))} style={btn('ghost')}><Trash2 size={14} /></button>
          </div>
        ))}
        {zones.length > 0 && (
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, margin: '4px 0 12px', fontSize: 13.5, color: 'var(--text)', cursor: 'pointer' }}>
            <input type="checkbox" checked={zonesOnly} onChange={(e) => setZonesOnly(e.target.checked)} style={{ marginTop: 3 }} />
            <span>
              <strong>{tx('Livrer uniquement aux villes de mes zones')}</strong>
              <span style={{ ...muted, display: 'block', fontSize: 12 }}>{tx('Les clients des autres villes ne pourront pas commander.')}</span>
            </span>
          </label>
        )}
        <div style={{ position: 'relative', maxWidth: 360 }}>
          <input value={query} onChange={(e) => setQuery(e.target.value)} style={input} placeholder={cities.length ? tx('Ajouter une ville…') : tx('Chargement des villes…')} disabled={!cities.length} />
          {query.trim() !== '' && (
            <ul style={{ listStyle: 'none', margin: '4px 0 0', padding: 4, position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 5, maxHeight: 240, overflowY: 'auto', background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 10, boxShadow: '0 10px 28px rgba(0,0,0,.18)' }}>
              {results.map((c) => (
                <li key={c.key}>
                  <button type="button" onClick={() => { setZones((zs) => [...zs, { cityKey: c.key, cityName: c.name, fee: '' }]); setQuery('') }}
                    style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%', textAlign: 'start', padding: '9px 10px', background: 'none', border: 'none', color: 'var(--text)', cursor: 'pointer', fontSize: 14, borderRadius: 6 }}>
                    <Plus size={13} /> {c.name}{c.ar && <span dir="rtl" style={{ opacity: 0.6, marginInlineStart: 6 }}>{c.ar}</span>}
                  </button>
                </li>
              ))}
              {results.length === 0 && <li style={{ padding: '9px 10px', fontSize: 13, color: 'var(--text-muted)' }}>{tx('Aucune ville ne correspond.')}</li>}
            </ul>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10, marginTop: 16, flexWrap: 'wrap' }}>
        {dirty && <span style={{ fontSize: 12, color: 'var(--warning)' }}>{tx('Modifications non enregistrées')}</span>}
        <button type="button" onClick={save} disabled={saving || !dirty} style={btn('primary', saving || !dirty)}>
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} {tx('Enregistrer')}
        </button>
      </div>
    </div>
  )
}
