'use client'
// Pricing simulator (founder's ask, 29 Dec 2026): Facturation « Voir le simulateur ». The merchant types his volume
// and what he uses, and sees his month at Sellio's current prices (GET /api/billing/prices, the founder's
// « Prix et réglages »), line by line with the sum behind each one, the three plans side by side, and what to
// recharge; « Mettre dans le panier » opens the cart with those amounts. Rules: lib/price-simulator.ts.
// Starting values come from the last 30 days (Analytiques) and the AI mode when there are enough orders.
// A sheet from the bottom on a phone, a centred window on a computer, like the cart.
import { useEffect, useMemo, useRef, useState } from 'react'
import { X, Minus, Plus, Sparkles, Info } from 'lucide-react'
import { fmtDh, pctText, PLAN_NAME, type Plan, type Prices, type WalletKind } from '@/lib/billing'
import { comparePlans, monthlyOrders, prefillFromFunnel, simulate, SIM_PLANS, DAYS_PER_MONTH, type SimInput, type SimPlan, type SimPrices } from '@/lib/price-simulator'
import { billingApi } from '@/lib/billing-api'
import { fetchAnalytics } from '@/lib/analytics-api'
import { tx, intlLocale } from '@/lib/i18n'

export default function PriceSimulator({ prices, currentPlan, signupHasSite, welcomeLeft, seats, kinds, onAddToCart, onClose }: {
  prices: Prices; currentPlan: Plan | null; signupHasSite: boolean | null; welcomeLeft: number
  /** The places of this account (Équipe overview, with a merchant override); null: free for this account. */
  seats: { freeSeats: number; seatPriceDh: number } | null
  /** The wallets the cart can take on this page. */
  kinds: WalletKind[]
  onAddToCart: (amounts: Partial<Record<WalletKind, number>>) => void
  onClose: () => void
}) {
  const loc = intlLocale()
  const startPlan: SimPlan = currentPlan ?? (signupHasSite === false ? 'site_pct' : 'essentiel')
  const [plan, setPlan] = useState<SimPlan>(startPlan)
  const [per, setPer] = useState<'day' | 'month'>('day')
  const [ordersText, setOrdersText] = useState('20')
  const [confirmRate, setConfirmRate] = useState(70)
  const [aiShare, setAiShare] = useState(100)
  const [shipShare, setShipShare] = useState(100)
  const [storeShare, setStoreShare] = useState(startPlan === 'essentiel' ? 0 : 100)
  const [basketText, setBasketText] = useState('')
  const [members, setMembers] = useState(0)
  // Set on the merchant's first change: the starting values (loaded after the opening) never overwrite his own.
  const [edited, setEdited] = useState(false)
  const touched = useRef(false)
  useEffect(() => { touched.current = edited }, [edited])
  const [fromHistory, setFromHistory] = useState(false)
  const touch = () => setEdited(true)

  // Starting values: the last 30 days and the AI mode, unless the merchant already changed something.
  useEffect(() => {
    let alive = true
    const to = new Date(), from = new Date(to.getTime() - DAYS_PER_MONTH * 86_400_000)
    fetchAnalytics(`from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`).then((a) => {
      const p = prefillFromFunnel(a.funnel, DAYS_PER_MONTH)
      if (!alive || !p || touched.current) return
      setPer('day'); setOrdersText(String(p.perDay)); setConfirmRate(p.confirmRate); setShipShare(p.shipShare); setFromHistory(true)
    }).catch(() => {})
    billingApi.aiMode().then((m) => {
      if (!alive || touched.current) return
      setAiShare(Math.round(m.mode === 'off' ? 0 : m.mode === 'percentage' && typeof m.params.pct === 'number' ? m.params.pct : 100))
    }).catch(() => {})
    return () => { alive = false }
  }, [])

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onClose])

  const simPrices: SimPrices = useMemo(() => ({
    plans: { essentiel: prices.plans.essentiel, site_flat: prices.plans.site_flat }, siteCommissionRate: prices.siteCommissionRate,
    aiConfirmationPriceDh: prices.aiConfirmationPriceDh, actionPriceDh: prices.actionPriceDh, actionsPerPush: prices.actionCosts.carrier_push,
    seats, minRecharge: prices.minRecharge,
  }), [prices, seats])

  const basketNum = Number(basketText.trim().replace(',', '.'))
  const basket = basketText.trim() !== '' && Number.isFinite(basketNum) && basketNum >= 0 ? basketNum : null
  const orders = monthlyOrders(Number(ordersText.trim().replace(',', '.')), per)
  const input: Omit<SimInput, 'plan'> = { orders, confirmRate, aiShare, shipShare, storeShare, basketDh: basket, members, welcomeLeft }
  const r = simulate({ ...input, plan }, simPrices)
  const cmp = comparePlans(input, simPrices)
  const dh = (n: number) => fmtDh(n, loc)
  const int = (n: number) => new Intl.NumberFormat(loc).format(n)
  const cartAmounts: Partial<Record<WalletKind, number>> = {}
  for (const k of kinds) if (r.recharges[k] > 0) cartAmounts[k] = r.recharges[k]
  const canCart = Object.keys(cartAmounts).length > 0

  function pickPlan(p: SimPlan) {
    touch(); setPlan(p)
    // Choosing a Site plan with no store order left at 0 % shows no commission: start it at 100 %.
    if (p !== 'essentiel' && storeShare === 0) setStoreShare(100)
  }

  const label: React.CSSProperties = { fontSize: 13, fontWeight: 600 }
  const help: React.CSSProperties = { fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }
  const field: React.CSSProperties = { height: 44, padding: '0 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 16, minWidth: 0 }
  const box: React.CSSProperties = { padding: 14, borderRadius: 14, border: '1px solid var(--border)', background: 'var(--bg)' }
  const seg = (on: boolean): React.CSSProperties => ({ flex: 1, minHeight: 40, whiteSpace: 'nowrap', padding: '6px 8px', borderRadius: 10, border: on ? '2px solid var(--brand)' : '1px solid var(--border)', background: on ? 'color-mix(in srgb, var(--brand) 9%, var(--card))' : 'var(--card)', color: 'var(--text)', fontWeight: on ? 700 : 600, fontSize: 13, cursor: 'pointer' })

  const slider = (name: string, value: number, set: (n: number) => void, note: string) => (
    <div style={box}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <span style={{ ...label, flex: 1 }}>{name}</span>
        <span style={{ fontSize: 15, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{pctText(value / 100, loc)}</span>
      </div>
      <input type="range" min={0} max={100} step={1} value={value} aria-label={name} onChange={(e) => { touch(); set(Number(e.target.value)) }}
        style={{ width: '100%', marginTop: 8, accentColor: 'var(--brand)' }} />
      <div style={help}>{note}</div>
    </div>
  )

  const line = (name: string, detail: string | null, amount: string, muted = false) => (
    <li style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 0', borderTop: '1px solid var(--border)' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>{name}</div>
        {detail && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{detail}</div>}
      </div>
      <div style={{ fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap', color: muted ? 'var(--text-muted)' : 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>{amount}</div>
    </li>
  )

  const c = r.commission
  const minNote = (applied: boolean) => applied ? <span style={{ color: 'var(--text-muted)' }}> · {tx('recharge minimum')}</span> : null
  return (
    <div role="dialog" aria-modal="true" aria-label={tx('Simulateur de tarifs')} onClick={onClose} className="sim-wrap"
      style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.45)', display: 'flex', justifyContent: 'center' }}>
      <style>{`.sim-wrap{align-items:flex-end}.sim-sheet{border-radius:18px 18px 0 0}@media (min-width:640px){.sim-wrap{align-items:center;padding:16px}.sim-sheet{border-radius:18px}}`}</style>
      <div onClick={(e) => e.stopPropagation()} className="sim-sheet"
        style={{ width: '100%', maxWidth: 560, maxHeight: '94dvh', display: 'flex', flexDirection: 'column', background: 'var(--card)', border: '1px solid var(--border)', textAlign: 'start' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '14px 16px', borderBottom: '1px solid var(--border)' }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 16, fontWeight: 700 }}>{tx('Simulateur de tarifs')}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('Les prix actuels de Sellio. Changez vos chiffres, le total se met à jour.')}</div>
          </div>
          <button onClick={onClose} aria-label={tx('Fermer')} style={{ background: 'none', border: 0, cursor: 'pointer', color: 'var(--text-muted)', padding: 4 }}><X size={18} /></button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {fromHistory && (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
              <Sparkles size={14} color="var(--brand)" />
              <span>{tx('Rempli avec vos 30 derniers jours : changez ce que vous voulez.')}</span>
            </div>
          )}

          <div>
            <div style={{ ...label, marginBottom: 6 }}>{tx('Formule')}</div>
            <div style={{ display: 'flex', gap: 6 }} role="radiogroup" aria-label={tx('Formule')}>
              {SIM_PLANS.map((p) => (
                <button key={p} role="radio" aria-checked={plan === p} onClick={() => pickPlan(p)} style={seg(plan === p)}>
                  <div>{tx(PLAN_NAME[p])}</div>
                  <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-muted)', marginTop: 2 }}>
                    {p === 'site_pct' ? tx('{0} par commande', [pctText(prices.siteCommissionRate, loc)]) : tx('{0} / mois', [dh(p === 'essentiel' ? prices.plans.essentiel : prices.plans.site_flat)])}
                  </div>
                </button>
              ))}
            </div>
            <div style={help}>{plan === 'essentiel' ? tx('Pour votre propre site (Shopify, YouCan, WooCommerce) : la boutique Sellio n’est pas publiée.') : tx('Pour votre boutique Sellio.')}</div>
          </div>

          <div style={box}>
            <label style={label} htmlFor="sim-orders">{tx('Commandes reçues')}</label>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <input id="sim-orders" inputMode="numeric" value={ordersText} onChange={(e) => { touch(); setOrdersText(e.target.value.replace(/[^\d]/g, '').slice(0, 6)) }} style={{ ...field, flex: '1 1 90px', width: '100%' }} />
              <div style={{ display: 'flex', gap: 4, flex: '1 1 180px' }}>
                <button onClick={() => { touch(); if (per !== 'day') { setPer('day'); setOrdersText(String(Math.max(0, Math.round(orders / DAYS_PER_MONTH)))) } }} style={seg(per === 'day')}>{tx('par jour')}</button>
                <button onClick={() => { touch(); if (per !== 'month') { setPer('month'); setOrdersText(String(orders)) } }} style={seg(per === 'month')}>{tx('par mois')}</button>
              </div>
            </div>
            <div style={help}>{per === 'day' ? tx('Soit {0} commandes par mois (30 jours).', [int(orders)]) : tx('Commandes reçues en un mois, confirmées ou non.')}</div>
          </div>

          {slider(tx('Taux de confirmation'), confirmRate, setConfirmRate, tx('Soit {0} commandes confirmées par le client.', [int(r.counts.confirmed)]))}
          {slider(tx('Confirmées par l’IA sur WhatsApp'), aiShare, setAiShare, tx('Le reste, vous le confirmez à la main : sans frais IA.'))}
          {slider(tx('Envoyées au transporteur depuis Sellio'), shipShare, setShipShare, tx('Chaque colis créé chez le transporteur coûte {0} action(s).', [prices.actionCosts.carrier_push]))}
          {plan !== 'essentiel' && slider(tx('Commandes de votre boutique Sellio'), storeShare, setStoreShare,
            plan === 'site_pct' ? tx('Le reste vient de votre propre site : sans commission.') : tx('Le reste vient de votre propre site.'))}

          {plan === 'site_pct' && (
            <div style={box}>
              <label style={label} htmlFor="sim-basket">{tx('Panier moyen (produits, sans livraison)')}</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
                <input id="sim-basket" inputMode="decimal" placeholder={tx('Exemple : {0}', ['250'])} value={basketText}
                  onChange={(e) => { touch(); setBasketText(e.target.value.replace(/[^\d.,]/g, '').slice(0, 9)) }} style={{ ...field, flex: 1, width: '100%' }} />
                <span style={{ fontWeight: 700 }}>DH</span>
              </div>
              <div style={help}>{tx('Prix des produits après réduction et code promo. La commission ne compte pas la livraison.')}</div>
            </div>
          )}

          <div style={box}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ ...label, flex: 1 }}>{tx('Confirmatrices (comptes Équipe)')}</span>
              <button aria-label={tx('Moins')} onClick={() => { touch(); setMembers((m) => Math.max(0, m - 1)) }} style={stepBtn}><Minus size={16} /></button>
              <span style={{ minWidth: 28, textAlign: 'center', fontWeight: 800, fontSize: 16 }}>{int(members)}</span>
              <button aria-label={tx('Plus')} onClick={() => { touch(); setMembers((m) => Math.min(50, m + 1)) }} style={stepBtn}><Plus size={16} /></button>
            </div>
            <div style={help}>{seats && seats.seatPriceDh > 0
              ? tx('{0} gratuite(s), puis {1} par place et par mois.', [seats.freeSeats, dh(seats.seatPriceDh)])
              : tx('Gratuit pour votre compte.')}</div>
          </div>

          {/* The month, line by line. */}
          <section style={{ ...box, background: 'var(--card)', border: '2px solid color-mix(in srgb, var(--brand) 35%, var(--border))' }} aria-live="polite">
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('Total par mois avec {0}', [tx(PLAN_NAME[plan])])}</div>
            <div style={{ fontSize: 30, fontWeight: 800, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{r.totalDh === null ? '—' : dh(r.totalDh)}</div>
            <div style={{ fontSize: 13, color: r.totalDh === null ? 'var(--warning)' : 'var(--text-muted)' }}>
              {r.totalDh === null ? tx('Indiquez votre panier moyen pour calculer la commission.')
                : r.perConfirmedDh !== null ? tx('Soit {0} par commande confirmée', [dh(r.perConfirmedDh)]) : tx('Aucune commande confirmée')}
            </div>
            <ul style={{ listStyle: 'none', margin: '12px 0 0', padding: 0 }}>
              {plan === 'site_pct'
                ? line(tx('Abonnement'), tx('Pas d’abonnement en Site au pourcentage'), dh(0), true)
                : line(tx('Abonnement {0}', [tx(PLAN_NAME[plan])]), tx('Payé par virement, chaque mois'), dh(r.planDh))}
              {c && line(tx('Commission boutique Sellio'),
                c.perOrderDh === null ? tx('{0} commandes de la boutique × {1} du panier', [int(c.orders), pctText(prices.siteCommissionRate, loc)])
                  : tx('{0} commandes de la boutique × {1} ({2} de {3})', [int(c.orders), dh(c.perOrderDh), pctText(prices.siteCommissionRate, loc), dh(basket ?? 0)]),
                c.totalDh === null ? '—' : dh(c.totalDh))}
              {line(tx('Confirmations IA'), tx('{0} commandes confirmées par l’IA × {1}', [int(r.ai.orders), dh(r.ai.priceDh)]), dh(r.ai.totalDh))}
              {line(tx('Envois au transporteur'), tx('{0} actions × {1}', [int(r.actions.count), dh(r.actions.priceDh)]), dh(r.actions.totalDh))}
              {members > 0 && line(tx('Confirmatrices'),
                r.seats.paid > 0 ? tx('{0} place(s) payante(s) × {1}, {2} gratuite(s)', [r.seats.paid, dh(r.seats.priceDh), r.seats.free]) : tx('{0} place(s) gratuite(s)', [r.seats.free]),
                dh(r.seats.totalDh))}
            </ul>
            {c && c.welcomeOrders > 0 && c.welcomeSavedDh !== null && (
              <div style={{ fontSize: 12, color: 'var(--success)', marginTop: 8 }}>
                {tx('Vos {0} prochaines commandes de la boutique sont offertes : {1} de moins au début.', [int(c.welcomeOrders), dh(c.welcomeSavedDh)])}
              </div>
            )}
          </section>

          {/* The three plans for the same use. */}
          <section style={box}>
            <div style={{ ...label, marginBottom: 4 }}>{tx('Comparer les formules')}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
              {cmp.rows.map((row) => (
                <button key={row.plan} onClick={() => pickPlan(row.plan)} aria-pressed={plan === row.plan}
                  style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', borderRadius: 10, textAlign: 'start', cursor: 'pointer',
                    border: plan === row.plan ? '2px solid var(--brand)' : '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', opacity: row.fits ? 1 : 0.6 }}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontWeight: 700, fontSize: 14 }}>{tx(PLAN_NAME[row.plan])}</span>
                    {row.plan === currentPlan && <span style={{ fontSize: 11, color: 'var(--text-muted)' }}> · {tx('votre formule')}</span>}
                    <span style={{ display: 'block', fontSize: 11, marginTop: 2, color: cmp.best === row.plan ? 'var(--success)' : 'var(--text-muted)', fontWeight: cmp.best === row.plan ? 700 : 500 }}>
                      {cmp.best === row.plan ? tx('La moins chère pour vous')
                        : !row.fits ? (row.plan === 'essentiel' ? tx('Ne publie pas la boutique Sellio') : tx('Pour la boutique Sellio'))
                        : row.totalDh === null ? tx('Indiquez le panier moyen') : ''}
                    </span>
                  </span>
                  <span style={{ fontWeight: 800, fontSize: 14, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{row.totalDh === null ? '—' : dh(row.totalDh)}</span>
                </button>
              ))}
            </div>
            <div style={help}>{tx('Pour changer de formule, utilisez « Votre formule » sur la page Facturation.')}</div>
          </section>

          {/* What to recharge for that month. */}
          {(r.recharges.ai_confirmation > 0 || r.recharges.actions > 0 || r.recharges.site_commission > 0) && (
            <section style={box}>
              <div style={label}>{tx('À recharger pour ce mois')}</div>
              <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
                {r.recharges.ai_confirmation > 0 && <li>{tx('Confirmations IA')} : <b>{dh(r.recharges.ai_confirmation)}</b>{minNote(r.recharges.ai_confirmation > r.ai.totalDh)}</li>}
                {r.recharges.actions > 0 && <li>{tx('Actions (envois au transporteur)')} : <b>{dh(r.recharges.actions)}</b>{minNote(r.recharges.actions > r.actions.totalDh)}</li>}
                {r.recharges.site_commission > 0 && <li>{tx('Commission boutique Sellio')} : <b>{dh(r.recharges.site_commission)}</b>{minNote(r.recharges.site_commission > (c?.totalDh ?? 0))}</li>}
              </ul>
              {r.planDh > 0 && <div style={help}>{tx('L’abonnement se paie à part, dans le même panier.')}</div>}
              {canCart && (
                <button onClick={() => onAddToCart(cartAmounts)} style={{ marginTop: 12, width: '100%', height: 46, borderRadius: 12, border: 0, background: 'var(--brand)', color: '#fff', fontWeight: 700, fontSize: 15, cursor: 'pointer' }}>
                  {tx('Mettre dans le panier')}
                </button>
              )}
            </section>
          )}

          <div style={{ display: 'flex', gap: 8, fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
            <Info size={14} style={{ flexShrink: 0, marginTop: 2 }} />
            <ul style={{ margin: 0, paddingInlineStart: 16, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <li>{tx('Le prix IA est réservé quand l’IA commence et vous est rendu si le client ne confirme pas avec l’IA.')}</li>
              {plan === 'site_pct' && <li>{tx('La commission est prise sur chaque commande reçue sur votre boutique, même si le client annule ensuite. Rien sur les commandes test, en liste noire ou en double.')}</li>}
              <li>{tx('Un envoi raté chez le transporteur vous est rendu.')}</li>
              <li>{tx('Estimation sur 30 jours avec vos chiffres : vos vraies dépenses suivent vos vraies commandes.')}</li>
            </ul>
          </div>
        </div>

        {/* The total stays in view while the merchant changes his figures. */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', paddingBottom: 'max(12px, env(safe-area-inset-bottom))', borderTop: '1px solid var(--border)', background: 'var(--card)' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('Total par mois')}</div>
            <div style={{ fontSize: 20, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{r.totalDh === null ? '—' : dh(r.totalDh)}</div>
          </div>
          {r.totalDh !== null && r.perConfirmedDh !== null && (
            <div style={{ textAlign: 'end', fontSize: 12, color: 'var(--text-muted)' }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>{dh(r.perConfirmedDh)}</div>
              {tx('par commande confirmée')}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

const stepBtn: React.CSSProperties = { width: 38, height: 38, display: 'grid', placeItems: 'center', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', cursor: 'pointer', flexShrink: 0 }
