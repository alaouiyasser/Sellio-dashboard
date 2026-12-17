'use client'
// Choosing a plan (technical spec « PlanPicker »): full screen while the merchant has none, then « En attente
// d’activation » until the founder activates it. On the Billing page it also switches plans:
//   Site % ↔ Site 189 DH: on the 1st of next month;
//   Site → Essentiel: at once, after a typed confirmation (paid Site days not refunded; refused while the store is online);
//   Essentiel → Site: a request the founder approves.
import { useState } from 'react'
import { Check, Clock } from 'lucide-react'
import { fmtDh, pctText, plansOffered, PLAN_NAME, type Plan, type Prices } from '@/lib/billing'
import { billingApi, BillingApiError } from '@/lib/billing-api'
import { tx, intlLocale } from '@/lib/i18n'

export function planPrice(p: Plan, prices: Prices, loc = intlLocale()): string {
  if (p === 'site_pct') return tx('{0} par commande de votre boutique', [pctText(prices.siteCommissionRate, loc)])
  return tx('{0} / mois', [fmtDh(p === 'essentiel' ? prices.plans.essentiel : prices.plans.site_flat, loc)])
}
const BLURB: Record<Plan, string> = {
  essentiel: 'Pour votre propre site (Shopify, YouCan, WooCommerce) : confirmation, envoi au transporteur, suivi.',
  site_pct: 'Votre boutique Sellio, sans abonnement : une petite commission sur chaque commande reçue sur votre boutique.',
  site_flat: 'Votre boutique Sellio à prix fixe chaque mois, sans commission.',
}

export default function PlanPicker({ prices, current, pending, signupHasSite, onDone }: {
  prices: Prices; current: Plan | null; pending?: boolean; signupHasSite: boolean | null; onDone: () => void
}) {
  const [busy, setBusy] = useState<Plan | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<{ plan: Plan; message: string } | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const plans: Plan[] = current ? ['essentiel', 'site_pct', 'site_flat'] : plansOffered(signupHasSite)

  async function choose(plan: Plan, confirmWord?: string) {
    setBusy(plan); setError(null)
    try {
      const r = await billingApi.choosePlan(plan, confirmWord)
      setConfirm(null)
      setDone(r.action === 'upgrade_requested' ? tx('Demande envoyée : l’équipe Sellio vous appelle pour activer la formule Site.')
        : r.action === 'switch_requested' ? tx('Changement prévu le 1er du mois prochain.')
        : r.action === 'switch_cleared' ? tx('Changement annulé : vous gardez votre formule.')
        : r.action === 'switched_to_essentiel' ? tx('Vous êtes maintenant en Essentiel.')
        : tx('Formule choisie : l’équipe Sellio vous appelle pour l’activer.'))
      onDone()
    } catch (e) {
      if (e instanceof BillingApiError && e.code === 'CONFIRM_REQUIRED') setConfirm({ plan, message: e.message })
      else setError(e instanceof BillingApiError ? e.message : tx('Impossible pour le moment, réessayez'))
    } finally { setBusy(null) }
  }

  if (pending) return (
    <div style={{ padding: 20, borderRadius: 16, border: '1px solid var(--border)', background: 'var(--card)', display: 'flex', gap: 12, alignItems: 'center' }}>
      <Clock size={22} color="var(--warning)" />
      <div style={{ textAlign: 'start' }}>
        <div style={{ fontWeight: 700 }}>{tx('En attente d’activation')}</div>
        <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>{tx('L’équipe Sellio vous appelle pour activer votre formule.')}</div>
      </div>
    </div>
  )

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
        {plans.map((p) => {
          const isCurrent = p === current
          return (
            <div key={p} style={{ padding: 18, borderRadius: 16, background: 'var(--card)', textAlign: 'start',
              border: `1px solid ${isCurrent ? 'var(--brand)' : 'var(--border)'}`, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontWeight: 700, fontSize: 15 }}>{tx(PLAN_NAME[p])}</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--brand)' }}>{planPrice(p, prices)}</div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)', flex: 1 }}>{tx(BLURB[p])}</div>
              {isCurrent ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: 'var(--success)' }}><Check size={16} />{tx('Votre formule')}</div>
              ) : (
                <button onClick={() => choose(p)} disabled={!!busy} style={{ height: 40, borderRadius: 10, border: 0, background: 'var(--brand)', color: '#fff', fontWeight: 700, cursor: busy ? 'wait' : 'pointer', opacity: busy && busy !== p ? 0.6 : 1 }}>
                  {busy === p ? tx('Envoi…') : current ? tx('Changer pour cette formule') : tx('Choisir')}
                </button>
              )}
            </div>
          )
        })}
      </div>
      {confirm && (
        <div role="alertdialog" style={{ marginTop: 12, padding: 14, borderRadius: 12, border: '1px solid var(--warning)', background: 'color-mix(in srgb, var(--warning) 10%, var(--card))', textAlign: 'start' }}>
          <div style={{ fontSize: 13 }}>{confirm.message}</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <button onClick={() => choose(confirm.plan, 'essentiel_now')} disabled={!!busy} style={{ height: 36, padding: '0 14px', borderRadius: 10, border: 0, background: 'var(--warning)', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>{tx('Confirmer le passage à l’Essentiel')}</button>
            <button onClick={() => setConfirm(null)} style={{ height: 36, padding: '0 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text)', cursor: 'pointer' }}>{tx('Annuler')}</button>
          </div>
        </div>
      )}
      {done && <div role="status" style={{ marginTop: 12, fontSize: 13, color: 'var(--success)', fontWeight: 600 }}>{done}</div>}
      {error && <div role="alert" style={{ marginTop: 12, fontSize: 13, color: 'var(--destructive)' }}>{error}</div>}
    </div>
  )
}
