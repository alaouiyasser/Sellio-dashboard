'use client'
// Facturation (modular billing, technical spec « Dashboard » → billing/page.tsx): the three wallets with
// « Recharger », the plan (renew, switch), and every movement of the wallets. Every payment goes through the
// cart (RechargeDialog): one transfer for all that is in it. With the legacy billing the
// merchant is sent to the credits page, which stays until the cleanup PR.
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import PageHeader from '@/components/layout/PageHeader'
import { useBilling } from '@/components/billing/useBilling'
import RechargeDialog, { WALLET_NAME, type CartPlan } from '@/components/billing/RechargeDialog'
import PlanPicker, { planPrice } from '@/components/billing/PlanPicker'
import { billingApi } from '@/lib/billing-api'
import { fmtDh, ledgerAmount, ledgerLabel, PLAN_NAME, WALLET_KINDS, type LedgerRow, type WalletKind } from '@/lib/billing'
import { tx, intlLocale } from '@/lib/i18n'
import { fmtDate, fmtDateTime } from '@/lib/tz'

const STATE_TEXT: Record<string, string> = { none: 'Aucune formule', setup: 'En attente d’activation', active: 'Active', grace: 'Expirée (délai de grâce)', blocked: 'Bloquée' }

export default function BillingPage() {
  const { state, modular, prices, reload } = useBilling()
  // The cart, open with one wallet already in it, or the plan's months (undefined: closed).
  const [recharge, setRecharge] = useState<{ kind: WalletKind | null; months: number } | undefined>(undefined)
  const [kind, setKind] = useState<WalletKind | ''>('')
  const [rows, setRows] = useState<LedgerRow[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const loc = intlLocale()

  // /billing?recharge=actions opens the cart with that wallet in it (links of the banner and the alerts);
  // /billing?pay=plan with a month of the plan (the plan's banners).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const k = q.get('recharge')
    if (k && (WALLET_KINDS as readonly string[]).includes(k)) setRecharge({ kind: k as WalletKind, months: 0 })
    else if (q.get('pay') === 'plan') setRecharge({ kind: null, months: 1 })
  }, [])

  const load = useCallback(async (more: boolean) => {
    setLoading(true)
    try {
      const r = await billingApi.ledger({ kind, cursor: more ? cursor : null, limit: 50 })
      setRows((old) => (more ? [...old, ...r.rows] : r.rows)); setCursor(r.nextCursor)
    } catch { if (!more) setRows([]) } finally { setLoading(false) }
  }, [kind, cursor])
  useEffect(() => { if (modular) void load(false) }, [modular?.model, kind]) // eslint-disable-line react-hooks/exhaustive-deps

  if (state?.model === 'legacy') return (
    <div style={{ padding: 24 }}>
      <PageHeader title={tx('Facturation')} />
      <p style={{ marginTop: 16 }}>{tx('Votre compte utilise encore les crédits.')} <Link href="/credits" style={{ color: 'var(--brand)', fontWeight: 600 }}>{tx('Voir mes crédits')}</Link></p>
      {state.wallets && (
        // Flag off again after the launch (rollback): the prepaid balances stay visible, nothing is taken from them.
        <div style={{ marginTop: 16, padding: 16, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--card)', textAlign: 'start' }}>
          <div style={{ fontSize: 14, fontWeight: 700 }}>{tx('Vos soldes prépayés')}</div>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>{tx('Ils sont gardés tels quels. L’équipe Sellio vous contacte pour les rembourser ou les convertir.')}</div>
          <ul style={{ listStyle: 'none', margin: '10px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
            <li>{tx(WALLET_NAME.ai_confirmation)} : <b>{fmtDh(state.wallets.ai_confirmation, loc)}</b></li>
            <li>{tx(WALLET_NAME.actions)} : <b>{tx('{0} actions', [new Intl.NumberFormat(loc).format(state.wallets.actions)])}</b></li>
            {state.wallets.site_commission !== 0 && <li>{tx(WALLET_NAME.site_commission)} : <b>{fmtDh(state.wallets.site_commission, loc)}</b></li>}
          </ul>
        </div>
      )}
    </div>
  )
  if (!modular || !prices) return <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>{tx('Chargement...')}</div>

  const w = modular.wallets
  const sub = modular.banner.subscription
  const plan = modular.subscription?.plan ?? null
  const flat = plan === 'site_flat'
  // Months of the plan can go in the cart: Essentiel and Site forfait, once activated, no transfer declared alone.
  const subPrice = Number(modular.subscription?.price_dh ?? (plan === 'essentiel' ? prices.plans.essentiel : plan === 'site_flat' ? prices.plans.site_flat : 0))
  const cartPlan: CartPlan | null = (plan === 'essentiel' || plan === 'site_flat') && sub.state !== 'setup' && !sub.paymentDeclared && subPrice > 0
    ? { plan, priceDh: subPrice } : null
  const card: React.CSSProperties = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 16, padding: 20, textAlign: 'start' }
  const walletCards: { kind: WalletKind; main: string; second?: string; note?: string; show: boolean }[] = [
    { kind: 'ai_confirmation', main: tx('{0} confirmations', [w.aiConfirmationsLeft]), second: fmtDh(w.ai_confirmation, loc), show: true },
    { kind: 'actions', main: tx('{0} actions', [new Intl.NumberFormat(loc).format(w.actions)]), second: tx('{0} par action', [fmtDh(prices.actionPriceDh, loc)]), show: true },
    { kind: 'site_commission', main: fmtDh(w.site_commission, loc), note: flat ? tx('Gelé : rien n’est prélevé en Site forfait') : undefined, show: plan === 'site_pct' || plan === 'site_flat' || w.site_commission !== 0 },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <PageHeader title={tx('Facturation')} subtitle={tx('Vos soldes, votre formule et chaque mouvement')} />
      <div style={{ flex: 1, overflow: 'auto', padding: 24, display: 'flex', flexDirection: 'column', gap: 20 }}>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 14 }}>
          {walletCards.filter((c) => c.show).map((c) => (
            <div key={c.kind} style={card}>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx(WALLET_NAME[c.kind])}</div>
              <div style={{ fontSize: 28, fontWeight: 800, marginTop: 6 }}>{c.main}</div>
              {c.second && <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>{c.second}</div>}
              {c.note && <div style={{ fontSize: 12, color: 'var(--warning)', marginTop: 6 }}>{c.note}</div>}
              <button onClick={() => setRecharge({ kind: c.kind, months: 0 })} style={{ marginTop: 14, height: 38, width: '100%', borderRadius: 10, border: 0, background: 'var(--brand)', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>{tx('Recharger')}</button>
            </div>
          ))}
        </div>

        <section style={card}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ fontWeight: 700, fontSize: 15, flex: 1 }}>{tx('Votre formule')}</div>
            <span style={{ fontSize: 12, fontWeight: 700, color: sub.state === 'active' ? 'var(--success)' : sub.state === 'setup' ? 'var(--warning)' : 'var(--destructive)' }}>{tx(STATE_TEXT[sub.state] ?? sub.state)}</span>
          </div>
          {plan && (
            <div style={{ fontSize: 14, marginTop: 6 }}>
              <b>{tx(PLAN_NAME[plan])}</b> · {planPrice(plan, prices, loc)}
              {sub.periodEnd && <span style={{ color: 'var(--text-muted)' }}> · {tx('jusqu’au {0}', [fmtDate(sub.periodEnd)])}</span>}
              {plan === 'site_pct' && modular.siteWelcomeLeft > 0 && <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>{tx('{0} commande(s) de bienvenue sans commission', [modular.siteWelcomeLeft])}</div>}
            </div>
          )}
          {modular.banner.pendingPlanChange && (
            <div style={{ fontSize: 13, color: 'var(--warning)', marginTop: 8 }}>
              {modular.banner.pendingPlanChange.from
                ? tx('Passe en {0} le {1}', [tx(PLAN_NAME[modular.banner.pendingPlanChange.plan]), fmtDate(modular.banner.pendingPlanChange.from)])
                : tx('Demande de passage en {0} : en attente de l’équipe Sellio', [tx(PLAN_NAME[modular.banner.pendingPlanChange.plan])])}
            </div>
          )}
          {(plan === 'essentiel' || plan === 'site_flat') && sub.state !== 'setup' && (
            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>{tx('Renouveler')}</div>
              {sub.paymentDeclared
                ? <div style={{ fontSize: 13, color: 'var(--warning)' }}>{tx('Virement déclaré : en attente de validation par l’équipe Sellio.')}</div>
                : cartPlan && (<>
                  <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 8 }}>{tx('Payez un ou plusieurs mois, seuls ou avec vos recharges, en un seul virement.')}</div>
                  <button onClick={() => setRecharge({ kind: null, months: 1 })} style={{ height: 42, padding: '0 18px', borderRadius: 10, border: 0, background: 'var(--brand)', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>{tx('Payer l’abonnement')}</button>
                </>)}
            </div>
          )}
          <div style={{ marginTop: 18 }}>
            <PlanPicker prices={prices} current={plan} pending={sub.state === 'setup'} signupHasSite={modular.signupHasSite} onDone={reload} />
          </div>
        </section>

        <section style={{ ...card, padding: 0, overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 20px', borderBottom: '1px solid var(--border)', flexWrap: 'wrap' }}>
            <div style={{ fontWeight: 700, fontSize: 14, flex: 1 }}>{tx('Mouvements')}</div>
            <select value={kind} onChange={(e) => setKind(e.target.value as WalletKind | '')} style={{ height: 34, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', padding: '0 8px' }}>
              <option value="">{tx('Tous les soldes')}</option>
              {WALLET_KINDS.map((k) => <option key={k} value={k}>{tx(WALLET_NAME[k])}</option>)}
            </select>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 560 }}>
              <thead>
                <tr style={{ background: 'var(--sidebar)' }}>
                  {[tx('Date'), tx('Mouvement'), tx('Commande'), tx('Montant'), tx('Solde après')].map((h) => (
                    <th key={h} style={{ padding: '10px 16px', textAlign: 'start', fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && !loading && <tr><td colSpan={5} style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>{tx('Aucun mouvement')}</td></tr>}
                {rows.map((r) => {
                  const a = Number(r.amount)
                  return (
                    <tr key={r.id} style={{ borderTop: '1px solid var(--border)' }}>
                      <td style={{ padding: '11px 16px', fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{fmtDateTime(r.created_at)}</td>
                      <td style={{ padding: '11px 16px', fontSize: 13 }}>{tx(ledgerLabel(r.reason))}<div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{tx(WALLET_NAME[r.kind])}</div></td>
                      <td style={{ padding: '11px 16px', fontSize: 12 }}>{r.order_id ? <Link href={`/orders/${r.order_id}`} style={{ color: 'var(--brand)' }}>{tx('Voir')}</Link> : '—'}</td>
                      <td style={{ padding: '11px 16px', fontSize: 13, fontWeight: 700, color: a > 0 ? 'var(--success)' : a < 0 ? 'var(--destructive)' : 'var(--text-muted)', whiteSpace: 'nowrap' }}>{ledgerAmount(r, loc)}</td>
                      <td style={{ padding: '11px 16px', fontSize: 13, whiteSpace: 'nowrap' }}>{r.kind === 'actions' ? new Intl.NumberFormat(loc).format(Number(r.balance_after)) : fmtDh(r.balance_after, loc)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {(loading || cursor) && (
            <div style={{ padding: 14, textAlign: 'center' }}>
              {loading ? <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>{tx('Chargement...')}</span>
                : <button onClick={() => load(true)} style={{ height: 34, padding: '0 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text)', cursor: 'pointer' }}>{tx('Voir plus')}</button>}
            </div>
          )}
        </section>
      </div>
      {recharge !== undefined && (
        <RechargeDialog prices={prices} initialKind={recharge.kind} plan={cartPlan} initialMonths={recharge.months}
          kinds={walletCards.filter((c) => c.show).map((c) => c.kind)} onClose={() => setRecharge(undefined)} onSent={reload} />
      )}
    </div>
  )
}
