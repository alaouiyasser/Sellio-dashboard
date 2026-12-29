'use client'
// Founder console → « Liste d'appels » (/admin/stores, the link of the API's phone alerts). Everyone to call, hot leads
// first (16-30 / 30+ orders a day in the quiz), from GET /admin/calls:
//   • accounts waiting for the call: the founder calls, then « Activer » during the call (or « Refuser » with a reason
//     the merchant reads). With the modular billing, activation gives no free deliveries: the merchant picks his plan.
//   • people who PASSED the quiz but never created the account (signup failed or abandoned): their WhatsApp number is
//     in the quiz, the founder calls them and creates the account with them; « Retirer » takes them off the list.
// Each person has a ready call summary (« fiche d'appel »): quiz answers, delivery company, dates, what to say.
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  AlertTriangle, BarChart3, CheckCircle2, ChevronDown, ChevronUp, Clock, Copy, EyeOff, Flame, Loader2, MessageCircle, Phone, RefreshCw,
  Repeat, Sprout, UserX, XCircle, type LucideIcon,
} from 'lucide-react'
import { adminApi, type ApprovePlan, type CallDismissReason, type CallItem, type CallPriority, type CallQueue, type CallState } from '@/lib/admin-api'
import CallResults, { CallStatusBadge } from '@/components/admin/CallResults'
import { billingApi } from '@/lib/billing-api'
import { plansOffered, pctText, type Prices } from '@/lib/billing'
import { waLink } from '@/lib/storefront'
import { modularEnabled } from '@/lib/admin-billing-api'
import { Badge, Card, PageHead, Skeleton, ErrorBox, dateFr, btn, inputStyle } from '@/components/admin/ui'
import DraftStoresCard from '@/components/admin/DraftStoresCard'
import StoreImagesCard from '@/components/admin/StoreImagesCard'
import StoreDomainCard from '@/components/admin/StoreDomainCard'
import LoginLinkButton from '@/components/admin/LoginLinkButton'
import { CALLS_CHANGED_EVENT } from '@/components/admin/SignupCard'

/** The time the merchant picked on his waiting screen (call-first access). */
const CALL_MOMENT: Record<'matin' | 'apres_midi' | 'soir', string> = { matin: 'Le matin', apres_midi: 'L’après-midi', soir: 'Le soir' }

const PRIORITY: Record<CallPriority, { title: string; badge: string; icon: LucideIcon; tone: 'destructive' | 'warning' | 'brand' | 'muted'; color: string }> = {
  hot: { title: 'Leads chauds : à appeler en premier', badge: 'Chaud', icon: Flame, tone: 'destructive', color: 'var(--destructive)' },
  warm: { title: '6 à 15 commandes par jour', badge: '6-15 / jour', icon: BarChart3, tone: 'warning', color: 'var(--warning)' },
  normal: { title: 'À appeler', badge: '', icon: Phone, tone: 'brand', color: 'var(--brand)' },
  zero: { title: '« 0 commande » : en dernier', badge: '0 commande', icon: Sprout, tone: 'muted', color: 'var(--border)' },
}
const ORDER: CallPriority[] = ['hot', 'warm', 'normal', 'zero']

const DISMISS: { id: CallDismissReason; label: string }[] = [
  { id: 'appele', label: 'Appelé, c’est réglé' },
  { id: 'injoignable', label: 'Injoignable' },
  { id: 'pas_interesse', label: 'Pas intéressé' },
  { id: 'doublon', label: 'Doublon / test' },
  { id: 'autre', label: 'Autre' },
]

/** « Activer » on an account with no plan yet (every quiz sign-up): the plan picked with the merchant during the
 *  call, or « later ». What each choice does is said before it is sent (rules: API store-builder approveActivation). */
function planOptions(it: CallItem, prices: Prices | null): { id: ApprovePlan; label: string; detail: string }[] {
  const dh = (n: number | undefined) => (typeof n === 'number' ? `${n} DH par mois` : 'Abonnement mensuel')
  const rate = prices ? pctText(prices.siteCommissionRate) : 'Un pourcentage'
  const paid = 'payé par virement : le compte s’ouvre quand le premier mois est enregistré dans Facturation (ou offert)'
  const all: Record<Exclude<ApprovePlan, 'later'>, { label: string; detail: string }> = {
    site_pct: { label: 'Site au pourcentage', detail: `${rate} sur chaque commande de sa boutique Sellio, pas d’abonnement : le compte s’ouvre tout de suite.` },
    site_flat: { label: 'Site forfait', detail: `${dh(prices?.plans.site_flat)}, ${paid}.` },
    essentiel: { label: 'Essentiel', detail: `${dh(prices?.plans.essentiel)}, ${paid}.` },
  }
  return [
    ...plansOffered(it.signupHasSite).map((id) => ({ id, ...all[id] })),
    { id: 'later', label: 'Il choisira lui-même', detail: 'Son compte s’ouvre sur le choix de la formule ; Sellio ne fait rien avant que vous activiez son choix dans Facturation.' },
  ]
}

const telLink = (p: string) => `tel:${p.replace(/[^\d+]/g, '')}`

export default function AdminCallListPage() {
  const [queue, setQueue] = useState<CallQueue | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  /** The request being refused: its reason is asked under the card before anything is sent. */
  const [refusing, setRefusing] = useState<{ key: string; reason: string } | null>(null)
  /** The quiz lead being removed: a reason is picked first. */
  const [removing, setRemoving] = useState<{ key: string; reason: CallDismissReason } | null>(null)
  /** Open call summaries; hot leads are open by default. */
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [modular, setModular] = useState<boolean | null>(null)
  useEffect(() => { modularEnabled().then(setModular) }, [])
  // « Mot de passe oublié »: whether the WhatsApp code can leave now (checked without sending anything).
  const [resetChannel, setResetChannel] = useState<{ ready: boolean; channel: string; instance?: string | null; state?: string | null } | null>(null)
  useEffect(() => { adminApi.authChannel().then(setResetChannel).catch(() => setResetChannel(null)) }, [])
  /** The account being activated with no plan yet: its plan is picked under the card before anything is sent. */
  const [choosing, setChoosing] = useState<{ key: string; plan: ApprovePlan | null } | null>(null)
  /** Accounts activated from this page: their login link stays at hand at the top (to send during the call). */
  const [activated, setActivated] = useState<{ tenantId: string; name: string }[]>([])
  const [prices, setPrices] = useState<Prices | null>(null)
  useEffect(() => { if (choosing && !prices) billingApi.prices().then(setPrices).catch(() => { /* labels without prices */ }) }, [choosing, prices])

  const load = useCallback(() => {
    adminApi.calls().then((q) => { setQueue(q); setError(null) }).catch((e) => setError(e.message))
  }, [])
  useEffect(load, [load])
  // « Activer » pressed in the bell or a new-signup popup: the list follows.
  useEffect(() => {
    window.addEventListener(CALLS_CHANGED_EVENT, load)
    return () => window.removeEventListener(CALLS_CHANGED_EVENT, load)
  }, [load])

  const groups = useMemo(() => {
    const g: Record<CallPriority, CallItem[]> = { hot: [], warm: [], normal: [], zero: [] }
    for (const it of queue?.items ?? []) g[it.priority].push(it)
    return g
  }, [queue])
  const expiring = useMemo(() => (queue?.items ?? []).filter((i) => i.kind === 'quiz' && i.priority === 'hot' && i.quizExpiresInHours !== null)
    .sort((a, b) => (a.quizExpiresInHours ?? 0) - (b.quizExpiresInHours ?? 0))[0] ?? null, [queue])

  const isOpen = (it: CallItem) => open[it.key] ?? it.priority === 'hot'
  const drop = (it: CallItem) => setQueue((q) => (q ? { ...q, items: q.items.filter((x) => x.key !== it.key) } : q))

  async function act(it: CallItem, send: () => Promise<unknown>, done: string) {
    setBusy(it.key)
    try {
      await send()
      drop(it)
      setRefusing((x) => (x?.key === it.key ? null : x))
      setRemoving((x) => (x?.key === it.key ? null : x))
      setChoosing((x) => (x?.key === it.key ? null : x))
      toast.success(done)
      load() // counts and order come from the API
    } catch (e) {
      toast.error((e as Error).message)
      load() // e.g. already handled elsewhere: show the real list again
    } finally { setBusy(null) }
  }

  const justActivated = (it: CallItem) => { if (it.tenantId) setActivated((l) => [{ tenantId: it.tenantId!, name: it.name }, ...l.filter((x) => x.tenantId !== it.tenantId)].slice(0, 5)) }

  function approve(it: CallItem) {
    if (!it.requestId) return
    setRefusing(null); setRemoving(null)
    // Modular billing and no plan yet (quiz sign-ups): the plan is asked under the card, during the call.
    if (modular === true && !it.planChoice) { setChoosing({ key: it.key, plan: null }); return }
    const gift = modular === true ? 'sa formule s’active avec' : 'il reçoit 20 livraisons offertes'
    if (!confirm(`Activer « ${it.name} » ? Son dashboard s’ouvre et ${gift} : faites-le pendant l’appel, puis connectez sa société de livraison ensemble.`)) return
    act(it, () => adminApi.approveActivation(it.requestId!).then(() => justActivated(it)), `« ${it.name} » est activé`)
  }

  function approveWithPlan(e: React.FormEvent, it: CallItem) {
    e.preventDefault()
    const plan = choosing?.key === it.key ? choosing.plan : null
    if (!it.requestId || !plan || busy !== null) return
    act(it, () => adminApi.approveActivation(it.requestId!, plan).then(() => justActivated(it)), `« ${it.name} » est activé`)
  }

  function reject(e: React.FormEvent, it: CallItem) {
    e.preventDefault()
    const reason = refusing?.reason.trim() ?? ''
    if (!it.requestId || reason.length < 3 || busy !== null) return
    act(it, () => adminApi.rejectActivation(it.requestId!, reason), `Demande de « ${it.name} » refusée`)
  }

  function remove(e: React.FormEvent, it: CallItem) {
    e.preventDefault()
    if (!it.sessionId || !removing || busy !== null) return
    act(it, () => adminApi.dismissCall(it.sessionId!, removing.reason), `« ${it.name} » retiré de la liste`)
  }

  /** A call result saved: the line shows it at once (its place in the list changes at the next refresh). */
  const savedResult = (it: CallItem, calls: CallState) =>
    setQueue((q) => (q ? { ...q, items: q.items.map((x) => (x.key === it.key ? { ...x, calls } : x)) } : q))

  async function copy(it: CallItem) {
    try { await navigator.clipboard.writeText(it.summaryText); toast.success('Fiche copiée') }
    catch { toast.error('Copie impossible sur cet appareil') }
  }

  const c = queue?.counts
  return (
    <div className="admin-page" style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 1400 }}>
      <PageHead title="Liste d’appels"
        subtitle="Tous ceux à appeler, les plus gros d’abord : les comptes qui attendent votre appel (« Activer » pendant l’appel, puis la livraison ensemble) et ceux qui ont passé le quiz sans créer leur compte. Chaque ligne a sa fiche d’appel."
        right={<button type="button" onClick={load} style={btn('ghost')}><RefreshCw size={14} /> Actualiser</button>} />

      {error && <ErrorBox message={error} onRetry={load} />}

      {resetChannel && !resetChannel.ready && (
        <div role="alert" style={{ padding: '12px 16px', borderRadius: 14, border: '1px solid color-mix(in srgb, var(--warning) 45%, var(--border))', background: 'color-mix(in srgb, var(--warning) 9%, var(--card))', fontSize: 13.5, color: 'var(--text)' }}>
          <b>Code « Mot de passe oublié » : WhatsApp non connecté.</b>{' '}
          {resetChannel.channel === 'evolution'
            ? (resetChannel.instance ? `L’instance Evolution « ${resetChannel.instance} » est ${resetChannel.state ?? 'injoignable'} : reconnectez-la (QR) pour que les marchands reçoivent leur code.` : 'Aucune instance Evolution choisie : ajoutez AUTH_WA_INSTANCE_KEY sur Railway.')
            : 'Le canal Meta n’est pas configuré.'}
          {' '}En attendant, la page propose le support sur WhatsApp.
        </div>
      )}

      {activated.map((a) => (
        <div key={a.tenantId} style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '12px 16px', borderRadius: 14, border: '1px solid color-mix(in srgb, var(--success) 40%, var(--border))', background: 'var(--card)' }}>
          <CheckCircle2 size={18} color="var(--success)" />
          <span style={{ fontSize: 13.5, fontWeight: 650, color: 'var(--text)' }}>« {a.name} » est activé : envoyez-lui son lien pour entrer sans mot de passe.</span>
          <LoginLinkButton tenantId={a.tenantId} compact />
        </div>
      ))}

      {c && c.hot > 0 && (
        <div role="alert" style={{
          display: 'flex', alignItems: 'center', gap: 14, padding: '14px 18px', borderRadius: 14,
          border: '1px solid color-mix(in srgb, var(--destructive) 45%, var(--border))', background: 'color-mix(in srgb, var(--destructive) 9%, var(--card))',
        }}>
          <span style={{ width: 38, height: 38, borderRadius: 11, display: 'grid', placeItems: 'center', background: 'color-mix(in srgb, var(--destructive) 16%, transparent)', flexShrink: 0 }}>
            <Flame size={20} color="var(--destructive)" />
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text)' }}>
              {c.hot} lead{c.hot > 1 ? 's' : ''} chaud{c.hot > 1 ? 's' : ''} à appeler en premier
              {c.hotQuizOnly > 0 && <span style={{ fontWeight: 600, color: 'var(--text-muted)' }}> · dont {c.hotQuizOnly} sans compte</span>}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
              {expiring
                ? `Le quiz de « ${expiring.name} » expire dans ${expiring.quizExpiresInHours} h : appelez-le maintenant, il crée son compte pendant l’appel.`
                : '16 à 30 commandes par jour ou plus, d’après leur réponse au quiz.'}
            </div>
          </div>
        </div>
      )}

      {queue && !queue.marksReady && queue.counts.quizOnly > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 12, border: '1px solid var(--border)', background: 'var(--card)', fontSize: 12.5, color: 'var(--text-muted)' }}>
          <AlertTriangle size={15} color="var(--warning)" style={{ flexShrink: 0 }} />
          Exécutez docs/sql/2026-12-23-call-list-marks.sql dans Supabase pour « Retirer de la liste » et l’alerte téléphone des quiz passés sans compte.
        </div>
      )}

      {c && c.total > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Badge tone="muted">{c.total} à appeler</Badge>
          {c.hot > 0 && <Badge tone="destructive"><Flame size={12} /> {c.hot} chaud{c.hot > 1 ? 's' : ''}</Badge>}
          {c.warm > 0 && <Badge tone="warning">{c.warm} à 6-15 / jour</Badge>}
          {c.quizOnly > 0 && <Badge tone="brand"><UserX size={12} /> {c.quizOnly} sans compte</Badge>}
          {(c.callbacksDue ?? 0) > 0 && <Badge tone="destructive">{c.callbacksDue} à rappeler maintenant</Badge>}
        </div>
      )}

      {!queue ? (!error && <Skeleton h={180} />) : queue.items.length === 0 ? (
        <Card><p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>Personne à appeler pour le moment.</p></Card>
      ) : ORDER.filter((p) => groups[p].length).map((p) => {
        const meta = PRIORITY[p]
        const Icon = meta.icon
        return (
          <section key={p} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '6px 0 0', fontSize: 13, fontWeight: 700, color: 'var(--text)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              <Icon size={15} color={p === 'zero' ? 'var(--text-muted)' : meta.color} /> {meta.title}
              <span style={{ fontWeight: 600, color: 'var(--text-muted)' }}>({groups[p].length})</span>
            </h2>
            {groups[p].map((it) => {
              const phones = [...new Set(it.phones.filter((x) => !!waLink(x)))]
              const opened = isOpen(it)
              return (
                <Card key={it.key} pad={false} style={{ borderLeft: `4px solid ${meta.color}` }}>
                  <div style={{ padding: '14px 18px', display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14 }}>
                    <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 7 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        {it.kind === 'activation' && it.tenantId
                          ? <Link href={`/admin/merchants/${it.tenantId}`} style={{ color: 'var(--brand)', fontWeight: 700, fontSize: 15, textDecoration: 'none' }}>{it.name}</Link>
                          : <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--text)' }}>{it.name}</span>}
                        {meta.badge && <Badge tone={meta.tone}>{p === 'hot' && <Flame size={11} />}{p === 'hot' ? `${meta.badge} · ${it.ordersBucket} / jour` : meta.badge}</Badge>}
                        <CallStatusBadge calls={it.calls} />
                        {it.kind === 'quiz' && <Badge tone="brand"><UserX size={11} /> Compte pas créé</Badge>}
                        {it.kind === 'quiz' && (it.quizExpiresInHours !== null
                          ? <Badge tone="warning"><Clock size={11} /> Quiz valable encore {it.quizExpiresInHours} h</Badge>
                          : <Badge tone="muted">Quiz expiré</Badge>)}
                        {it.quizVisits >= 2 && <Badge tone="muted"><Repeat size={11} /> Revenu {it.quizVisits} fois</Badge>}
                        {it.existingAccount && (
                          <Link href={`/admin/merchants/${it.existingAccount.id}`} style={{ textDecoration: 'none' }}>
                            <Badge tone="warning">Ancien compte : {it.existingAccount.name || 'sans nom'}</Badge>
                          </Link>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', fontSize: 12.5, color: 'var(--text-muted)' }}>
                        {phones.length === 0 ? <span>Pas de numéro</span> : phones.map((ph) => (
                          <span key={ph} style={{ display: 'inline-flex', gap: 10 }}>
                            <a href={waLink(ph)!} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--brand)', fontWeight: 650, textDecoration: 'none' }}>
                              <MessageCircle size={13} /> +{waLink(ph)!.slice('https://wa.me/'.length)}
                            </a>
                            <a href={telLink(ph)} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--text)', fontWeight: 600, textDecoration: 'none' }}><Phone size={13} /> Appeler</a>
                          </span>
                        ))}
                        {it.contact
                          ? <span style={{ fontWeight: 650, color: 'var(--text)' }}>{it.contact.channel === 'whatsapp' ? 'Préfère WhatsApp' : 'Préfère un appel'} : {dateFr(it.contact.at, true)}</span>
                          : <span>Appel : {it.callMoment ? CALL_MOMENT[it.callMoment] : 'pas encore choisi'}</span>}
                        <span>{it.kind === 'quiz' ? `Quiz passé le ${dateFr(it.quizPassedAt ?? it.waitingSince, true)}` : `Inscrit le ${dateFr(it.signupAt ?? it.waitingSince, true)}`}</span>
                        {it.store && <span>Boutique : {it.store.name} ({it.store.slug})</span>}
                      </div>
                    </div>
                    <div style={{ display: 'inline-flex', gap: 8, flexWrap: 'wrap' }}>
                      <button type="button" onClick={() => setOpen((o) => ({ ...o, [it.key]: !opened }))} style={btn('ghost')} aria-expanded={opened}>
                        {opened ? <ChevronUp size={14} /> : <ChevronDown size={14} />} Fiche d’appel
                      </button>
                      {it.kind === 'activation' ? (
                        <>
                          <button type="button" onClick={() => approve(it)} disabled={busy !== null} style={{ ...btn('primary'), opacity: busy !== null ? 0.6 : 1 }}>
                            {busy === it.key && refusing?.key !== it.key && choosing?.key !== it.key ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Activer
                          </button>
                          <button type="button" onClick={() => { setRemoving(null); setChoosing(null); setRefusing({ key: it.key, reason: '' }) }} disabled={busy !== null || refusing?.key === it.key}
                            style={{ ...btn('danger'), opacity: busy !== null || refusing?.key === it.key ? 0.6 : 1 }}>
                            <XCircle size={14} /> Refuser
                          </button>
                        </>
                      ) : (
                        <button type="button" onClick={() => { setRefusing(null); setRemoving({ key: it.key, reason: 'appele' }) }}
                          disabled={busy !== null || removing?.key === it.key || !queue.marksReady}
                          title={queue.marksReady ? undefined : 'Exécutez d’abord le SQL call_list_marks'}
                          style={{ ...btn('ghost'), opacity: busy !== null || removing?.key === it.key || !queue.marksReady ? 0.6 : 1 }}>
                          <EyeOff size={14} /> Retirer
                        </button>
                      )}
                    </div>
                  </div>

                  <CallResults item={it} ready={queue.resultsReady === true} onSaved={(calls) => savedResult(it, calls)} />

                  {choosing?.key === it.key && (
                    <form onSubmit={(e) => approveWithPlan(e, it)} style={{ padding: '0 18px 16px', display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 620 }}>
                      <fieldset style={{ border: 0, margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }} disabled={busy !== null}>
                        <legend style={{ fontWeight: 650, fontSize: 13, marginBottom: 8 }}>Activer « {it.name} » : quelle formule a-t-il choisie avec vous ?</legend>
                        {planOptions(it, prices).map((o) => {
                          const on = choosing.plan === o.id
                          return (
                            <label key={o.id} style={{
                              display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 12px', borderRadius: 12, cursor: 'pointer',
                              border: `1.5px solid ${on ? 'var(--brand)' : 'var(--border)'}`, background: on ? 'color-mix(in srgb, var(--brand) 7%, var(--card))' : 'var(--card)',
                            }}>
                              <input type="radio" name={`plan-${it.key}`} value={o.id} checked={on} onChange={() => setChoosing({ key: it.key, plan: o.id })}
                                style={{ marginTop: 3, accentColor: 'var(--brand)', width: 16, height: 16, flexShrink: 0 }} />
                              <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                <span style={{ fontSize: 13.5, fontWeight: 650, color: 'var(--text)' }}>{o.label}</span>
                                <span style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>{o.detail}</span>
                              </span>
                            </label>
                          )
                        })}
                      </fieldset>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button type="submit" disabled={busy !== null || !choosing.plan} style={{ ...btn('primary'), opacity: busy !== null || !choosing.plan ? 0.6 : 1 }}>
                          {busy === it.key ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Activer le compte
                        </button>
                        <button type="button" onClick={() => setChoosing(null)} disabled={busy !== null} style={btn('ghost')}>Annuler</button>
                      </div>
                    </form>
                  )}

                  {refusing?.key === it.key && (
                    <form onSubmit={(e) => reject(e, it)} style={{ padding: '0 18px 16px', display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 560 }}>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 600, fontSize: 13 }}>
                        Refuser « {it.name} » ? Raison (le marchand la verra) :
                        <textarea autoFocus rows={2} maxLength={500} value={refusing.reason} disabled={busy !== null}
                          onChange={(e) => setRefusing({ key: it.key, reason: e.target.value })}
                          placeholder="Ex. : nous n’avons pas pu vous joindre, rappelez-nous sur WhatsApp" style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit', fontWeight: 400 }} />
                      </label>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button type="submit" disabled={busy !== null || refusing.reason.trim().length < 3}
                          style={{ ...btn('danger'), opacity: busy !== null || refusing.reason.trim().length < 3 ? 0.6 : 1 }}>
                          {busy === it.key ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />} Confirmer le refus
                        </button>
                        <button type="button" onClick={() => setRefusing(null)} disabled={busy !== null} style={btn('ghost')}>Annuler</button>
                      </div>
                    </form>
                  )}

                  {removing?.key === it.key && (
                    <form onSubmit={(e) => remove(e, it)} style={{ padding: '0 18px 16px', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 13, fontWeight: 600 }}>Retirer « {it.name} » de la liste :</span>
                      <select value={removing.reason} onChange={(e) => setRemoving({ key: it.key, reason: e.target.value as CallDismissReason })} disabled={busy !== null} style={inputStyle}>
                        {DISMISS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                      </select>
                      <button type="submit" disabled={busy !== null} style={{ ...btn('primary'), opacity: busy !== null ? 0.6 : 1 }}>
                        {busy === it.key ? <Loader2 size={14} className="animate-spin" /> : <EyeOff size={14} />} Retirer
                      </button>
                      <button type="button" onClick={() => setRemoving(null)} disabled={busy !== null} style={btn('ghost')}>Annuler</button>
                    </form>
                  )}

                  {opened && (
                    <div style={{ borderTop: '1px solid var(--border)', padding: '14px 18px 16px', display: 'grid', gap: 18, gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
                      <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'max-content 1fr', columnGap: 14, rowGap: 7, fontSize: 13, alignContent: 'start' }}>
                        {it.summary.facts.map((f) => (
                          <div key={f.label} style={{ display: 'contents' }}>
                            <dt style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{f.label}</dt>
                            <dd style={{ margin: 0, color: 'var(--text)', overflowWrap: 'anywhere' }}>{f.value}</dd>
                          </div>
                        ))}
                      </dl>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>À dire pendant l’appel</div>
                        <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: 'var(--text)', lineHeight: 1.5 }}>
                          {it.summary.talkingPoints.map((t) => <li key={t}>{t}</li>)}
                        </ul>
                        <div><button type="button" onClick={() => copy(it)} style={btn('ghost')}><Copy size={14} /> Copier la fiche</button></div>
                      </div>
                    </div>
                  )}
                </Card>
              )
            })}
          </section>
        )
      })}

      <DraftStoresCard />
      <StoreImagesCard />
      <StoreDomainCard />
    </div>
  )
}
