'use client'
// Full-page screen while the subscription is blocked (402 SUBSCRIPTION_BLOCKED): plan, amount due and the
// cart with one month of the plan in it (one transfer, more months or recharges can be added). Every page shows
// it except Billing; Logout stays in the menu.
import { useState } from 'react'
import RechargeDialog from './RechargeDialog'
import { Lock } from 'lucide-react'
import { fmtDh, PLAN_NAME, type Banner, type Prices } from '@/lib/billing'
import { billingApi, BillingApiError } from '@/lib/billing-api'
import { tx, intlLocale } from '@/lib/i18n'
import Link from 'next/link'

export function PaymentForm({ onDone, cta }: { onDone: () => void; cta?: string }) {
  const [ref, setRef] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  async function send() {
    if (ref.trim().length < 3) { setMsg({ ok: false, text: tx('Indiquez la référence du virement') }); return }
    setBusy(true); setMsg(null)
    try { await billingApi.declarePayment(ref); setMsg({ ok: true, text: tx('Virement déclaré : en attente de validation par l’équipe Sellio.') }); onDone() }
    catch (e) { setMsg({ ok: false, text: e instanceof BillingApiError ? e.message : tx('Envoi impossible, réessayez') }) }
    finally { setBusy(false) }
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, textAlign: 'start' }}>
      <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('Référence du virement')}</label>
      <div style={{ display: 'flex', gap: 8 }}>
        <input value={ref} onChange={(e) => setRef(e.target.value)} maxLength={100} style={{ flex: 1, height: 40, padding: '0 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)' }} />
        <button onClick={send} disabled={busy} style={{ height: 40, padding: '0 16px', borderRadius: 10, border: 0, background: 'var(--brand)', color: '#fff', fontWeight: 700, cursor: busy ? 'wait' : 'pointer' }}>{busy ? tx('Envoi…') : (cta ?? tx('Envoyer'))}</button>
      </div>
      {msg && <div role={msg.ok ? 'status' : 'alert'} style={{ fontSize: 13, color: msg.ok ? 'var(--success)' : 'var(--destructive)' }}>{msg.text}</div>}
    </div>
  )
}

export default function SubscriptionBlock({ banner, prices, priceDh, onDone }: { banner: Banner; prices: Prices | null; priceDh?: number | string | null; onDone: () => void }) {
  const s = banner.subscription
  const listed = s.plan === 'essentiel' ? prices?.plans.essentiel : s.plan === 'site_flat' ? prices?.plans.site_flat : null
  // The subscription's own price (what the database charges for a month), else today's list price.
  const due = priceDh != null && Number(priceDh) > 0 ? Number(priceDh) : listed
  const [cart, setCart] = useState(false)
  return (
    <div style={{ minHeight: '70vh', display: 'grid', placeItems: 'center', padding: 24 }}>
      <div style={{ width: '100%', maxWidth: 460, padding: 24, borderRadius: 16, background: 'var(--card)', border: '1px solid var(--border)', textAlign: 'center' }}>
        <Lock size={32} color="var(--destructive)" />
        <div style={{ fontSize: 18, fontWeight: 800, marginTop: 10 }}>{tx('Compte bloqué : abonnement à renouveler')}</div>
        <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 6 }}>
          {s.plan ? tx('Formule {0}', [tx(PLAN_NAME[s.plan])]) : ''}{typeof due === 'number' ? ` · ${tx('Montant dû : {0}', [fmtDh(due, intlLocale())])}` : ''}
        </div>
        <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 6 }}>{tx('Vos commandes sont gardées et repartent dès que le paiement est validé.')}</div>
        <div style={{ marginTop: 16 }}>
          {s.paymentDeclared
            ? <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--warning)' }}>{tx('Virement déclaré : en attente de validation par l’équipe Sellio.')}</div>
            : prices && (s.plan === 'essentiel' || s.plan === 'site_flat') && typeof due === 'number' && due > 0
              ? <button onClick={() => setCart(true)} style={{ height: 44, padding: '0 20px', borderRadius: 10, border: 0, background: 'var(--brand)', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>{tx('Payer l’abonnement')}</button>
              : <PaymentForm onDone={onDone} />}
        </div>
        {cart && prices && (s.plan === 'essentiel' || s.plan === 'site_flat') && typeof due === 'number' && (
          <RechargeDialog prices={prices} plan={{ plan: s.plan, priceDh: due }} initialMonths={1} kinds={['ai_confirmation', 'actions']}
            onClose={() => setCart(false)} onSent={onDone} />
        )}
        <Link href="/billing" style={{ display: 'inline-block', marginTop: 14, fontSize: 13, color: 'var(--brand)', fontWeight: 600 }}>{tx('Voir la facturation')}</Link>
      </div>
    </div>
  )
}
