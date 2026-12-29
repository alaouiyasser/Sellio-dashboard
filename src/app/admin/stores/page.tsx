'use client'
// Founder console → « Liste d'appels » (/admin/stores, the link of the API's phone alerts). One page per status
// (founder's ask, 29 Dec 2026): « À appeler », « Planifiés », « Pas répondu », « Intéressés », « Fermés », plus
// « Boutiques » (drafts, pictures, domains). A result moves the person to its page; « Planifier » gives a time and the
// founder's phone gets a push then (API sweepCallReminders, link ?tab=planifie&k=<key>). From GET /admin/calls:
//   • accounts waiting for the call: the founder calls, then « Activer » during the call (or « Refuser » with a reason
//     the merchant reads). With the modular billing, activation gives no free deliveries: the merchant picks his plan.
//   • people who PASSED the quiz but never created the account (signup failed or abandoned): their WhatsApp number is
//     in the quiz, the founder calls them and creates the account with them; « Retirer » takes them off the list.
// Each person has a ready call summary (« fiche d'appel »): quiz answers, delivery company, dates, what to say.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  AlertTriangle, Bell, BellRing, CalendarClock, CheckCircle2, ChevronDown, ChevronUp, Clock, Copy, EyeOff, Flame, Loader2, MessageCircle, Phone, RefreshCw,
  UserX, XCircle,
} from 'lucide-react'
import { adminApi, type ApprovePlan, type CallDismissReason, type CallItem, type CallOutcome, type CallQueue, type CallStage, type CallState } from '@/lib/admin-api'
import CallResults, { CallHistory, CallStatusBadge } from '@/components/admin/CallResults'
import { PLANNED_GROUPS, STAGES, isStage, itemStage, plannedByMerchant, plannedGroup, sortStage, stageOf, todayPlan, whenText } from '@/lib/call-stages'
import { enableFounderPush, founderPushState, type PushState } from '@/lib/founder-push'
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

/** Volume badge on the card: the big ones stand out, « 0 commande » is said. */
const VOLUME: Record<CallItem['priority'], { tone: 'destructive' | 'warning' | 'muted' | null; color: string }> = {
  hot: { tone: 'destructive', color: 'var(--destructive)' },
  warm: { tone: 'warning', color: 'var(--warning)' },
  normal: { tone: null, color: 'var(--brand)' },
  zero: { tone: 'muted', color: 'var(--border)' },
}
const VOLUME_TEXT: Record<string, string> = { '0': '0 commande', '1-5': '1-5 / jour', '6-15': '6-15 / jour', '16-30': '16-30 / jour', '30+': '30+ / jour' }
type Tab = CallStage | 'boutiques'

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

/** « 06 12 34 56 78 » (Moroccan numbers), else the number as given. */
function localPhone(p: string): string {
  const d = p.replace(/\D/g, '')
  const nsn = d.startsWith('212') ? d.slice(3) : d.startsWith('0') ? d.slice(1) : d
  return /^[5-7]\d{8}$/.test(nsn) ? `0${nsn}`.replace(/(\d{2})(?=\d)/g, '$1 ') : p
}
const telLink = (p: string) => `tel:${p.replace(/[^\d+]/g, '')}`
const scrollToCard = (key: string) => setTimeout(() => document.getElementById(`call-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120)

export default function AdminCallListPage() {
  const [queue, setQueue] = useState<CallQueue | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [tab, setTabState] = useState<Tab>('a_appeler')
  /** The person a phone reminder points to (?k=…): his card is scrolled to and outlined. */
  const [focus, setFocus] = useState<string | null>(null)
  /** The address is read once, with the first list (a phone reminder opens ?tab=planifie&k=…). */
  const fromUrl = useRef(true)
  /** The request being refused: its reason is asked under the card before anything is sent. */
  const [refusing, setRefusing] = useState<{ key: string; reason: string } | null>(null)
  /** The quiz lead being removed: a reason is picked first. */
  const [removing, setRemoving] = useState<{ key: string; reason: CallDismissReason } | null>(null)
  /** Open call summaries (closed by default: the card shows the essentials). */
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [modular, setModular] = useState<boolean | null>(null)
  useEffect(() => { modularEnabled().then(setModular) }, [])
  /** The account being activated with no plan yet: its plan is picked under the card before anything is sent. */
  const [choosing, setChoosing] = useState<{ key: string; plan: ApprovePlan | null } | null>(null)
  /** Accounts activated from this page: their login link stays at hand at the top (to send during the call). */
  const [activated, setActivated] = useState<{ tenantId: string; name: string }[]>([])
  const [prices, setPrices] = useState<Prices | null>(null)
  useEffect(() => { if (choosing && !prices) billingApi.prices().then(setPrices).catch(() => { /* labels without prices */ }) }, [choosing, prices])
  const [push, setPush] = useState<PushState | null>(null)
  useEffect(() => { founderPushState().then(setPush) }, [])
  /** Re-render every minute: « en retard » and the times move on their own. */
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t) }, [])

  const setTab = (t: Tab) => {
    setTabState(t); setFocus(null)
    const u = new URL(window.location.href); u.searchParams.set('tab', t); u.searchParams.delete('k')
    window.history.replaceState(null, '', u.toString())
    window.scrollTo({ top: 0 })
  }

  const load = useCallback(() => {
    adminApi.calls().then((q) => {
      setQueue(q); setError(null)
      if (!fromUrl.current) return
      fromUrl.current = false
      const p = new URLSearchParams(window.location.search)
      const k = p.get('k'), t = p.get('tab')
      const it = k ? q.items.find((x) => x.key === k) : undefined
      if (it) { setTabState(itemStage(it)); setFocus(it.key); scrollToCard(it.key) }
      else if (t === 'boutiques' || isStage(t)) setTabState(t)
    }).catch((e) => setError(e.message))
  }, [])
  useEffect(load, [load])
  // « Activer » pressed in the bell or a new-signup popup: the list follows. Coming back to the app: fresh list.
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') load() }
    window.addEventListener(CALLS_CHANGED_EVENT, load)
    document.addEventListener('visibilitychange', onVisible)
    return () => { window.removeEventListener(CALLS_CHANGED_EVENT, load); document.removeEventListener('visibilitychange', onVisible) }
  }, [load])

  const byStage = useMemo(() => {
    const g: Record<CallStage, CallItem[]> = { a_appeler: [], planifie: [], sans_reponse: [], interesse: [], ferme: [] }
    for (const it of queue?.items ?? []) g[itemStage(it)].push(it)
    for (const st of STAGES) g[st.id] = sortStage(st.id, g[st.id])
    return g
  }, [queue])
  const today = useMemo(() => todayPlan(queue?.items ?? [], now), [queue, now])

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
      load()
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

  /** A result saved: the card moves to its page at once; the toast says where (with a way to follow it). */
  function savedResult(it: CallItem, calls: CallState, apiStage: CallStage | undefined, outcome: CallOutcome) {
    const stage = apiStage ?? stageOf(calls)
    setQueue((q) => (q ? { ...q, items: q.items.map((x) => (x.key === it.key ? { ...x, calls, stage } : x)) } : q))
    const label = STAGES.find((s) => s.id === stage)?.label ?? ''
    const what = (outcome === 'planifie' || outcome === 'rappeler') && calls.callbackAt
      ? `Appel planifié ${whenText(calls.callbackAt)} : vous serez notifié à cette heure`
      : `« ${it.name} » → ${label}`
    toast.success(what, stage === tab ? undefined : { action: { label: 'Voir', onClick: () => { setTab(stage); setFocus(it.key); scrollToCard(it.key) } } })
  }

  async function copy(it: CallItem) {
    try { await navigator.clipboard.writeText(it.summaryText); toast.success('Fiche copiée') }
    catch { toast.error('Copie impossible sur cet appareil') }
  }

  async function turnOnPush() {
    try { setPush(await enableFounderPush()) } catch (e) { toast.error((e as Error).message || 'Activation impossible') }
  }

  const count = (st: CallStage) => byStage[st].length
  const list = tab === 'boutiques' ? [] : byStage[tab]

  function card(it: CallItem) {
    const phones = [...new Set(it.phones.filter((x) => !!waLink(x)))]
    const opened = open[it.key] ?? false
    const vol = VOLUME[it.priority]
    const stage = itemStage(it)
    const at = it.calls?.callbackAt ?? null
    const late = !!at && plannedGroup(at, now) === 'retard'
    const highlights = (it.summary.highlights ?? it.summary.facts.filter((f) => ['Livraison', 'Site', 'Problèmes'].includes(f.label)).map((f) => f.value))
      .filter((h) => h !== VOLUME_TEXT[it.ordersBucket ?? ''])
    const lastCall = it.calls?.lastCall ?? null
    return (
      <Card key={it.key} pad={false} style={{
        borderLeft: `4px solid ${vol.color}`,
        outline: focus === it.key ? '2px solid var(--brand)' : undefined, outlineOffset: 2, scrollMarginTop: 120,
      }}>
        <div id={`call-${it.key}`} style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* Who */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', flex: 1, minWidth: 0 }}>
            {it.kind === 'activation' && it.tenantId
              ? <Link href={`/admin/merchants/${it.tenantId}`} style={{ color: 'var(--brand)', fontWeight: 700, fontSize: 15.5, textDecoration: 'none' }}>{it.name}</Link>
              : <span style={{ fontWeight: 700, fontSize: 15.5, color: 'var(--text)' }}>{it.name}</span>}
            {it.ordersBucket && <Badge tone={vol.tone ?? 'muted'}>{it.priority === 'hot' && <Flame size={11} />}{VOLUME_TEXT[it.ordersBucket] ?? it.ordersBucket}</Badge>}
            {it.kind === 'quiz' && <Badge tone="brand"><UserX size={11} /> Compte pas créé</Badge>}
            {stage !== 'a_appeler' && <CallStatusBadge calls={it.calls} />}
          </div>
            {it.kind === 'activation' && stage !== 'ferme' && (
              <button type="button" onClick={() => approve(it)} disabled={busy !== null} style={{ ...btn('ghost'), padding: '6px 10px', color: 'var(--success)', flexShrink: 0, opacity: busy !== null ? 0.6 : 1 }}>
                {busy === it.key && choosing?.key !== it.key ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Activer
              </button>
            )}
          </div>

          {/* When (planned) / last try (no answer) */}
          {stage === 'planifie' && at && (
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6, fontSize: 13.5, lineHeight: 1.4, fontWeight: 700, color: late ? 'var(--destructive)' : 'var(--text)' }}>
              <CalendarClock size={15} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                {late ? `En retard · prévu ${whenText(at, now)}` : whenText(at, now)}
                {plannedByMerchant(it) && it.contact && <span style={{ fontWeight: 600, color: 'var(--text-muted)' }}> · {it.contact.channel === 'whatsapp' ? 'il préfère WhatsApp' : 'il préfère un appel'} (son choix)</span>}
                {!plannedByMerchant(it) && it.calls?.last?.note && <span style={{ fontWeight: 500, color: 'var(--text-muted)' }}> · « {it.calls.last.note} »</span>}
              </span>
            </div>
          )}
          {stage === 'sans_reponse' && lastCall && (
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>Dernier essai : {dateFr(lastCall.at, true)}</div>
          )}

          {/* Quiz answers, one line */}
          {highlights.length > 0 && (
            <div style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.45 }}>{highlights.join(' · ')}</div>
          )}

          {/* Reach him */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {phones.length === 0 ? <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Pas de numéro</span> : phones.map((ph) => (
              <span key={ph} style={{ display: 'flex', gap: 6, flex: '1 1 100%' }}>
                <a href={telLink(ph)} style={{ ...btn('primary'), flex: '1 1 0', justifyContent: 'center', minHeight: 44, fontSize: 14, textDecoration: 'none' }}>
                  <Phone size={15} /> {localPhone(ph)}
                </a>
                <a href={waLink(ph)!} target="_blank" rel="noreferrer" style={{ ...btn('ghost'), justifyContent: 'center', minHeight: 44, fontSize: 14, color: 'var(--success)', textDecoration: 'none' }}>
                  <MessageCircle size={15} /> WhatsApp
                </a>
              </span>
            ))}
          </div>

          {/* What came of the call: moves him to his page */}
          <CallResults item={it} ready={queue?.resultsReady === true} onSaved={(calls, st, outcome) => savedResult(it, calls, st, outcome)} />

          <button type="button" onClick={() => setOpen((o) => ({ ...o, [it.key]: !opened }))} aria-expanded={opened}
            style={{ alignSelf: 'flex-start', background: 'none', border: 0, padding: '2px 0', color: 'var(--text-muted)', fontSize: 13, fontWeight: 650, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            {opened ? <ChevronUp size={14} /> : <ChevronDown size={14} />} {opened ? 'Masquer la fiche' : 'Fiche : toutes ses réponses au quiz'}
          </button>
        </div>

        {choosing?.key === it.key && (
          <form onSubmit={(e) => approveWithPlan(e, it)} style={{ padding: '0 16px 16px', display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 620 }}>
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

        {opened && (
          <div style={{ borderTop: '1px solid var(--border)', padding: '14px 16px 16px', display: 'grid', gap: 18, gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
            <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'max-content 1fr', columnGap: 14, rowGap: 7, fontSize: 13, alignContent: 'start' }}>
              {it.summary.facts.map((f) => (
                <div key={f.label} style={{ display: 'contents' }}>
                  <dt style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{f.label}</dt>
                  <dd style={{ margin: 0, color: 'var(--text)', overflowWrap: 'anywhere' }}>{f.value}</dd>
                </div>
              ))}
              {it.contact && (
                <div style={{ display: 'contents' }}>
                  <dt style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Son choix</dt>
                  <dd style={{ margin: 0, color: 'var(--text)' }}>{it.contact.channel === 'whatsapp' ? 'WhatsApp' : 'Un appel'} : {dateFr(it.contact.at, true)}</dd>
                </div>
              )}
              {!it.contact && it.callMoment && (
                <div style={{ display: 'contents' }}>
                  <dt style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Moment</dt>
                  <dd style={{ margin: 0, color: 'var(--text)' }}>{CALL_MOMENT[it.callMoment]}</dd>
                </div>
              )}
              {it.store && (
                <div style={{ display: 'contents' }}>
                  <dt style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Boutique</dt>
                  <dd style={{ margin: 0, color: 'var(--text)' }}>{it.store.name} ({it.store.slug})</dd>
                </div>
              )}
              {it.kind === 'quiz' && (
                <div style={{ display: 'contents' }}>
                  <dt style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Quiz</dt>
                  <dd style={{ margin: 0, color: 'var(--text)' }}>{it.quizExpiresInHours !== null ? `Encore valable ${it.quizExpiresInHours} h` : 'Expiré'}</dd>
                </div>
              )}
              {it.existingAccount && (
                <div style={{ display: 'contents' }}>
                  <dt style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Ancien compte</dt>
                  <dd style={{ margin: 0 }}><Link href={`/admin/merchants/${it.existingAccount.id}`} style={{ color: 'var(--brand)' }}>{it.existingAccount.name || 'sans nom'}</Link></dd>
                </div>
              )}
            </dl>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>À dire pendant l’appel</div>
              <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: 'var(--text)', lineHeight: 1.5 }}>
                {it.summary.talkingPoints.map((t) => <li key={t}>{t}</li>)}
              </ul>
              {(it.calls?.history.length ?? 0) > 0 && (
                <>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginTop: 4 }}>Historique</div>
                  <CallHistory calls={it.calls} />
                </>
              )}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" onClick={() => copy(it)} style={btn('ghost')}><Copy size={14} /> Copier la fiche</button>
                {it.kind === 'activation' ? (
                  <button type="button" onClick={() => { setRemoving(null); setChoosing(null); setRefusing({ key: it.key, reason: '' }) }} disabled={busy !== null || refusing?.key === it.key}
                    style={{ ...btn('danger'), opacity: busy !== null || refusing?.key === it.key ? 0.6 : 1 }}>
                    <XCircle size={14} /> Refuser le compte
                  </button>
                ) : (
                  <button type="button" onClick={() => { setRefusing(null); setRemoving({ key: it.key, reason: 'appele' }) }}
                    disabled={busy !== null || removing?.key === it.key || !queue?.marksReady}
                    title={queue?.marksReady ? undefined : 'Exécutez d’abord le SQL call_list_marks'}
                    style={{ ...btn('ghost'), opacity: busy !== null || removing?.key === it.key || !queue?.marksReady ? 0.6 : 1 }}>
                    <EyeOff size={14} /> Retirer de la liste
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {refusing?.key === it.key && (
          <form onSubmit={(e) => reject(e, it)} style={{ padding: '0 16px 16px', display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 560 }}>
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
          <form onSubmit={(e) => remove(e, it)} style={{ padding: '0 16px 16px', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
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
      </Card>
    )
  }

  const tabs: { id: Tab; label: string; n: number | null; alert: number }[] = [
    ...STAGES.map((s) => ({ id: s.id as Tab, label: s.label, n: queue ? count(s.id) : null, alert: s.id === 'planifie' ? today.late : 0 })),
    { id: 'boutiques', label: 'Boutiques', n: null, alert: 0 },
  ]

  return (
    <div className="admin-page" style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 1100 }}>
      <PageHead title="Liste d’appels"
        right={<button type="button" onClick={load} aria-label="Actualiser" title="Actualiser" style={btn('ghost')}><RefreshCw size={14} /></button>} />

      {error && <ErrorBox message={error} onRetry={load} />}

      {activated.map((a) => (
        <div key={a.tenantId} style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '12px 16px', borderRadius: 14, border: '1px solid color-mix(in srgb, var(--success) 40%, var(--border))', background: 'var(--card)' }}>
          <CheckCircle2 size={18} color="var(--success)" />
          <span style={{ fontSize: 13.5, fontWeight: 650, color: 'var(--text)' }}>« {a.name} » est activé : envoyez-lui son lien pour entrer sans mot de passe.</span>
          <LoginLinkButton tenantId={a.tenantId} compact />
        </div>
      ))}

      {/* Today's plan */}
      {queue && (today.late > 0 || today.today > 0) && (
        <button type="button" onClick={() => setTab('planifie')} style={{
          display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', borderRadius: 14, textAlign: 'left', cursor: 'pointer', width: '100%',
          border: `1px solid ${today.late > 0 ? 'color-mix(in srgb, var(--destructive) 45%, var(--border))' : 'var(--border)'}`,
          background: today.late > 0 ? 'color-mix(in srgb, var(--destructive) 8%, var(--card))' : 'var(--card)', color: 'var(--text)',
        }}>
          <CalendarClock size={18} color={today.late > 0 ? 'var(--destructive)' : 'var(--brand)'} style={{ flexShrink: 0 }} />
          <span style={{ fontSize: 13.5, lineHeight: 1.45 }}>
            {today.late > 0 && <strong style={{ color: 'var(--destructive)' }}>{today.late} en retard. </strong>}
            {today.today > 0
              ? <>Aujourd’hui : {today.today} appel{today.today > 1 ? 's' : ''} prévu{today.today > 1 ? 's' : ''}{today.next ? <>, prochain à <strong>{whenText(today.next.at, now)}</strong> avec {today.next.name}</> : null}.</>
              : 'Rien d’autre de prévu aujourd’hui.'}
          </span>
        </button>
      )}

      {/* Pages */}
      <div role="tablist" aria-label="Statuts" style={{
        position: 'sticky', top: 0, zIndex: 5, display: 'flex', gap: 6, overflowX: 'auto', padding: '8px 0', margin: '0 -4px',
        background: 'var(--bg, var(--background))', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none',
      }}>
        {tabs.map((t) => {
          const on = tab === t.id
          return (
            <button key={t.id} type="button" role="tab" aria-selected={on} onClick={() => setTab(t.id)} style={{
              flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 14px', minHeight: 40, borderRadius: 999, cursor: 'pointer',
              fontSize: 13.5, fontWeight: 700, whiteSpace: 'nowrap',
              border: `1.5px solid ${on ? 'var(--brand)' : 'var(--border)'}`, background: on ? 'var(--brand)' : 'var(--card)', color: on ? '#fff' : 'var(--text)',
            }}>
              {t.label}
              {t.n !== null && <span style={{ fontWeight: 650, opacity: on ? 0.9 : 0.6 }}>{t.n}</span>}
              {t.alert > 0 && <span aria-label={`${t.alert} en retard`} style={{ width: 8, height: 8, borderRadius: 99, background: on ? '#fff' : 'var(--destructive)' }} />}
            </button>
          )
        })}
      </div>

      {tab === 'planifie' && push !== null && push !== 'on' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '10px 14px', borderRadius: 12, border: '1px solid var(--border)', background: 'var(--card)', fontSize: 13, color: 'var(--text-muted)' }}>
          <Bell size={15} color="var(--warning)" style={{ flexShrink: 0 }} />
          <span style={{ flex: 1, minWidth: 200 }}>
            {push === 'off' && 'Les rappels ne sont pas activés sur cet appareil.'}
            {push === 'denied' && 'Notifications refusées : réactivez-les dans les réglages du téléphone (Notifications → Sellio).'}
            {push === 'unsupported' && 'Sur iPhone, ouvrez Sellio depuis l’écran d’accueil pour recevoir les rappels.'}
          </span>
          {push === 'off' && <button type="button" onClick={turnOnPush} style={btn('primary')}><BellRing size={14} /> Activer les rappels</button>}
        </div>
      )}

      {queue && !queue.marksReady && queue.counts.quizOnly > 0 && tab !== 'boutiques' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 12, border: '1px solid var(--border)', background: 'var(--card)', fontSize: 12.5, color: 'var(--text-muted)' }}>
          <AlertTriangle size={15} color="var(--warning)" style={{ flexShrink: 0 }} />
          Exécutez docs/sql/2026-12-23-call-list-marks.sql dans Supabase pour « Retirer de la liste ».
        </div>
      )}

      {tab === 'boutiques' ? (
        <>
          <DraftStoresCard />
          <StoreImagesCard />
          <StoreDomainCard />
        </>
      ) : !queue ? (!error && <Skeleton h={180} />) : list.length === 0 ? (
        <Card><p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)' }}>{STAGES.find((s) => s.id === tab)?.empty}</p></Card>
      ) : tab === 'planifie' ? (
        PLANNED_GROUPS.map((g) => {
          const rows = list.filter((it) => it.calls?.callbackAt && plannedGroup(it.calls.callbackAt, now) === g.id)
          if (!rows.length) return null
          return (
            <section key={g.id} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '6px 0 0', fontSize: 12.5, fontWeight: 750, textTransform: 'uppercase', letterSpacing: '0.04em', color: g.id === 'retard' ? 'var(--destructive)' : 'var(--text)' }}>
                <Clock size={14} /> {g.label} <span style={{ fontWeight: 600, color: 'var(--text-muted)' }}>({rows.length})</span>
              </h2>
              {rows.map(card)}
            </section>
          )
        })
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>{list.map(card)}</div>
      )}
    </div>
  )
}
