'use client'
// « Synchro du stock » under a connected Shopify or YouCan store (modular billing, technical spec « Re-consent
// flow »): stores connected before the stock scopes approve Sellio again (« Activer la synchro du stock »), the
// API turns the sync on when the scopes come back. Once on: what the nightly check found and the updates that
// could not be sent. Shopify stays the source of truth: Sellio only sends what changes in Sellio after the order
// (quantity changed, real cancel, « Colis reçu »).
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Boxes, Loader2, RefreshCw, AlertTriangle } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { useBilling } from '@/components/billing/useBilling'
import { startShopifyConnect, startYouCanConnect } from '@/lib/integrations-api'
import { alertText, latestAlerts, stockSyncState, type StockAlert, type StockProvider } from '@/lib/stock-sync'
import { tx } from '@/lib/i18n'
import { fmtDate } from '@/lib/tz'

export default function StockSyncPanel({ tenantId, provider, shopDomain }: { tenantId: string; provider: StockProvider; shopDomain?: string }) {
  const { modular } = useBilling()
  const [stockSync, setStockSync] = useState<boolean | null>(null)
  const [alerts, setAlerts] = useState<StockAlert[]>([])
  const [failed, setFailed] = useState(0)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!modular) return
    const db = createClient()
    let alive = true
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString()
    Promise.all([
      db.from('tenant_integrations').select('stock_sync').eq('tenant_id', tenantId).eq('provider', provider).maybeSingle(),
      db.from('stock_reconciliation_alerts').select('id, provider, external_variant_id, platform_actual, run_date').eq('tenant_id', tenantId).eq('provider', provider).order('run_date', { ascending: false }).limit(100),
      db.from('stock_sync_events').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).eq('provider', provider).eq('status', 'failed').gte('created_at', since),
    ]).then(([i, a, f]) => {
      if (!alive) return
      setStockSync(typeof i.data?.stock_sync === 'boolean' ? i.data.stock_sync : null)
      setAlerts(latestAlerts((a.data as StockAlert[] | null) ?? []))
      setFailed(f.count ?? 0)
    }).catch(() => {})
    return () => { alive = false }
  }, [modular, tenantId, provider])

  if (!modular) return null
  const state = stockSyncState(provider, stockSync, modular.banner.reconnectApps)
  if (state === 'hidden') return null

  async function reconnect() {
    if (provider === 'shopify' && !shopDomain) { toast.error(tx('Adresse de la boutique Shopify inconnue : reconnectez-la depuis « Modifier ».')); return }
    setBusy(true)
    try {
      window.location.href = provider === 'shopify' ? await startShopifyConnect(tenantId, shopDomain!, 'integrations') : await startYouCanConnect(tenantId, 'integrations')
    } catch (e) { toast.error((e as Error).message || tx('Connexion impossible')); setBusy(false) }
  }

  const box: React.CSSProperties = { width: '100%', borderTop: '1px solid var(--border)', paddingTop: 12, marginTop: 4, textAlign: 'start' }
  const name = provider === 'shopify' ? 'Shopify' : 'YouCan'
  if (state === 'reconnect') return (
    <div style={box}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}><Boxes size={15} /> {tx('Synchro du stock')}</div>
      <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '4px 0 10px', lineHeight: 1.5 }}>
        {tx('Approuvez à nouveau Sellio sur {0} pour l’accès au stock. Ensuite, Sellio met à jour votre stock quand une quantité change, quand une commande est annulée et quand un retour est reçu.', [name])}
      </p>
      <button type="button" onClick={reconnect} disabled={busy} style={{ height: 36, padding: '0 14px', borderRadius: 9, border: 0, background: 'var(--brand)', color: '#fff', fontWeight: 650, fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
        {busy ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} {tx('Activer la synchro du stock')}
      </button>
    </div>
  )
  return (
    <div style={box}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13, color: '#16a34a' }}><Boxes size={15} /> {tx('Synchro du stock active')}</div>
      {failed > 0 && (
        <div style={{ fontSize: 12.5, color: 'var(--destructive)', marginTop: 6 }}>
          <AlertTriangle size={13} style={{ verticalAlign: -2, marginInlineEnd: 5 }} />{tx('{0} mise(s) à jour du stock non envoyée(s) ces 30 derniers jours : vérifiez ces articles sur {1}.', [failed, name])}
        </div>
      )}
      {alerts.length > 0 && (
        <div style={{ marginTop: 8 }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('Contrôle de nuit du {0} : à vérifier sur {1}', [fmtDate(`${alerts[0].run_date}T12:00:00Z`), name])}</div>
          <ul style={{ listStyle: 'none', margin: '4px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
            {alerts.map((a) => {
              const t = alertText(a)
              return <li key={a.id} style={{ fontSize: 12.5 }}><code style={{ fontSize: 12 }}>{tx('Variante {0}', [a.external_variant_id])}</code> · {tx(t.msg, t.vars)}</li>
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
