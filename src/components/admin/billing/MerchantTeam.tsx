'use client'
// One merchant's confirmatrice seats in the founder console: the global pricing (Prix et réglages), this merchant's
// own free seats and monthly price (empty = global), and his confirmatrices. Renders nothing before the SQL.
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Headset, Loader2, Save } from 'lucide-react'
import { Card, Badge, dateFr, btn, inputStyle } from '@/components/admin/ui'
import { adminBillingApi, type TenantTeam } from '@/lib/admin-billing-api'

const STATUS: Record<string, { label: string; tone: 'success' | 'muted' | 'warning' }> = {
  active: { label: 'Active', tone: 'success' }, invited: { label: 'Invitée', tone: 'muted' }, suspended: { label: 'Suspendue', tone: 'warning' }, disabled: { label: 'Supprimée', tone: 'muted' },
}

export default function MerchantTeam({ tenantId }: { tenantId: string }) {
  const [t, setT] = useState<TenantTeam | null>(null)
  const [missing, setMissing] = useState(false)
  const [free, setFree] = useState('')
  const [price, setPrice] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    adminBillingApi.team(tenantId).then((r) => {
      setT(r); setMissing(false)
      setFree(r.override.freeSeats == null ? '' : String(r.override.freeSeats))
      setPrice(r.override.seatPriceDh == null ? '' : String(r.override.seatPriceDh))
    }).catch(() => setMissing(true))
  }, [tenantId])
  useEffect(load, [load])
  if (missing || !t) return null

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const parse = (v: string, int: boolean) => {
      const x = v.trim() === '' ? null : Number(v.trim().replace(',', '.'))
      if (x !== null && (!Number.isFinite(x) || x < 0 || (int && !Number.isInteger(x)))) throw new Error(int ? 'Places gratuites : nombre entier positif ou vide.' : 'Prix : montant positif ou vide.')
      return x
    }
    let body: { freeSeats: number | null; seatPriceDh: number | null }
    try { body = { freeSeats: parse(free, true), seatPriceDh: parse(price, false) } } catch (err) { toast.error((err as Error).message); return }
    setBusy(true)
    try { await adminBillingApi.setTeam(tenantId, body); toast.success('Prix des confirmatrices enregistré pour ce marchand'); load() }
    catch (err) { toast.error((err as Error).message) } finally { setBusy(false) }
  }

  const live = t.members.filter((m) => m.status !== 'disabled')
  return (
    <Card title="Confirmatrices (Sellio Confirm)" icon={Headset} right={<Badge tone="muted">{live.length}</Badge>}>
      <form onSubmit={save} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--text-muted)' }}>
          Places gratuites (global {t.global.freeSeats})
          <input inputMode="numeric" value={free} placeholder={String(t.global.freeSeats)} onChange={(e) => setFree(e.target.value)} style={{ ...inputStyle, width: 120 }} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--text-muted)' }}>
          DH / mois par place en plus (global {t.global.seatPriceDh})
          <input inputMode="decimal" value={price} placeholder={String(t.global.seatPriceDh)} onChange={(e) => setPrice(e.target.value)} style={{ ...inputStyle, width: 120 }} />
        </label>
        <button type="submit" disabled={busy} style={btn('ghost')}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Enregistrer</button>
      </form>
      <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '8px 0 0' }}>Vide = le réglage global. Le nouveau prix vaut pour les places achetées ou renouvelées ensuite dans Facturation (jamais prises sur un solde).</p>
      {(t.seats?.length ?? 0) > 0 && (
        <div style={{ fontSize: 13, marginTop: 10 }}>
          <b>Places payées : {t.seats!.length}</b>
          <ul style={{ listStyle: 'none', padding: 0, margin: '6px 0 0', display: 'flex', flexDirection: 'column', gap: 4 }}>
            {t.seats!.map((p) => <li key={p.id} style={{ color: 'var(--text-muted)' }}>{p.holder ?? 'Libre'} · jusqu’au {dateFr(p.paidUntil)}</li>)}
          </ul>
        </div>
      )}
      {live.length > 0 && (
        <ul style={{ listStyle: 'none', padding: 0, margin: '12px 0 0', display: 'flex', flexDirection: 'column', gap: 6 }}>
          {live.map((m) => (
            <li key={m.id} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, flexWrap: 'wrap' }}>
              <b>{m.name}</b>
              <Badge tone={STATUS[m.status]?.tone ?? 'muted'}>{STATUS[m.status]?.label ?? m.status}</Badge>
              <span style={{ color: 'var(--text-muted)' }}>{m.seatFree ? 'Gratuite' : m.paidUntil ? `Payée jusqu’au ${dateFr(m.paidUntil)}` : 'Payante'}{m.lastSeenAt ? ` · vue ${dateFr(m.lastSeenAt)}` : ''}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
