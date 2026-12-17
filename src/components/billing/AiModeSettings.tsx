'use client'
// Paramètres → « Confirmation par l’IA » (technical spec « AiModeSettings »): which orders the AI confirms on
// WhatsApp. Orders not sent to the AI go to « À confirmer » for the merchant to call.
import { useEffect, useState } from 'react'
import { AI_SOURCES, aiModeError, aiModePayload, fmtDh, type AiMode, type AiModeValue } from '@/lib/billing'
import { billingApi, BillingApiError } from '@/lib/billing-api'
import { tx, intlLocale } from '@/lib/i18n'
import { useBilling } from './useBilling'

const MODES: { mode: AiMode; label: string }[] = [
  { mode: 'all', label: 'Toutes les commandes' },
  { mode: 'night', label: 'La nuit seulement' },
  { mode: 'percentage', label: 'Un pourcentage des commandes' },
  { mode: 'source', label: 'Selon la provenance' },
  { mode: 'off', label: 'Désactivée' },
]
/** Values shown are values sent: a mode picked for the first time starts from these. */
function withDefaults(mode: AiMode, p: Record<string, unknown>): Record<string, unknown> {
  if (mode === 'night') return { ...p, start: p.start ?? '20:00', end: p.end ?? '08:00' }
  if (mode === 'percentage') return { ...p, pct: p.pct ?? 50 }
  if (mode === 'source') return { ...p, sources: Array.isArray(p.sources) ? p.sources : ['sellio_store'] }
  return p
}
const SOURCE_NAME: Record<string, string> = { sellio_store: 'Boutique Sellio', shopify: 'Shopify', youcan: 'YouCan', woocommerce: 'WooCommerce' }

export default function AiModeSettings() {
  const { modular, prices } = useBilling()
  const [v, setV] = useState<AiModeValue | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  useEffect(() => { if (modular) billingApi.aiMode().then((x) => setV({ mode: x.mode, params: withDefaults(x.mode, x.params ?? {}) })).catch(() => setV({ mode: 'all', params: {} })) }, [modular])
  if (!modular || !v) return null
  const p = v.params
  const set = (params: Record<string, unknown>) => setV({ ...v, params: { ...p, ...params } })

  async function save() {
    const value = aiModePayload(v!)
    const err = aiModeError(value)
    if (err) { setMsg({ ok: false, text: tx(err) }); return }
    setBusy(true); setMsg(null)
    try { setV(await billingApi.setAiMode(value)); setMsg({ ok: true, text: tx('Enregistré') }) }
    catch (e) { setMsg({ ok: false, text: e instanceof BillingApiError ? e.message : tx('Enregistrement impossible, réessayez') }) }
    finally { setBusy(false) }
  }

  const input: React.CSSProperties = { height: 36, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)' }
  return (
    <section style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 16, padding: 20, textAlign: 'start' }}>
      <div style={{ fontWeight: 700, fontSize: 15 }}>{tx('Confirmation par l’IA')}</div>
      <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
        {prices && tx('{0} par commande confirmée par l’IA sur WhatsApp.', [fmtDh(prices.aiConfirmationPriceDh, intlLocale())])}{' '}
        {tx('Les commandes que l’IA ne traite pas vont dans « À confirmer » : vous appelez le client.')}
      </div>
      <div role="radiogroup" style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14 }}>
        {MODES.map((m) => (
          <label key={m.mode} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, cursor: 'pointer' }}>
            <input type="radio" name="ai-mode" checked={v.mode === m.mode} onChange={() => setV({ mode: m.mode, params: withDefaults(m.mode, p) })} />
            {tx(m.label)}
          </label>
        ))}
      </div>
      {v.mode === 'night' && (
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 12, fontSize: 13, flexWrap: 'wrap' }}>
          {tx('De')} <input type="time" value={String(p.start ?? '20:00')} onChange={(e) => set({ start: e.target.value })} style={input} />
          {tx('à')} <input type="time" value={String(p.end ?? '08:00')} onChange={(e) => set({ end: e.target.value })} style={input} />
          <span style={{ color: 'var(--text-muted)' }}>{tx('(heure du Maroc)')}</span>
        </div>
      )}
      {v.mode === 'percentage' && (
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 12, fontSize: 13 }}>
          <input type="number" min={0} max={100} step={1} value={String(p.pct ?? 50)} onChange={(e) => set({ pct: Math.round(Number(e.target.value)) })} style={{ ...input, width: 90 }} />
          {tx('% des commandes confirmées par l’IA')}
        </div>
      )}
      {v.mode === 'source' && (
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 12, fontSize: 13 }}>
          {AI_SOURCES.map((s) => {
            const list = Array.isArray(p.sources) ? (p.sources as string[]) : []
            return (
              <label key={s} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input type="checkbox" checked={list.includes(s)} onChange={(e) => set({ sources: e.target.checked ? [...list, s] : list.filter((x) => x !== s) })} />
                {tx(SOURCE_NAME[s]!)}
              </label>
            )
          })}
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 16 }}>
        <button onClick={save} disabled={busy} style={{ height: 38, padding: '0 18px', borderRadius: 10, border: 0, background: 'var(--brand)', color: '#fff', fontWeight: 700, cursor: busy ? 'wait' : 'pointer' }}>{busy ? tx('Enregistrement…') : tx('Enregistrer')}</button>
        {msg && <span role={msg.ok ? 'status' : 'alert'} style={{ fontSize: 13, color: msg.ok ? 'var(--success)' : 'var(--destructive)' }}>{msg.text}</span>}
      </div>
    </section>
  )
}
