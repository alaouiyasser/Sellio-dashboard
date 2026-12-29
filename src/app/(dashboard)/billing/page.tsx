'use client'
// Facturation (modular billing, technical spec « Dashboard » → billing/page.tsx): the three wallets with
// « Recharger », the plan (renew, switch), the confirmatrice places (buy, renew), and every movement of the wallets. Every payment goes through the
// cart (RechargeDialog): one transfer for all that is in it. With the legacy billing the
// merchant is sent to the credits page, which stays until the cleanup PR.
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import PageHeader from '@/components/layout/PageHeader'
import { useBilling } from '@/components/billing/useBilling'
import RechargeDialog, { WALLET_NAME, type CartPlan, type CartSeats } from '@/components/billing/RechargeDialog'
import PriceSimulator from '@/components/billing/PriceSimulator'
import { Calculator } from 'lucide-react'
import { teamApi, type TeamOverview } from '@/lib/confirm-api'
import { casablancaToday, seatsToRenew } from '@/lib/confirm'
import PlanPicker, { planPrice } from '@/components/billing/PlanPicker'
import { billingApi } from '@/lib/billing-api'
import { fmtDh, ledgerAmount, ledgerLabel, PLAN_NAME, WALLET_KINDS, type LedgerRow, type WalletKind } from '@/lib/billing'
import { tx, intlLocale } from '@/lib/i18n'
import { fmtDate, fmtDateTime } from '@/lib/tz'

const STATE_TEXT: Record<string, string> = { none: 'Aucune formule', setup: 'En attente d’activation', active: 'Active', grace: 'Expirée (délai de grâce)', blocked: 'Bloquée' }

export default function BillingPage() {
  const { state, modular, prices, reload } = useBilling()
  // The cart, open with one wallet already in it, or the plan's months (undefined: closed).
  const [recharge, setRecharge] = useState<{ kind: WalletKind | null; months: number; seats?: { newSeats: number; renewIds: string[] }; amounts?: Partial<Record<WalletKind, number>> } | undefined>(undefined)
  // The pricing simulator (« Voir le simulateur », 29 Dec 2026).
  const [sim, setSim] = useState(false)
  // Confirmatrice places (null: not loaded, or the SQL has not run / places are free for this account).
  const [team, setTeam] = useState<TeamOverview | null>(null)
  // /billing?team=1 (Équipe « Acheter une place », the place reminders): once the places are known, the cart opens
  // on them, with the places ended or ending soon ticked for renewal, else one new place. Once per visit.
  const teamAsked = useRef(false)
  const loadTeam = useCallback(async () => {
    let t: TeamOverview | null = null
    try { t = await teamApi.overview() } catch { t = null }
    setTeam(t)
    if (t?.pricing.billed && !teamAsked.current && new URLSearchParams(window.location.search).get('team') === '1') {
      teamAsked.current = true
      const renew = seatsToRenew(t.seats.paid, casablancaToday()).map((p) => p.id)
      setRecharge({ kind: null, months: 0, seats: { newSeats: renew.length ? 0 : 1, renewIds: renew } })
    }
  }, [])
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
  useEffect(() => { if (modular) void loadTeam() }, [modular?.model]) // eslint-disable-line react-hooks/exhaustive-deps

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
  // After the founder's activation, a monthly plan just chosen (setup) is paid right away: its first month goes in the cart.
  const activated = !!modular.accountActivated
  const cartPlan: CartPlan | null = (plan === 'essentiel' || plan === 'site_flat') && (sub.state !== 'setup' || activated) && !sub.paymentDeclared && subPrice > 0
    ? { plan, priceDh: subPrice } : null
  const card: React.CSSProperties = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 16, padding: 20, textAlign: 'start' }
  const cartSeats: CartSeats | null = team?.pricing.billed ? { priceDh: team.pricing.seatPriceDh, seats: team.seats.paid } : null
  const today = casablancaToday()
  function openPlanPayment() { setRecharge({ kind: null, months: 1 }) }
  const walletCards: { kind: WalletKind; main: string; second?: string; note?: string; show: boolean }[] = [
    { kind: 'ai_confirmation', main: tx('{0} confirmations', [w.aiConfirmationsLeft]), second: fmtDh(w.ai_confirmation, loc), show: true },
    { kind: 'actions', main: tx('{0} actions', [new Intl.NumberFormat(loc).format(w.actions)]), second: tx('{0} par action', [fmtDh(prices.actionPriceDh, loc)]), show: true },
    { kind: 'site_commission', main: fmtDh(w.site_commission, loc), note: flat ? tx('Gelé : rien n’est prélevé en Site forfait') : undefined, show: plan === 'site_pct' || plan === 'site_flat' || w.site_commission !== 0 },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <PageHeader title={tx('Facturation')} subtitle={tx('Vos soldes, votre formule et chaque mouvement')} />
      <div style={{ flex: 1, overflow: 'auto', padding: 24, display: 'flex', flexDirection: 'column', gap: 20 }}>

        {/* The plan first, then the balances (founder, 26 Dec 2026): a merchant with no plan chooses it here without scrolling. */}
        <section style={card} data-guide="plan">
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ fontWeight: 700, fontSize: 15, flex: 1 }}>{tx('Votre formule')}</div>
            <span style={{ fontSize: 12, fontWeight: 700, color: sub.state === 'active' ? 'var(--success)' : sub.state === 'setup' ? 'var(--warning)' : 'var(--destructive)' }}>{tx(sub.state === 'setup' && activated && plan !== 'site_pct' ? (sub.paymentDeclared ? 'Paiement en vérification' : 'Paiement à faire') : (STATE_TEXT[sub.state] ?? sub.state))}</span>
          </div>
          {plan && (
            <div style={{ fontSize: 14, marginTop: 6 }}>
              <b>{tx(PLAN_NAME[plan])}</b> · {planPrice(plan, prices, loc)}
              {sub.periodEnd && <span style={{ color: 'var(--text-muted)' }}> · {tx('jusqu’au {0}', [fmtDate(sub.periodEnd)])}</span>}
              {plan === 'site_pct' && modular.siteWelcomeLeft > 0 && <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>{tx('{0} commande(s) de bienvenue sans commission', [modular.siteWelcomeLeft])}</div>}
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
            {/* The plan, a choice waiting for activation or a planned change: change it or cancel it from here. */}
            <PlanPicker prices={prices} current={plan} state={sub.state} pendingPlan={modular.banner.pendingPlanChange?.plan ?? null}
              pendingFrom={modular.banner.pendingPlanChange?.from ?? null} periodEnd={sub.periodEnd} paymentDeclared={sub.paymentDeclared} nextChangeAt={sub.nextChangeAt ?? null}
              signupHasSite={modular.signupHasSite} activated={activated} onPay={openPlanPayment} onDone={reload} />
          </div>
        </section>

        {/* What a month costs for the merchant's volume, at the current prices. */}
        <section style={{ ...card, display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', padding: 16 }}>
          <div style={{ width: 40, height: 40, borderRadius: 12, display: 'grid', placeItems: 'center', background: 'color-mix(in srgb, var(--brand) 12%, var(--card))', color: 'var(--brand)', flexShrink: 0 }}><Calculator size={20} /></div>
          <div style={{ flex: '1 1 200px', minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 15 }}>{tx('Combien allez-vous payer ?')}</div>
            <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>{tx('Calculez votre coût par mois selon votre volume, aux prix actuels.')}</div>
          </div>
          <button onClick={() => setSim(true)} style={{ height: 42, padding: '0 18px', borderRadius: 10, border: '1px solid var(--brand)', background: 'transparent', color: 'var(--brand)', fontWeight: 700, cursor: 'pointer', flex: '0 0 auto' }}>{tx('Voir le simulateur')}</button>
        </section>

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

        {cartSeats && team && (
          <section style={card}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ fontWeight: 700, fontSize: 15, flex: 1 }}>{tx('Utilisateurs (équipe)')}</div>
              <Link href="/equipe" style={{ fontSize: 13, color: 'var(--brand)', fontWeight: 600 }}>{tx('Voir l’équipe')}</Link>
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
              {tx('{0} place(s) gratuite(s), puis {1} par place et par mois. Payées ici, avec vos autres options : jamais prises sur un solde.', [team.pricing.freeSeats, fmtDh(team.pricing.seatPriceDh, loc)])}
            </div>
            {team.seats.paid.length > 0 && (
              <ul style={{ listStyle: 'none', margin: '12px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {team.seats.paid.map((p) => {
                  const soon = seatsToRenew([p], today).length > 0
                  return (
                    <li key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, padding: '8px 12px', borderRadius: 10, border: '1px solid var(--border)' }}>
                      <span style={{ flex: 1 }}>{p.member ? tx('Place de {0}', [p.member.name]) : tx('Place libre')}</span>
                      <span style={{ fontWeight: 600, color: !p.active ? 'var(--destructive)' : soon ? 'var(--warning)' : 'var(--text-muted)' }}>
                        {p.active ? tx('jusqu’au {0}', [fmtDate(p.paid_until)]) : tx('terminée le {0}', [fmtDate(p.paid_until)])}
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
            {team.seats.pending.map((t) => (
              <div key={t.id} style={{ fontSize: 13, color: 'var(--warning)', marginTop: 10 }}>
                {tx('Virement déclaré pour {0} place(s) ({1} mois, {2}) : en attente de validation par l’équipe Sellio.', [t.newSeats + t.renewSeats, t.months, fmtDh(t.amountDh, loc)])}
              </div>
            ))}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
              <button onClick={() => setRecharge({ kind: null, months: 0, seats: { newSeats: 1, renewIds: [] } })} style={{ height: 42, padding: '0 18px', borderRadius: 10, border: 0, background: 'var(--brand)', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>{tx('Acheter des places')}</button>
              {team.seats.paid.length > 0 && (
                <button onClick={() => { const r = seatsToRenew(team.seats.paid, today).map((p) => p.id); setRecharge({ kind: null, months: 0, seats: { newSeats: 0, renewIds: r.length ? r : team.seats.paid.map((p) => p.id) } }) }}
                  style={{ height: 42, padding: '0 18px', borderRadius: 10, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text)', fontWeight: 700, cursor: 'pointer' }}>{tx('Renouveler des places')}</button>
              )}
            </div>
          </section>
        )}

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
        <RechargeDialog prices={prices} initialKind={recharge.kind} initialAmounts={recharge.amounts ?? null} plan={cartPlan} initialMonths={recharge.months}
          seats={cartSeats} initialSeats={recharge.seats ?? null}
          kinds={walletCards.filter((c) => c.show).map((c) => c.kind)} onClose={() => setRecharge(undefined)} onSent={() => { reload(); void loadTeam() }} />
      )}
      {sim && (
        <PriceSimulator prices={prices} currentPlan={plan} signupHasSite={modular.signupHasSite} welcomeLeft={modular.siteWelcomeLeft}
          // The places of this account: the Équipe overview (with a merchant override) once loaded, else the global setting.
          seats={team ? (team.pricing.billed ? { freeSeats: team.pricing.freeSeats, seatPriceDh: team.pricing.seatPriceDh } : null) : (prices.team ?? null)}
          kinds={walletCards.filter((c) => c.show).map((c) => c.kind)}
          onAddToCart={(amounts) => { setSim(false); setRecharge({ kind: null, months: 0, amounts }) }} onClose={() => setSim(false)} />
      )}
    </div>
  )
}
