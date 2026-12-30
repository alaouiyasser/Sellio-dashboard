'use client'

// « Sellio Team »: the team app on the phone. Each user sees only the tabs of her permissions (À appeler,
// Rappels, À emballer, Suivi, Retours, Aujourd’hui), and the call screen of one order. A decision goes out after
// 5 seconds (« Défaire » takes it back) and the next order opens by itself. While the app is on screen it sends
// one heartbeat a minute (time in the app, for the merchant's Performance page).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { WifiOff, Bell, Bot, ChevronRight, Clock, LayoutDashboard, Loader2, LogOut, MapPin, Package, PackageCheck, RefreshCw, Truck, Undo2, Inbox, CircleCheck, Users } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase'
import { tx } from '@/lib/i18n'
import { useLang } from '@/components/layout/LanguageProvider'
import { confirmApi, ApiError } from '@/lib/confirm-api'
import { addToOutbox, clock as hhmm, isOffline, offlineStore, type OutboxItem } from '@/lib/confirm-offline'
import { confirmPushState, enableConfirmPush, registerConfirmWorker, removeConfirmPush } from '@/lib/confirm-push'
import { keepWorkerFresh } from '@/lib/sw-update'
import type { PushState } from '@/lib/merchant-push'
import { NAV_LABEL, deepLinkOf, neighbours, groupSiblings, nextAfterWithSiblings, unreachableLabel, REFRESH_MS, UNDO_MS, minutesUntil, money, navFor, nextAfter, since, type AppTab, type NavKey, type OrderChip, type PermissionKey, type QueueCard, type QueueData, type DoneCard } from '@/lib/confirm'
import { PackTab, ReturnsTab } from './TeamTabs'
import { DeliveryTab } from './DeliveryTab'
import { HomeTab } from './HomeTab'
import { OrdersTab } from './OrdersTab'
import BottomNav from './BottomNav'
import InstallCard, { type InstallPrompt } from './InstallCard'
import ConfirmLangToggle from './ConfirmLangToggle'
import Badge from './Badge'
import CallScreen, { type Decision } from './CallScreen'
import { ProductThumb } from '@/components/ui/ProductThumb'
import { NotifySettings } from './NotifySettings'
import AfterConfirm, { type AfterPhase } from './AfterConfirm'
import LiveBoard from './LiveBoard'
import { UpsellTab } from './UpsellTab'

const HEARTBEAT_MS = 60_000
type Pending = { orderId: string; decision: Decision; timer: ReturnType<typeof setTimeout>; until: number }

const OUTCOME_LABEL: Record<string, string> = { confirmed: 'Confirmée', canceled: 'Annulée', unreachable: 'Injoignable', postponed: 'Rappel prévu' }
const DECISION_LABEL: Record<Decision['body']['action'], string> = { confirm: 'Confirmée', cancel: 'Annulée', unreachable: 'Injoignable', postpone: 'Rappel prévu' }

export default function ConfirmApp() {
  const { locale } = useLang()
  const [data, setData] = useState<QueueData | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [nav, setNav] = useState<NavKey | null>(null)
  const [focusId, setFocusId] = useState<string | null>(null)
  const [seg, setSeg] = useState<'todo' | 'recall' | 'upsell'>('todo')
  const [upsellCount, setUpsellCount] = useState<number | null>(null)
  const [chip, setChip] = useState<OrderChip>('all')
  const [problems, setProblems] = useState<number | null>(null)
  const [packCount, setPackCount] = useState<number | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  // After « Confirmer »: the parcel and its tracking link before the next order (founder, 22 Dec 2026).
  // How the open order came in: slides from below (next) or above (previous); none when opened from the list.
  const [enter, setEnter] = useState<'next' | 'prev' | null>(null)
  const [after, setAfter] = useState<{ orderId: string; name: string; phase: AfterPhase; next: string | null } | null>(null)
  const afterRef = useRef(after)
  afterRef.current = after
  const [pending, setPending] = useState<Pending | null>(null)
  // Cards decided on this phone and not sent yet stay out of the lists (also after a restart, from the outbox).
  const [hidden, setHidden] = useState<Set<string>>(() => new Set(typeof window === 'undefined' ? [] : offlineStore.outbox().map((i) => i.orderId)))
  // Offline: since when the list on screen is the phone's copy (null = fresh from the server), and decisions waiting.
  const [offlineSince, setOfflineSince] = useState<number | null>(null)
  const [outbox, setOutbox] = useState<OutboxItem[]>([])
  const flushing = useRef(false)
  const prefetched = useRef(new Set<string>())
  const [push, setPush] = useState<PushState | null>(null)
  const [install, setInstall] = useState<InstallPrompt | null>(null)
  const [shipping, setShipping] = useState<string | null>(null)
  const [, setTick] = useState(0)
  const pendingRef = useRef<Pending | null>(null)
  pendingRef.current = pending

  const load = useCallback(async (quiet = true) => {
    try {
      const d = await confirmApi.queue()
      setData(d); setLoadError(null); setOfflineSince(null)
      offlineStore.saveQueue(d)
      prefetchSheets(d)
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) { window.location.replace('/confirm/login'); return }
      // No network: the last list kept on this phone, with the time it was read.
      if (isOffline(e)) {
        const snap = offlineStore.queue()
        if (snap) { setData((cur) => cur ?? snap.d); setOfflineSince((t) => t ?? snap.at); setLoadError(null); return }
      }
      if (!quiet) setLoadError(e instanceof ApiError ? tx(e.message) : tx('Pas de connexion. Réessayez.'))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /**
   * The sheets of the next orders to call, read ahead while the network is there (10 at most, once per session each),
   * so the call screen opens without network too.
   */
  function prefetchSheets(d: QueueData) {
    const ids = [...d.todo, ...d.recall].map((c) => c.id).filter((id) => !prefetched.current.has(id)).slice(0, 10)
    ids.forEach((id) => prefetched.current.add(id))
    void (async () => {
      for (const id of ids) {
        if (document.visibilityState !== 'visible' || !navigator.onLine) return
        try { offlineStore.saveSheet(await confirmApi.order(id)) } catch { /* next time */ }
      }
    })()
  }

  /** Sends the decisions taken offline, oldest first. Stops at the first network failure (the rest waits). */
  const flushOutbox = useCallback(async () => {
    if (flushing.current) return
    const list = offlineStore.outbox()
    if (!list.length) { setOutbox([]); return }
    flushing.current = true
    let left = [...list]
    let sent = 0
    try {
      for (const item of list) {
        try {
          await confirmApi.decide(item.orderId, item.body)
          left = left.filter((i) => i.key !== item.key); sent++
        } catch (e) {
          if (isOffline(e)) {
            left = left.map((i) => i.key === item.key ? { ...i, tries: i.tries + 1 } : i)
            break
          }
          // The API said no (another person decided it, order changed…): the card comes back with the reason.
          left = left.filter((i) => i.key !== item.key)
          setHidden((h) => { const n = new Set(h); n.delete(item.orderId); return n })
          toast.error(tx('Décision non envoyée pour {0} : {1}', [item.name || tx('Client sans nom'), e instanceof ApiError ? tx(e.message) : tx('Erreur, réessayez.')]))
        }
      }
    } finally {
      offlineStore.setOutbox(left); setOutbox(left); flushing.current = false
    }
    if (sent) { toast.success(tx('{0} décision(s) envoyée(s) au retour du réseau', [sent])); void load() }
  }, [load])

  // First load, the app's own worker, and a refresh every 20 s and whenever the app comes back to the front.
  useEffect(() => {
    load(false)
    setOutbox(offlineStore.outbox())
    void flushOutbox()
    const onOnline = () => { void flushOutbox().then(() => load()) }
    const onOffline = () => setOfflineSince((t) => t ?? Date.now())
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    let stopWorker: (() => void) | null = null
    let gone = false
    registerConfirmWorker().then((reg) => { if (reg && !gone) stopWorker = keepWorkerFresh(reg) })
    confirmPushState().then(setPush)
    const id = setInterval(() => { if (document.visibilityState === 'visible') load() }, REFRESH_MS)
    const onVis = () => { if (document.visibilityState === 'visible') { void flushOutbox(); load() } else flush(true) }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('pagehide', () => flush(true))
    const onPrompt = (e: Event) => { e.preventDefault(); setInstall(e as InstallPrompt) }
    window.addEventListener('beforeinstallprompt', onPrompt)
    // A notification opens /confirm?o=<order> (straight to that order) or /confirm?tab=pack|delivery|returns.
    const link = deepLinkOf(window.location.search)
    if (link.nav) { setNav(link.nav); if (link.nav === 'delivery') setFocusId(link.orderId) }
    else if (link.orderId) setOpenId(link.orderId)
    if (link.nav || link.orderId) history.replaceState(null, '', '/confirm')
    const clock = setInterval(() => setTick((n) => n + 1), 30_000)
    // Time in the app: one heartbeat a minute while the app is on screen (none in the background).
    const beat = () => { if (document.visibilityState === 'visible') confirmApi.heartbeat().catch(() => {}) }
    beat()
    const hb = setInterval(beat, HEARTBEAT_MS)
    return () => { gone = true; stopWorker?.(); clearInterval(id); clearInterval(clock); clearInterval(hb); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load])

  /** Sends the decision waiting in the undo bar now (another decision, app hidden, or the 5 s are over). */
  function flush(keepalive = false) {
    const p = pendingRef.current
    if (!p) return
    clearTimeout(p.timer)
    pendingRef.current = null
    setPending(null)
    send(p, keepalive)
  }

  async function send(p: Pending, keepalive: boolean) {
    try {
      await confirmApi.decide(p.orderId, p.decision.body, keepalive)
      // Confirmed in the background: no message when she has already moved on (founder: « confirmé safi, dooz »).
      if (afterRef.current?.orderId === p.orderId) setAfter((a) => a && a.orderId === p.orderId ? { ...a, phase: 'sent' } : a)
    } catch (e) {
      if (isOffline(e)) {
        if (afterRef.current?.orderId === p.orderId) setAfter((a) => a && a.orderId === p.orderId ? { ...a, phase: 'offline' } : a)
        // No network: the decision waits on the phone and goes out by itself when the network is back.
        const list = addToOutbox(offlineStore.outbox(), { key: `${p.orderId}-${Date.now()}`, orderId: p.orderId, name: p.decision.name,
          body: p.decision.body as Record<string, unknown>, at: Date.now(), tries: 0 })
        offlineStore.setOutbox(list); setOutbox(list)
        toast.message(tx('Hors ligne : la décision est gardée et partira dès le retour du réseau.'))
        return
      }
      // Refused: the order comes back in the list, and she is told which one.
      setHidden((h) => { const n = new Set(h); n.delete(p.orderId); return n })
      if (afterRef.current?.orderId === p.orderId) setAfter(null)
      const why = e instanceof ApiError ? tx(e.message) : tx('Pas de connexion : la décision n’est pas partie. Réessayez.')
      toast.error(p.decision.name ? `${p.decision.name} · ${why}` : why, { duration: 8000 })
    } finally { load() }
  }

  /** A decision from the call screen: the card leaves the list, the next one opens, the call goes out in 5 s. */
  function onDecide(orderId: string, decision: Decision) {
    flush()
    const list = groupSiblings(data?.todo.filter((c) => !hidden.has(c.id)) ?? [])
    const next = (nav ?? 'confirm') === 'confirm' && seg === 'todo' ? nextAfterWithSiblings(list, orderId) : null
    setHidden((h) => new Set(h).add(orderId))
    if (decision.body.action === 'confirm') {
      // A confirmed order (founder, 30 Dec 2026): sent at once, nothing to wait for. The parcel and tracking link
      // screen shows right away with « Commande suivante »; an error, if any, comes back as a message.
      setAfter({ orderId, name: decision.name, phase: 'pending', next: next && next !== orderId ? next : null })
      setOpenId(null)
      void send({ orderId, decision, until: 0, timer: setTimeout(() => {}, 0) }, false)
      return
    }
    const p: Pending = { orderId, decision, until: Date.now() + UNDO_MS, timer: setTimeout(() => flush(), UNDO_MS) }
    pendingRef.current = p
    setPending(p)
    setEnter('next')
    setOpenId(next && next !== orderId ? next : null)
  }

  /** « Commande suivante » after a confirmed order: the next one still waiting (or back to the list). */
  function afterNext() {
    const a = afterRef.current
    setAfter(null)
    const still = a?.next && !hidden.has(a.next) && data?.todo.some((c) => c.id === a.next) ? a.next : null
    setEnter('next')
    setOpenId(still)
    if (!still) load()
  }

  function undo() {
    const p = pendingRef.current
    if (!p) return
    clearTimeout(p.timer)
    pendingRef.current = null
    setPending(null)
    setHidden((h) => { const n = new Set(h); n.delete(p.orderId); return n })
    if (afterRef.current?.orderId === p.orderId) setAfter(null)
    setOpenId(p.orderId)
    confirmApi.release(p.orderId).catch(() => {})
  }

  const visible = useCallback(<T extends QueueCard>(l: T[] | undefined): T[] => (l ?? []).filter((c) => !hidden.has(c.id)), [hidden])
  // A customer's other open orders come right after the first one (one call covers them, each stays its own order).
  const todo = useMemo(() => groupSiblings(visible(data?.todo)), [data, visible])
  const withAi = useMemo(() => visible(data?.ai), [data, visible])
  const recall = useMemo(() => visible(data?.recall), [data, visible])

  async function logout() {
    flush(true)
    await flushOutbox()
    const waiting = offlineStore.outbox().length
    if (waiting && !window.confirm(tx('{0} décision(s) prise(s) hors ligne ne sont pas encore envoyées. Se déconnecter quand même ? Elles seront perdues.', [waiting]))) return
    offlineStore.clear()
    await removeConfirmPush()
    await createClient().auth.signOut({ scope: 'local' })   // this phone only
    window.location.replace(data?.me.isOwner ? '/login' : '/confirm/login')
  }

  async function turnOnPush() {
    try {
      const s = await enableConfirmPush(locale)
      setPush(s)
      if (s === 'on') toast.success(tx('Notifications activées'))
      else if (s === 'denied') toast.error(tx('Notifications bloquées : autorisez-les dans les réglages du téléphone.'))
    } catch { toast.error(tx('Activation impossible, réessayez.')) }
  }

  async function ship(d: DoneCard) {
    if (shipping) return
    setShipping(d.id)
    try {
      const r = await confirmApi.ship(d.id)
      toast.success(r.trackingCode ? tx('Envoyée au livreur : {0}', [r.trackingCode]) : tx('Envoyée au livreur'))
      load()
    } catch (e) { toast.error(e instanceof ApiError ? tx(e.message) : tx('Envoi impossible, réessayez.')) }
    finally { setShipping(null) }
  }

  if (after && !openId) {
    return (
      <AfterConfirm key={after.orderId} orderId={after.orderId} name={after.name} phase={after.phase} hasNext={!!after.next} onNext={afterNext} />
    )
  }

  if (openId) {
    // The list the order was opened from: swipe sideways (or the arrows) to the previous / next order in it.
    const from = [todo, recall, withAi].find((l) => l.some((c) => c.id === openId))
    const around = from ? neighbours(from, openId) : null
    return (
      <>
        <CallScreen key={openId} orderId={openId} shop={data?.me.shop ?? ''} canShip={!!data?.me.canShip}
          canEdit={!data?.me.perms || data.me.perms.includes('edit_order')}
          nav={around ? { ...around, go: (id, dir) => { setEnter(dir); setOpenId(id) } } : undefined} enter={enter}
          siblings={(from?.find((c) => c.id === openId)?.siblings ?? []).filter((s) => from?.some((c) => c.id === s))}
          onClose={() => { setOpenId(null); setEnter(null); load() }} onDecide={onDecide} />
        {pending && <UndoBar pending={pending} onUndo={undo} />}
      </>
    )
  }

  const me = data?.me
  // The bottom bar: the merchant's five tabs, or a team user's tabs from her permissions (then Plus).
  const items = navFor(me ? { isOwner: me.isOwner, perms: me.perms ?? (me.tabs ? permsFromTabs(me.tabs) : undefined) } : null)
  const current: NavKey = nav && (items.includes(nav) || (me?.isOwner && (nav === 'pack' || nav === 'returns'))) ? nav : items[0]!
  const counts: Partial<Record<NavKey, number>> = { confirm: todo.length, delivery: problems ?? data?.problems ?? 0, ...(packCount != null && { pack: packCount }) }
  const title = current === 'home' ? (me ? tx('Salam {0}', [me.name.split(' ')[0]]) : 'Confirmation') : tx(NAV_LABEL[current])
  const go = (k: NavKey, c?: OrderChip) => { setNav(k); if (c) setChip(c); window.scrollTo({ top: 0 }) }

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 88px)' }}>
      <header className="sticky top-0 z-20 border-b border-border bg-background/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xl font-bold">{title}</p>
            {current !== 'home' && me?.shop && <p className="truncate text-xs text-muted-foreground">{me.shop}</p>}
          </div>
          <ConfirmLangToggle />
        </div>
        {current === 'confirm' && (
          <div className="mt-3 flex gap-1 rounded-xl bg-muted p-1" role="tablist">
            {(['todo', 'recall', 'upsell'] as const).map((k) => (
              <button key={k} type="button" role="tab" aria-selected={seg === k} onClick={() => setSeg(k)}
                className={`flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold ${seg === k ? 'bg-card shadow-sm' : 'text-muted-foreground'}`}>
                {tx(k === 'todo' ? 'À appeler' : k === 'recall' ? 'Rappels' : 'Upsell')}
                {(k !== 'upsell' || upsellCount != null) && <span className={`min-w-6 rounded-full px-1.5 text-xs ${k === 'todo' && todo.length ? 'bg-brand text-brand-foreground' : 'bg-background'}`}>{k === 'todo' ? todo.length : k === 'recall' ? recall.length : upsellCount}</span>}
              </button>
            ))}
          </div>
        )}
      </header>

      {(offlineSince != null || outbox.length > 0) && (
        <div role="status" className="mx-4 mt-3 flex items-center gap-3 rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm">
          <WifiOff size={18} className="shrink-0 text-warning" />
          <span className="min-w-0">
            {offlineSince != null && <b className="block">{tx('Hors ligne · liste de {0}', [hhmm(offlineSince)])}</b>}
            {outbox.length > 0
              ? <span className="block text-muted-foreground">{tx('{0} décision(s) en attente d’envoi', [outbox.length])}</span>
              : <span className="block text-muted-foreground">{tx('Vous pouvez continuer : les décisions partiront au retour du réseau.')}</span>}
          </span>
          {offlineSince == null && outbox.length > 0 && (
            <button type="button" onClick={() => void flushOutbox()} className="ms-auto flex h-9 shrink-0 items-center gap-1 rounded-lg border border-border bg-card px-3 font-semibold"><RefreshCw size={14} />{tx('Envoyer')}</button>
          )}
        </div>
      )}

      {push === 'off' && current !== 'more' && (
        <button type="button" onClick={turnOnPush} className="mx-4 mt-3 flex items-center gap-3 rounded-xl border border-brand/30 bg-brand/5 p-3 text-start">
          <Bell size={20} className="shrink-0 text-brand" />
          <span className="text-sm"><b>{tx('Activer les notifications')}</b><br /><span className="text-muted-foreground">{tx('Nouvelles commandes, rappels, colis à emballer et problèmes de livraison.')}</span></span>
        </button>
      )}

      <section className="flex-1 px-4 pt-3">
        {!data && !loadError && <div className="flex justify-center py-16"><Loader2 className="animate-spin text-muted-foreground" /></div>}
        {loadError && (
          <div className="py-16 text-center">
            <p className="text-muted-foreground">{loadError}</p>
            <button type="button" onClick={() => load(false)} className="mt-4 inline-flex h-12 items-center gap-2 rounded-xl bg-brand px-5 font-semibold text-brand-foreground"><RefreshCw size={18} />{tx('Réessayer')}</button>
          </div>
        )}
        {data && current === 'home' && (
          <>
            {me?.isOwner && <div className="mb-4"><LiveBoard onOpen={setOpenId} /></div>}
            <HomeTab shop={me?.shop ?? ''} onGo={go} problems={problems ?? data.problems} />
            <div className="mt-4"><InstallCard install={install} onInstalled={() => setInstall(null)} /></div>
          </>
        )}
        {data && current === 'orders' && <OrdersTab chip={chip} onChip={setChip} onOpen={setOpenId} />}
        {data && current === 'confirm' && seg === 'todo' && (todo.length
          ? <>
              <button type="button" onClick={() => setOpenId(todo.find((c) => !c.busyBy)?.id ?? todo[0]!.id)}
                className="mb-3 flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-brand text-lg font-semibold text-brand-foreground">
                {tx('Commencer les appels')} ({todo.length})
              </button>
              <CardList list={todo} onOpen={setOpenId} />
              {withAi.length > 0 && <AiList list={withAi} onOpen={setOpenId} />}
            </>
          : withAi.length
            ? <AiList list={withAi} onOpen={setOpenId} alone />
            : <Empty title={tx('Rien à appeler')} hint={tx('Les nouvelles commandes à confirmer arrivent ici.')} />)}
        {data && current === 'confirm' && seg === 'upsell' && <UpsellTab shop={me?.shop ?? ''} onCount={setUpsellCount} onOpenOrder={setOpenId} />}
        {data && current === 'confirm' && seg === 'recall' && (recall.length ? <CardList list={recall} onOpen={setOpenId} recall />
          : <Empty title={tx('Aucun rappel prévu')} hint={tx('Les clients à rappeler plus tard s’affichent ici.')} />)}
        {data && current === 'delivery' && <DeliveryTab shop={me?.shop ?? ''} onCount={setProblems} focusId={focusId} onFocused={() => setFocusId(null)} />}
        {data && current === 'pack' && <PackTab onCount={setPackCount} />}
        {data && current === 'returns' && <ReturnsTab />}
        {data && current === 'more' && (
          <div className="space-y-4">
            {(me?.perms ?? ['confirm']).includes('confirm') && <Today data={data} canShip={!!me?.canShip} shipping={shipping} onShip={ship} />}
            {me?.isOwner && (
              <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
                <MoreRow icon={<Package size={18} />} label={tx('Emballer')} onClick={() => go('pack')} />
                <MoreRow icon={<PackageCheck size={18} />} label={tx('Retours')} onClick={() => go('returns')} />
                <MoreRow icon={<Users size={18} />} label={tx('Équipe')} href="/equipe" />
                <MoreRow icon={<LayoutDashboard size={18} />} label={tx('Tableau de bord complet')} href="/dashboard" />
              </ul>
            )}
            <InstallCard install={install} onInstalled={() => setInstall(null)} />
            {push === 'off' && (
              <button type="button" onClick={turnOnPush} className="flex w-full items-center gap-3 rounded-2xl border border-brand/30 bg-brand/5 p-3 text-start">
                <Bell size={20} className="shrink-0 text-brand" /><span className="text-sm font-semibold">{tx('Activer les notifications')}</span>
              </button>
            )}
            {push === 'on' && <NotifySettings />}
            <button type="button" onClick={logout} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-border bg-card text-sm font-semibold text-destructive"><LogOut size={18} />{tx('Se déconnecter')}</button>
          </div>
        )}
      </section>

      {pending && <UndoBar pending={pending} onUndo={undo} aboveNav />}
      {data && <BottomNav items={items} current={items.includes(current) ? current : 'more'} counts={counts} onPick={(k) => go(k)} />}
    </main>
  )
}

function MoreRow({ icon, label, href, onClick }: { icon: React.ReactNode; label: string; href?: string; onClick?: () => void }) {
  const cls = 'flex h-14 w-full items-center gap-3 px-4 text-start font-medium'
  const inner = <>{icon}<span className="flex-1">{label}</span><ChevronRight size={16} className="text-muted-foreground rtl:rotate-180" /></>
  return <li>{href ? <Link href={href} className={cls}>{inner}</Link> : <button type="button" onClick={onClick} className={cls}>{inner}</button>}</li>
}

/** Older APIs send the tabs, not the permissions: the permissions behind them. */
function permsFromTabs(tabs: AppTab[]): PermissionKey[] {
  const p: PermissionKey[] = []
  if (tabs.includes('todo')) p.push('confirm')
  if (tabs.includes('pack')) p.push('pack')
  if (tabs.includes('follow')) p.push('follow')
  if (tabs.includes('returns')) p.push('returns')
  return p
}

function Empty({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="py-16 text-center">
      <Inbox size={40} className="mx-auto text-muted-foreground" />
      <p className="mt-3 text-lg font-semibold">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{hint}</p>
    </div>
  )
}

/**
 * The orders the AI agent is confirming on WhatsApp right now: they come to « À appeler » after an hour without an
 * answer, and anyone may call one first (the AI fee then comes back to the merchant).
 */
function AiList({ list, onOpen, alone }: { list: (QueueCard & { teamAt: string })[]; onOpen: (id: string) => void; alone?: boolean }) {
  return (
    <section className={alone ? 'pt-2' : 'mt-6'}>
      <div className="mb-2 flex items-start gap-3 rounded-2xl border border-brand/20 bg-brand/5 p-3">
        <Bot size={20} className="mt-0.5 shrink-0 text-brand" />
        <div className="text-sm">
          <p className="font-semibold">{tx('Chez l’agent IA : {0}', [list.length])}</p>
          <p className="text-muted-foreground">{tx('L’agent IA confirme ces commandes sur WhatsApp. Sans réponse du client en 1 heure, elles arrivent dans « À appeler ». Vous pouvez aussi appeler avant.')}</p>
        </div>
      </div>
      <ul className="space-y-2">
        {list.map((c) => (
          <li key={c.id}>
            <button type="button" onClick={() => onOpen(c.id)} className="w-full rounded-2xl border border-dashed border-border bg-card/60 p-3 text-start transition active:scale-[0.99]">
              <div className="flex items-start justify-between gap-3">
                <ProductThumb src={c.image} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{c.name || tx('Client sans nom')}</p>
                  <p className="mt-0.5 flex items-center gap-1 truncate text-sm text-muted-foreground"><MapPin size={13} className="shrink-0" />{c.city || '—'}</p>
                </div>
                <p className="shrink-0 font-bold" dir="ltr">{money(c.total, c.currency)}</p>
              </div>
              <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">{c.products}</p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                <Badge tone="brand"><Bot size={12} />{tx('WhatsApp envoyé il y a {0}', [since(c.createdAt)])}</Badge>
                <Badge tone="muted"><Clock size={12} />{tx('À appeler dans {0} min', [minutesUntil(c.teamAt)])}</Badge>
                {c.busyBy && <Badge tone="warning">{tx('{0} appelle', [c.busyBy])}</Badge>}
              </div>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function CardList({ list, onOpen, recall }: { list: QueueCard[]; onOpen: (id: string) => void; recall?: boolean }) {
  return (
    <ul className="space-y-2">
      {list.map((c) => (
        <li key={c.id}>
          <button type="button" onClick={() => onOpen(c.id)} className={`w-full rounded-2xl border bg-card p-4 text-start transition active:scale-[0.99] ${c.busyBy ? 'border-border opacity-60' : 'border-border'}`}>
            <div className="flex items-start justify-between gap-3">
              <ProductThumb src={c.image} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-semibold">{c.name || tx('Client sans nom')}</p>
                <p className="mt-0.5 flex items-center gap-1 truncate text-sm text-muted-foreground"><MapPin size={13} className="shrink-0" />{c.city || '—'}</p>
              </div>
              <p className="shrink-0 text-lg font-bold" dir="ltr">{money(c.total, c.currency)}</p>
            </div>
            <p className="mt-2 line-clamp-2 text-sm">{c.products}</p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
              {recall && c.recallAt
                ? <Badge tone="brand"><Clock size={12} />{tx('Rappel {0}', [new Date(c.recallAt).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' })])}</Badge>
                : <Badge tone="muted"><Clock size={12} />{tx('il y a {0}', [since(c.recallAt ?? c.createdAt)])}</Badge>}
              {unreachableLabel(c.attempts) && <Badge tone="warning">{tx('Injoignable {0} fois', [c.attempts])}</Badge>}
              {(c.siblings?.length ?? 0) > 0 && <Badge tone="brand">{tx('+{0} commande(s) du même client', [c.siblings!.length])}</Badge>}
              {c.risky && <Badge tone="danger">{tx('Beaucoup de retours')}</Badge>}
              {c.status === 'postponed' && !recall && <Badge tone="brand">{tx('Rappel prévu')}</Badge>}
              {(c.status === 'pending' || c.status === 'sent') && <Badge tone="muted">{tx('Pas de réponse WhatsApp')}</Badge>}
              {c.busyBy && <Badge tone="warning">{tx('{0} appelle', [c.busyBy])}</Badge>}
            </div>
          </button>
        </li>
      ))}
    </ul>
  )
}

function Today({ data, canShip, shipping, onShip }: { data: QueueData; canShip: boolean; shipping: string | null; onShip: (d: DoneCard) => void }) {
  const s = data.today
  return (
    <div>
      <div className="grid grid-cols-3 gap-2">
        <Stat label={tx('Appels')} value={s.calls} />
        <Stat label={tx('Confirmées')} value={s.confirmed} tone="text-success" />
        <Stat label={tx('Taux')} value={s.confirmRate == null ? '—' : `${s.confirmRate} %`} />
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs text-muted-foreground">
        <span>{tx('Annulées')} : {s.canceled}</span><span>{tx('Injoignables')} : {s.unreachable}</span><span>{tx('Reportées')} : {s.postponed}</span>
      </div>
      {data.done.length === 0
        ? <Empty title={tx('Aucun appel aujourd’hui')} hint={tx('Vos commandes traitées aujourd’hui s’affichent ici.')} />
        : <ul className="mt-4 space-y-2">
            {data.done.map((d) => (
              <li key={d.id} className="rounded-2xl border border-border bg-card p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{d.name || tx('Client sans nom')}</p>
                    <p className="truncate text-xs text-muted-foreground">{d.city || '—'} · {new Date(d.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</p>
                  </div>
                  <div className="shrink-0 text-end">
                    <p className="font-bold" dir="ltr">{money(d.total)}</p>
                    <Badge tone={d.outcome === 'confirmed' ? 'success' : d.outcome === 'canceled' ? 'danger' : 'muted'}>{tx(OUTCOME_LABEL[d.outcome] ?? d.outcome)}</Badge>
                  </div>
                </div>
                {d.outcome === 'confirmed' && d.status === 'confirmed' && (d.shipped
                  ? <p className="mt-2 flex items-center gap-1 text-xs text-success"><CircleCheck size={14} />{tx('Chez le livreur')}</p>
                  : canShip && <button type="button" disabled={shipping === d.id} onClick={() => onShip(d)}
                      className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-brand text-sm font-semibold text-brand disabled:opacity-60">
                      {shipping === d.id ? <Loader2 size={16} className="animate-spin" /> : <Truck size={16} />}{tx('Envoyer au livreur (1 action)')}
                    </button>)}
              </li>
            ))}
          </ul>}
    </div>
  )
}

function Stat({ label, value, tone }: { label: string; value: number | string; tone?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-3 text-center">
      <p className={`text-2xl font-bold ${tone ?? ''}`}>{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  )
}

function UndoBar({ pending, onUndo, aboveNav }: { pending: Pending; onUndo: () => void; aboveNav?: boolean }) {
  const [left, setLeft] = useState(() => Math.ceil((pending.until - Date.now()) / 1000))
  useEffect(() => {
    const id = setInterval(() => setLeft(Math.max(0, Math.ceil((pending.until - Date.now()) / 1000))), 250)
    return () => clearInterval(id)
  }, [pending])
  const tone = pending.decision.body.action === 'confirm' ? 'bg-success' : pending.decision.body.action === 'cancel' ? 'bg-destructive' : 'bg-foreground'
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 px-4" style={{ paddingBottom: `calc(env(safe-area-inset-bottom) + ${aboveNav ? 76 : 12}px)` }}>
      <div className={`mx-auto flex max-w-lg items-center justify-between gap-3 rounded-2xl ${tone} px-4 py-3 text-white shadow-lg`}>
        <span className="text-sm font-semibold">{tx(DECISION_LABEL[pending.decision.body.action])} · {pending.decision.name || tx('Client sans nom')}</span>
        <button type="button" onClick={onUndo} className="flex h-10 items-center gap-1.5 rounded-xl bg-white/20 px-3 text-sm font-bold">
          <Undo2 size={16} />{tx('Défaire')} ({left})
        </button>
      </div>
    </div>
  )
}

