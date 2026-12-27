'use client'
// Choosing and changing a plan (technical spec « PlanPicker », 19 Dec 2026 change/cancel). Full screen while the
// merchant has none; on the Billing page it shows the plan and every change. Each click opens PlanChangeDialog with
// what changes, when and what it costs (rules: lib/billing planChange), then the API call; a toast says what happened
// and offers « Annuler » (undo) when a click can put it back:
//   no plan: the first choice, then « En attente d’activation » until the founder activates it;
//   a choice not activated yet: replaced by another plan or cancelled (« Annuler ma demande »), nothing paid;
//   Site % ↔ Site 189 DH: on the 1st of next month (cancellable until then);
//   Site → Essentiel: at once (paid Site days not refunded; refused while the store is online);
//   Essentiel → Site au pourcentage: at once (paid Essentiel days not refunded);
//   Essentiel → Site forfait: a request the founder approves (cancellable until then).
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Check, Clock, Loader2 } from 'lucide-react'
import {
  fmtDh, pctText, plansOffered, planActionText, planChange, planChangeBlocked, planChangeCooldown, pendingCancel, planUndo, PLAN_NAME,
  type Msg, type Plan, type PlanCtx, type PlanFmt, type PlanState, type Prices,
} from '@/lib/billing'
import { billingApi, BillingApiError } from '@/lib/billing-api'
import { tx, intlLocale } from '@/lib/i18n'
import { dayOnly, fmtDate, fmtDateTime, maDay } from '@/lib/tz'
import PlanChangeDialog, { txMsg } from './PlanChangeDialog'

export function planPrice(p: Plan, prices: Prices, loc = intlLocale()): string {
  if (p === 'site_pct') return tx('{0} par commande de votre boutique', [pctText(prices.siteCommissionRate, loc)])
  return tx('{0} / mois', [fmtDh(p === 'essentiel' ? prices.plans.essentiel : prices.plans.site_flat, loc)])
}
const BLURB: Record<Plan, string> = {
  essentiel: 'Pour votre propre site (Shopify, YouCan, WooCommerce) : confirmation, envoi au transporteur, suivi.',
  site_pct: 'Votre boutique Sellio, sans abonnement : une petite commission sur chaque commande reçue sur votre boutique.',
  site_flat: 'Votre boutique Sellio à prix fixe chaque mois, sans commission.',
}

type Pending = { kind: 'plan'; plan: Plan; title: Msg; lines: Msg[]; cta: string; tone: 'brand' | 'warning'; confirm: string | null }
  | { kind: 'cancel'; title: Msg; lines: Msg[]; cta: string; tone: 'brand' | 'warning' }

const errText = (e: unknown) => (e instanceof BillingApiError ? e.message : tx('Impossible pour le moment, réessayez'))

export default function PlanPicker({ prices, current, state = 'none', pendingPlan = null, pendingFrom = null, periodEnd = null, paymentDeclared = false, nextChangeAt = null, signupHasSite, activated = false, onPay, onDone }: {
  prices: Prices; current: Plan | null; state?: PlanState; pendingPlan?: Plan | null; pendingFrom?: string | null
  periodEnd?: string | null; paymentDeclared?: boolean; nextChangeAt?: string | null; signupHasSite: boolean | null
  /** The founder activated the account: Site 0,5 % starts on the click, a monthly plan opens its payment (onPay). */
  activated?: boolean; onPay?: () => void; onDone: () => void
}) {
  const [dialog, setDialog] = useState<Pending | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Set after a choice that is paid first: the cart opens once the page shows the new choice (its price comes with it).
  const payNext = useRef(false)
  useEffect(() => { if (payNext.current && state === 'setup' && current) { payNext.current = false; onPay?.() } }, [state, current, onPay])
  const loc = intlLocale()
  const fmt: PlanFmt = { dh: (n) => fmtDh(n, loc), date: (d) => fmtDate(dayOnly(d)), pct: (r) => pctText(r, loc) }
  const ctx: PlanCtx = { state: current ? state : 'none', plan: current, pendingPlan, periodEnd, paymentDeclared, nextChangeAt, activated, today: maDay(new Date()) }
  const setup = ctx.state === 'setup'
  const blocked = planChangeBlocked(ctx)
  // One change per 7 days: the plan buttons wait until this moment (cancelling a request stays possible).
  const lockedUntil = planChangeCooldown(ctx)
  const cancel = pendingCancel(ctx)
  // Every plan once activated; while choosing (none or a choice not activated yet), the plans offered at signup.
  const offered = plansOffered(signupHasSite)
  const plans: Plan[] = current && !setup ? ['essentiel', 'site_pct', 'site_flat'] : current && !offered.includes(current) ? [current, ...offered] : offered

  function open(plan: Plan) {
    const c = planChange(ctx, plan, prices, fmt)
    if (!c) return
    setError(null)
    setDialog({ kind: 'plan', plan, title: c.title, lines: c.lines, cta: c.cta, tone: c.tone, confirm: c.confirm })
  }
  function openCancel() {
    if (!cancel) return
    setError(null)
    setDialog({ kind: 'cancel', ...cancel, tone: 'brand' })
  }

  /** After a call: what happened, with « Annuler » when a click can put it back. */
  function report(action: string, plan: Plan, from: string | null | undefined, previous: Plan | null, pay = false) {
    const m = planActionText(action, plan, from, fmt, pay)
    if (!m) return
    const undo = planUndo(action, plan, previous, current)
    toast.success(txMsg(m), {
      duration: undo ? 10_000 : 5_000,
      action: undo ? {
        label: tx('Annuler'),
        onClick: () => {
          const back: Promise<unknown> = undo.call === 'cancel' ? billingApi.cancelPendingPlan() : billingApi.choosePlan(undo.plan)
          toast.promise(back.finally(onDone), { loading: tx('Annulation…'), success: tx('Action annulée'), error: errText })
        },
      } : undefined,
    })
  }

  async function confirm() {
    if (!dialog) return
    setBusy(true); setError(null)
    try {
      if (dialog.kind === 'cancel') {
        const r = await billingApi.cancelPendingPlan()
        report(r.action, r.plan, null, setup ? r.plan : current)
      } else {
        const r = await billingApi.choosePlan(dialog.plan, dialog.confirm)
        report(r.action, dialog.plan, r.from ?? null, current, !!r.pay)
        // A monthly plan after the founder's activation: its payment opens right away (founder, 26 Dec 2026).
        if (r.pay) payNext.current = true
      }
      setDialog(null)
      onDone()
    } catch (e) {
      setError(errText(e))
    } finally { setBusy(false) }
  }

  const ghost: React.CSSProperties = { height: 38, padding: '0 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text)', fontWeight: 600, cursor: 'pointer' }
  const notice = (icon: React.ReactNode, title: string, body: string | null, action?: React.ReactNode) => (
    <div style={{ padding: 16, borderRadius: 16, border: '1px solid color-mix(in srgb, var(--warning) 45%, var(--border))', background: 'color-mix(in srgb, var(--warning) 7%, var(--card))', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14 }}>
      {icon}
      <div style={{ flex: '1 1 220px', textAlign: 'start' }}>
        <div style={{ fontWeight: 700 }}>{title}</div>
        {body && <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>{body}</div>}
      </div>
      {action}
      {cancel && !blocked && <button type="button" onClick={openCancel} disabled={busy} style={ghost}>{tx(cancel.cta)}</button>}
    </div>
  )

  /** A Site 0,5 % that waited from before (activated account): started by choosing it again. */
  async function startPct() {
    setBusy(true)
    try {
      const r = await billingApi.choosePlan('site_pct', null)
      report(r.action, 'site_pct', r.from ?? null, current)
      onDone()
    } catch (e) { toast.error(errText(e)) } finally { setBusy(false) }
  }

  return (
    <div>
      {setup && current && (activated && current !== 'site_pct'
        ? (paymentDeclared
          ? notice(<Clock size={22} color="var(--warning)" aria-hidden />, tx('Paiement en vérification'),
            tx('Votre virement pour {0} est entre les mains de l’équipe Sellio. La formule s’active dès qu’il est vérifié.', [tx(PLAN_NAME[current])]))
          : notice(<Clock size={22} color="var(--warning)" aria-hidden />, tx('Paiement à faire'),
            tx('Votre formule {0} s’active dès que l’équipe Sellio a vérifié votre virement du premier mois.', [tx(PLAN_NAME[current])]),
            onPay && <button type="button" onClick={onPay} style={{ height: 38, padding: '0 16px', borderRadius: 10, border: 0, background: 'var(--brand)', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>{tx('Payer maintenant')}</button>))
        : activated
          // Site 0,5 % chosen before it started on the click: it starts now on « Activer maintenant ».
          ? notice(<Clock size={22} color="var(--warning)" aria-hidden />, tx('Formule pas encore active'), tx('Votre demande : {0}. Activez-la maintenant : rien à payer.', [tx(PLAN_NAME[current])]),
            <button type="button" disabled={busy} onClick={() => void startPct()} style={{ height: 38, padding: '0 16px', borderRadius: 10, border: 0, background: 'var(--brand)', color: '#fff', fontWeight: 700, cursor: busy ? 'wait' : 'pointer' }}>{tx('Activer maintenant')}</button>)
          : notice(<Clock size={22} color="var(--warning)" aria-hidden />, tx('En attente d’activation'),
            tx('Votre demande : {0}. L’équipe Sellio vous appelle pour l’activer. Rien n’est payé avant.', [tx(PLAN_NAME[current])])))}
      {!setup && current && pendingPlan && notice(<Clock size={22} color="var(--warning)" aria-hidden />,
        pendingFrom ? tx('Passe en {0} le {1}', [tx(PLAN_NAME[pendingPlan]), fmt.date(pendingFrom)])
          : tx('Demande de passage en {0} : en attente de l’équipe Sellio', [tx(PLAN_NAME[pendingPlan])]), null)}
      {blocked && <div role="status" style={{ fontSize: 13, color: 'var(--warning)', marginBottom: 12 }}>{tx(blocked)}</div>}
      {!blocked && lockedUntil && (
        <div role="status" style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13, color: 'var(--text-muted)', marginBottom: 12, textAlign: 'start' }}>
          <Clock size={16} color="var(--warning)" aria-hidden style={{ flexShrink: 0, marginTop: 1 }} />
          <span><strong style={{ color: 'var(--text)' }}>{tx('Prochain changement de formule possible le {0} à {1}.', [fmtDate(lockedUntil, { day: '2-digit', month: 'long', year: 'numeric' }), fmtDateTime(lockedUntil, { hour: '2-digit', minute: '2-digit' })])}</strong>{' '}{tx('La formule ne change qu’une fois tous les 7 jours.')}</span>
        </div>
      )}
      {setup && !blocked && <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 10, textAlign: 'start' }}>{tx('Vous vous êtes trompé de formule ? Choisissez la bonne, votre demande est remplacée.')}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
        {plans.map((p) => {
          const mine = p === current
          const asked = p === pendingPlan
          const change = !blocked && !lockedUntil ? planChange(ctx, p, prices, fmt) : null
          const label = !current ? tx('Choisir') : setup ? tx('Choisir à la place') : tx('Changer pour cette formule')
          return (
            <div key={p} data-guide={`plan-${p}`} style={{ padding: 18, borderRadius: 16, background: 'var(--card)', textAlign: 'start',
              border: `1px solid ${mine ? (setup ? 'var(--warning)' : 'var(--brand)') : 'var(--border)'}`, display: 'flex', flexDirection: 'column', gap: 8,
              transition: 'border-color .2s' }}>
              <div style={{ fontWeight: 700, fontSize: 15 }}>{tx(PLAN_NAME[p])}</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--brand)' }}>{planPrice(p, prices, loc)}</div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)', flex: 1 }}>{tx(BLURB[p])}</div>
              {mine ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: setup ? 'var(--warning)' : 'var(--success)' }}>
                  {setup ? <Clock size={16} aria-hidden /> : <Check size={16} aria-hidden />}{setup ? tx('Votre demande') : tx('Votre formule')}
                </div>
              ) : asked ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: 'var(--warning)' }}><Clock size={16} aria-hidden />{tx('Demandée')}</div>
              ) : (
                <button type="button" onClick={() => open(p)} disabled={busy || !change}
                  aria-haspopup="dialog" aria-label={`${label} : ${tx(PLAN_NAME[p])}`}
                  style={{ height: 40, borderRadius: 10, border: 0, background: 'var(--brand)', color: '#fff', fontWeight: 700, cursor: busy ? 'wait' : change ? 'pointer' : 'not-allowed', opacity: change ? 1 : 0.55, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  {busy && dialog?.kind === 'plan' && dialog.plan === p && <Loader2 size={15} className="animate-spin" aria-hidden />}{label}
                </button>
              )}
            </div>
          )
        })}
      </div>

      {dialog && (
        <PlanChangeDialog title={dialog.title} lines={dialog.lines} cta={dialog.cta} tone={dialog.tone} busy={busy} error={error}
          onConfirm={confirm} onClose={() => { if (!busy) { setDialog(null); setError(null) } }} />
      )}
    </div>
  )
}
