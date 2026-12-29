'use client'
// The cart (founder's decision, 18 Dec 2026): the merchant adds what he wants to pay (AI credit, actions,
// store-commission credit, months of his plan), sees ONE total, makes ONE bank transfer and declares it once
// with its reference. Two steps, mobile first: 1. the cart, 2. the payment (Sellio's accounts, the exact total,
// the reference). The founder validates the whole transfer in the admin; until then « En attente de validation ».
// Confirmatrice places (20 Dec 2026) are a cart line too: new places and places renewed, for 1 to 12 months,
// never paid from a balance.
// Sellio's bank details are not in the code: the founder types them in the admin (bank_accounts); with none
// set, the merchant asks for them on the support WhatsApp.
import { useEffect, useMemo, useState } from 'react'
import { X, CheckCircle2, Copy, Check, Plus, Minus, Trash2, ArrowLeft } from 'lucide-react'
import {
  actionsFor, cartError, cartItemsError, cartLines, cartPayload, cartPlanAmount, cartTeamAmount, cartTeamSeats, cartTotal, confirmationsLeft, fmtDh, fmtRib,
  PLAN_NAME, ribDigits, WALLET_KINDS, type BankAccount, type CartTeam, type Plan, type Prices, type WalletKind,
} from '@/lib/billing'
import type { PaidSeat } from '@/lib/confirm-api'
import { fmtDate } from '@/lib/tz'
import { billingApi, BillingApiError } from '@/lib/billing-api'
import { supportWhatsapp } from '@/lib/support-whatsapp'
import { waLink } from '@/lib/storefront'
import { tx, intlLocale } from '@/lib/i18n'

export const WALLET_NAME: Record<WalletKind, string> = {
  ai_confirmation: 'Confirmations IA', actions: 'Actions (envois au transporteur)', site_commission: 'Commission boutique Sellio',
}

/** The plan the merchant can pay months of (Essentiel or Site forfait), at the price of his subscription. */
export interface CartPlan { plan: Plan; priceDh: number }
/** The merchant's places, to buy more or renew them: the price per place per month and the places he has. */
export interface CartSeats { priceDh: number; seats: PaidSeat[] }

export default function RechargeDialog({ prices, initialKind, initialAmounts = null, kinds = WALLET_KINDS as WalletKind[], plan = null, initialMonths = 0, seats = null, initialSeats = null, onClose, onSent }: {
  prices: Prices; initialKind?: WalletKind | null; kinds?: WalletKind[]; plan?: CartPlan | null; initialMonths?: number
  /** Amounts already in the cart (the pricing simulator's « Mettre dans le panier »), wallets of `kinds` only. */
  initialAmounts?: Partial<Record<WalletKind, number>> | null
  seats?: CartSeats | null; initialSeats?: { newSeats: number; renewIds: string[] } | null
  onClose: () => void; onSent: () => void
}) {
  const [amounts, setAmounts] = useState<Partial<Record<WalletKind, string>>>(() => {
    if (initialAmounts) {
      const out: Partial<Record<WalletKind, string>> = {}
      for (const k of kinds) { const a = initialAmounts[k]; if (typeof a === 'number' && a > 0) out[k] = a.toFixed(2) }
      return out
    }
    return initialKind && kinds.includes(initialKind) ? { [initialKind]: String(prices.minRecharge[initialKind] ?? '') } : {}
  })
  const [months, setMonths] = useState(plan ? Math.max(0, Math.min(12, initialMonths)) : 0)
  // The places line (null: not in the cart).
  const [team, setTeam] = useState<CartTeam | null>(() => seats && initialSeats && initialSeats.newSeats + initialSeats.renewIds.length > 0
    ? { newSeats: initialSeats.newSeats, renewIds: initialSeats.renewIds, months: 1, seatPriceDh: seats.priceDh } : null)
  const maxNew = seats ? Math.max(0, 50 - seats.seats.length) : 0
  const [step, setStep] = useState<'cart' | 'pay' | 'sent'>('cart')
  const [ref, setRef] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [support, setSupport] = useState<string | null | undefined>(undefined)
  useEffect(() => { supportWhatsapp().then(setSupport) }, [])
  // null while loading; [] when the founder has set none (or the API cannot say): the WhatsApp link stays.
  const [accounts, setAccounts] = useState<BankAccount[] | null>(null)
  useEffect(() => { billingApi.bankAccounts().then(setAccounts).catch(() => setAccounts([])) }, [])
  const [copied, setCopied] = useState<string | null>(null)
  async function copy(text: string, key: string) {
    try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied((c) => (c === key ? null : c)), 2000) }
    catch { setError(tx('Copie impossible : recopiez-le à la main')) }
  }
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onClose])

  const loc = intlLocale()
  const planPriceDh = plan?.priceDh ?? null
  const cart = { amounts, months, planPriceDh, team }
  const lines = cartLines(cart)
  const total = cartTotal(cart)
  const planAmount = cartPlanAmount(cart)
  const teamSeats = cartTeamSeats(team)
  const teamAmount = cartTeamAmount(cart)
  const empty = !lines.length && months === 0 && teamSeats === 0
  const toggleRenew = (id: string) => setTeam((t) => t && ({ ...t, renewIds: t.renewIds.includes(id) ? t.renewIds.filter((x) => x !== id) : [...t.renewIds, id] }))
  const ribLink = support ? waLink(support, tx('Bonjour, je veux le RIB de Sellio pour payer par virement')) : null
  const notInCart = useMemo(() => kinds.filter((k) => amounts[k] === undefined), [kinds, amounts])

  const gives = (k: WalletKind, n: number) => !(n > 0) ? null
    : k === 'actions' ? tx('{0} actions', [actionsFor(n, prices.actionPriceDh)])
    : k === 'ai_confirmation' ? tx('{0} confirmations IA', [confirmationsLeft(n, prices.aiConfirmationPriceDh)])
    : null
  const add = (k: WalletKind) => { setAmounts((a) => ({ ...a, [k]: String(prices.minRecharge[k] ?? '') })); setError(null) }
  const remove = (k: WalletKind) => { setAmounts((a) => { const b = { ...a }; delete b[k]; return b }); setError(null) }

  function next() {
    const err = cartItemsError(cart, prices)
    if (err) { setError(tx(err.msg, err.vars)); return }
    setError(null); setStep('pay')
  }
  async function send() {
    const c = { ...cart, transferRef: ref }
    const err = cartError(c, prices)
    if (err) { setError(tx(err.msg, err.vars)); return }
    setBusy(true); setError(null)
    try { await billingApi.transfer(cartPayload(c)); setStep('sent'); onSent() }
    catch (e) { setError(e instanceof BillingApiError ? e.message : tx('Envoi impossible, réessayez')) }
    finally { setBusy(false) }
  }

  const field: React.CSSProperties = { width: '100%', height: 44, padding: '0 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 16 }
  const row: React.CSSProperties = { padding: 12, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)' }
  const iconBtn: React.CSSProperties = { width: 36, height: 36, display: 'grid', placeItems: 'center', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', cursor: 'pointer', flexShrink: 0 }
  const primary: React.CSSProperties = { width: '100%', height: 48, borderRadius: 12, border: 0, background: 'var(--brand)', color: '#fff', fontWeight: 700, fontSize: 15, cursor: busy ? 'wait' : 'pointer', opacity: busy ? 0.7 : 1 }
  const title = step === 'pay' ? tx('Paiement par virement') : tx('Panier')

  return (
    <div role="dialog" aria-modal="true" aria-label={title} onClick={onClose} className="cart-wrap"
      style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.45)', display: 'flex', justifyContent: 'center' }}>
      {/* A sheet from the bottom on a phone, a centred window from 640 px. */}
      <style>{`.cart-wrap{align-items:flex-end}.cart-sheet{border-radius:18px 18px 0 0}[dir=rtl] .cart-back{transform:scaleX(-1)}@media (min-width:640px){.cart-wrap{align-items:center;padding:16px}.cart-sheet{border-radius:18px}}`}</style>
      <div onClick={(e) => e.stopPropagation()} className="cart-sheet"
        style={{ width: '100%', maxWidth: 480, maxHeight: '92dvh', display: 'flex', flexDirection: 'column', background: 'var(--card)', border: '1px solid var(--border)', textAlign: 'start' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '14px 16px', borderBottom: '1px solid var(--border)' }}>
          {step === 'pay' && (
            <button onClick={() => { setStep('cart'); setError(null) }} aria-label={tx('Retour')} style={{ background: 'none', border: 0, cursor: 'pointer', color: 'var(--text)', padding: 4 }}><ArrowLeft size={18} className="cart-back" /></button>
          )}
          <div style={{ flex: 1, fontSize: 16, fontWeight: 700 }}>{step === 'sent' ? tx('Virement déclaré') : title}</div>
          <button onClick={onClose} aria-label={tx('Fermer')} style={{ background: 'none', border: 0, cursor: 'pointer', color: 'var(--text-muted)', padding: 4 }}><X size={18} /></button>
        </div>

        {step === 'sent' ? (
          <div style={{ textAlign: 'center', padding: '24px 16px' }}>
            <CheckCircle2 size={40} color="var(--success)" />
            <div style={{ fontWeight: 700, marginTop: 8 }}>{tx('En attente de validation')}</div>
            <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 6 }}>{tx('L’équipe Sellio vérifie votre virement de {0}, puis tout le panier est crédité en une fois.', [fmtDh(total, loc)])}</div>
            <button onClick={onClose} style={{ ...primary, marginTop: 18 }}>{tx('Fermer')}</button>
          </div>
        ) : (<>
          <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {step === 'cart' ? (<>
              {lines.map((l) => {
                const k = l.kind
                const g = gives(k, l.amount_dh)
                return (
                  <div key={k} style={row}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ flex: 1, fontWeight: 700, fontSize: 14 }}>{tx(WALLET_NAME[k])}</div>
                      <button onClick={() => remove(k)} aria-label={tx('Retirer du panier')} style={iconBtn}><Trash2 size={15} /></button>
                    </div>
                    <label style={{ display: 'block', fontSize: 12, color: 'var(--text-muted)', marginTop: 8 }}>{tx('Montant (DH)')}</label>
                    <input inputMode="decimal" value={amounts[k] ?? ''} onChange={(e) => setAmounts((a) => ({ ...a, [k]: e.target.value }))} style={{ ...field, marginTop: 4 }} />
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                      {tx('Minimum : {0}', [fmtDh(prices.minRecharge[k], loc)])}
                      {g && <> · <b style={{ color: 'var(--text)' }}>{g}</b></>}
                      {k === 'actions' && <> · {tx('{0} par action', [fmtDh(prices.actionPriceDh, loc)])}</>}
                    </div>
                  </div>
                )
              })}
              {plan && months > 0 && (
                <div style={row}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{tx('Abonnement {0}', [tx(PLAN_NAME[plan.plan])])}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('{0} par mois', [fmtDh(plan.priceDh, loc)])}</div>
                    </div>
                    <button onClick={() => setMonths(0)} aria-label={tx('Retirer du panier')} style={iconBtn}><Trash2 size={15} /></button>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
                    <button onClick={() => setMonths((m) => Math.max(1, m - 1))} disabled={months <= 1} aria-label={tx('Un mois de moins')} style={{ ...iconBtn, opacity: months <= 1 ? 0.4 : 1 }}><Minus size={15} /></button>
                    <div style={{ minWidth: 70, textAlign: 'center', fontWeight: 700 }}>{tx('{0} mois', [months])}</div>
                    <button onClick={() => setMonths((m) => Math.min(12, m + 1))} disabled={months >= 12} aria-label={tx('Un mois de plus')} style={{ ...iconBtn, opacity: months >= 12 ? 0.4 : 1 }}><Plus size={15} /></button>
                    <div style={{ flex: 1, textAlign: 'end', fontWeight: 700 }}>{fmtDh(planAmount, loc)}</div>
                  </div>
                </div>
              )}
              {seats && team && (
                <div style={row}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{tx('Places utilisateurs')}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('{0} par place et par mois', [fmtDh(seats.priceDh, loc)])}</div>
                    </div>
                    <button onClick={() => setTeam(null)} aria-label={tx('Retirer du panier')} style={iconBtn}><Trash2 size={15} /></button>
                  </div>
                  {seats.seats.length > 0 && (
                    <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('Renouveler')}</div>
                      {seats.seats.map((p) => (
                        <label key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer', minHeight: 32 }}>
                          <input type="checkbox" checked={team.renewIds.includes(p.id)} onChange={() => toggleRenew(p.id)} style={{ width: 18, height: 18, accentColor: 'var(--brand)' }} />
                          <span style={{ flex: 1 }}>
                            {p.member ? tx('Place de {0}', [p.member.name]) : tx('Place libre')}
                            <span style={{ color: p.active ? 'var(--text-muted)' : 'var(--destructive)' }}> · {p.active ? tx('jusqu’au {0}', [fmtDate(p.paid_until)]) : tx('terminée le {0}', [fmtDate(p.paid_until)])}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
                    <div style={{ flex: 1, fontSize: 13 }}>{tx('Nouvelles places')}</div>
                    <button onClick={() => setTeam((t) => t && ({ ...t, newSeats: Math.max(0, t.newSeats - 1) }))} disabled={team.newSeats <= 0} aria-label={tx('Une place de moins')} style={{ ...iconBtn, opacity: team.newSeats <= 0 ? 0.4 : 1 }}><Minus size={15} /></button>
                    <div style={{ minWidth: 28, textAlign: 'center', fontWeight: 700 }}>{team.newSeats}</div>
                    <button onClick={() => setTeam((t) => t && ({ ...t, newSeats: Math.min(maxNew, t.newSeats + 1) }))} disabled={team.newSeats >= maxNew} aria-label={tx('Une place de plus')} style={{ ...iconBtn, opacity: team.newSeats >= maxNew ? 0.4 : 1 }}><Plus size={15} /></button>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
                    <button onClick={() => setTeam((t) => t && ({ ...t, months: Math.max(1, t.months - 1) }))} disabled={team.months <= 1} aria-label={tx('Un mois de moins')} style={{ ...iconBtn, opacity: team.months <= 1 ? 0.4 : 1 }}><Minus size={15} /></button>
                    <div style={{ minWidth: 70, textAlign: 'center', fontWeight: 700 }}>{tx('{0} mois', [team.months])}</div>
                    <button onClick={() => setTeam((t) => t && ({ ...t, months: Math.min(12, t.months + 1) }))} disabled={team.months >= 12} aria-label={tx('Un mois de plus')} style={{ ...iconBtn, opacity: team.months >= 12 ? 0.4 : 1 }}><Plus size={15} /></button>
                    <div style={{ flex: 1, textAlign: 'end', fontWeight: 700 }}>{fmtDh(teamAmount, loc)}</div>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>
                    {teamSeats > 0 ? tx('{0} place(s) × {1} mois. Elles sont actives dès que l’équipe Sellio vérifie votre virement.', [teamSeats, team.months]) : tx('Choisissez au moins une place.')}
                  </div>
                </div>
              )}
              {empty && <div style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '8px 0' }}>{tx('Votre panier est vide : ajoutez ce que vous voulez payer.')}</div>}
              {(notInCart.length > 0 || (plan && months === 0) || (seats && !team)) && (
                <div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', margin: '4px 0 6px' }}>{tx('Ajouter au panier')}</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {plan && months === 0 && (
                      <button onClick={() => { setMonths(1); setError(null) }} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 38, padding: '0 12px', borderRadius: 999, border: '1px dashed var(--brand)', background: 'transparent', color: 'var(--brand)', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}>
                        <Plus size={14} />{tx('Abonnement {0}', [tx(PLAN_NAME[plan.plan])])}
                      </button>
                    )}
                    {seats && !team && (
                      <button onClick={() => { setTeam({ newSeats: seats.seats.length ? 0 : 1, renewIds: [], months: 1, seatPriceDh: seats.priceDh }); setError(null) }} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 38, padding: '0 12px', borderRadius: 999, border: '1px dashed var(--brand)', background: 'transparent', color: 'var(--brand)', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}>
                        <Plus size={14} />{tx('Places utilisateurs')}
                      </button>
                    )}
                    {notInCart.map((k) => (
                      <button key={k} onClick={() => add(k)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 38, padding: '0 12px', borderRadius: 999, border: '1px dashed var(--brand)', background: 'transparent', color: 'var(--brand)', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}>
                        <Plus size={14} />{tx(WALLET_NAME[k])}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>) : (<>
              <div style={{ ...row, textAlign: 'center' }}>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('Montant exact à virer')}</div>
                <div style={{ fontSize: 30, fontWeight: 800, marginTop: 2 }}>{fmtDh(total, loc)}</div>
                <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0, fontSize: 12, color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {lines.map((l) => <li key={l.kind}>{tx(WALLET_NAME[l.kind])} : {fmtDh(l.amount_dh, loc)}</li>)}
                  {plan && months > 0 && <li>{tx('Abonnement {0}', [tx(PLAN_NAME[plan.plan])])} ({tx('{0} mois', [months])}) : {fmtDh(planAmount, loc)}</li>}
                  {team && teamSeats > 0 && <li>{tx('Places utilisateurs')} ({teamSeats} × {tx('{0} mois', [team.months])}) : {fmtDh(teamAmount, loc)}</li>}
                </ul>
              </div>
              {accounts && accounts.length > 0 ? (
                <div>
                  <div style={{ fontSize: 13, marginBottom: 8 }}>{tx('Faites un seul virement de {0} à l’un de ces comptes :', [fmtDh(total, loc)])}</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {accounts.map((a) => (
                      <div key={a.rib} style={{ ...row, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ flex: 1, minWidth: 0, fontSize: 12 }}>
                          <div style={{ fontWeight: 700, color: 'var(--text)', fontSize: 13 }}>{a.bank}</div>
                          <div style={{ color: 'var(--text-muted)' }}>{a.holder}</div>
                          <div dir="ltr" style={{ fontFamily: 'ui-monospace, monospace', fontSize: 13, color: 'var(--text)', marginTop: 2, wordBreak: 'break-all' }}>{fmtRib(a.rib)}</div>
                        </div>
                        <button type="button" onClick={() => copy(ribDigits(a.rib), a.rib)} aria-label={tx('Copier le RIB')}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, height: 36, padding: '0 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', fontSize: 12, fontWeight: 600, cursor: 'pointer', flexShrink: 0 }}>
                          {copied === a.rib ? <Check size={13} color="var(--success)" /> : <Copy size={13} />}
                          {copied === a.rib ? tx('Copié') : tx('Copier')}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div style={{ ...row, fontSize: 13 }}>
                  {tx('Faites un seul virement de {0} au compte de Sellio.', [fmtDh(total, loc)])}{' '}
                  {ribLink && <a href={ribLink} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--brand)', fontWeight: 600 }}>{tx('Demander le RIB sur WhatsApp')}</a>}
                </div>
              )}
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('Référence du virement')}</label>
                <input value={ref} onChange={(e) => setRef(e.target.value)} maxLength={100} autoComplete="off" style={{ ...field, marginTop: 4 }} />
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>{tx('Une seule référence pour tout le panier. Un virement ne se déclare qu’une fois.')}</div>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{tx('Les soldes ne sont pas remboursables.')}</div>
            </>)}
            {error && <div role="alert" style={{ fontSize: 13, color: 'var(--destructive)' }}>{error}</div>}
          </div>
          <div style={{ padding: '12px 16px calc(12px + env(safe-area-inset-bottom))', borderTop: '1px solid var(--border)' }}>
            {step === 'cart' ? (<>
              <div style={{ display: 'flex', alignItems: 'baseline', marginBottom: 10 }}>
                <div style={{ flex: 1, fontSize: 14, color: 'var(--text-muted)' }}>{tx('Total')}</div>
                <div style={{ fontSize: 20, fontWeight: 800 }}>{fmtDh(total, loc)}</div>
              </div>
              <button onClick={next} disabled={empty} style={{ ...primary, opacity: empty ? 0.5 : 1, cursor: empty ? 'not-allowed' : 'pointer' }}>{tx('Payer par virement')}</button>
            </>) : (
              <button onClick={send} disabled={busy} style={primary}>{busy ? tx('Envoi…') : tx('J’ai fait le virement : envoyer')}</button>
            )}
          </div>
        </>)}
      </div>
    </div>
  )
}
