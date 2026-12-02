'use client'
// Chat with Adam: thread list (sidebar on desktop, drawer on phone), streamed answers, tool activity,
// proposal cards inline and in a "Propositions en attente" panel. If the stream breaks, the thread is
// reloaded; while the server still runs the turn ("running"), the thread is polled every 3 s.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Plus, MessagesSquare, Send, X, ChevronDown, ChevronUp, AlertTriangle } from 'lucide-react'
import {
  adamApi, streamTurn, AdamError, type AdamMessage, type AdamProposal, type AdamThread, type TurnEvent,
} from '@/lib/adam-api'
import { useIsMobile } from '@/hooks/useIsMobile'
import { Badge, ago, btn, inputStyle } from '@/components/admin/ui'
import Markdown from './Markdown'
import ProposalCard from './ProposalCard'

const TOOL_LABEL: Record<string, string> = {
  get_kpis: 'Adam consulte les KPI',
  get_brief: 'Adam relit le brief',
  propose_brief_update: 'Adam prépare une mise à jour du brief',
  create_goal: 'Adam prépare un objectif',
  create_key_results: 'Adam ajoute des résultats clés',
  create_tasks: 'Adam ajoute des tâches',
  update_task: 'Adam met à jour une tâche',
  record_commitment: 'Adam enregistre un engagement',
  check_commitments: 'Adam vérifie les engagements',
}

interface Live { text: string; activity: string | null; error: string | null; userText: string }

function upsert(list: AdamProposal[], p: AdamProposal): AdamProposal[] {
  const i = list.findIndex((x) => x.id === p.id)
  if (i < 0) return [...list, p]
  const next = [...list]; next[i] = p; return next
}

export default function AdamChat({ height }: { height: string }) {
  const isMobile = useIsMobile()
  const [threads, setThreads] = useState<AdamThread[] | null>(null)
  const [activeId, setActiveId] = useState<number | null>(null)
  const [messages, setMessages] = useState<AdamMessage[]>([])
  const [threadProposals, setThreadProposals] = useState<AdamProposal[]>([])
  const [pending, setPending] = useState<AdamProposal[]>([])
  const [showPending, setShowPending] = useState(false)
  const [live, setLive] = useState<Live | null>(null)
  const [running, setRunning] = useState(false)
  const [banner, setBanner] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [drawer, setDrawer] = useState(false)
  const [loadingThread, setLoadingThread] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const stick = useRef(true)

  const loadThreads = useCallback(() => adamApi.threads().then((r) => setThreads(r.threads)).catch((e) => setBanner(e.message)), [])
  const loadPending = useCallback(() => adamApi.proposals({ status: 'pending' }).then((r) => setPending(r.proposals)).catch(() => {}), [])

  /** Reload one thread from the server (messages, its proposals, running flag). */
  const loadThread = useCallback(async (id: number) => {
    const [m, p, t] = await Promise.all([adamApi.messages(id), adamApi.proposals({ status: 'all', threadId: id }), adamApi.thread(id)])
    setMessages(m.messages)
    setThreadProposals(p.proposals)
    setRunning(t.running)
    return t.running
  }, [])

  useEffect(() => { loadThreads(); loadPending() }, [loadThreads, loadPending])

  /** Open a thread (or the empty "new thread" view): reset, then load it from the server. */
  function openThread(id: number | null) {
    setActiveId(id)
    setMessages([]); setThreadProposals([]); setLive(null); setRunning(false); setBanner(null)
    if (id === null) return
    setLoadingThread(true)
    loadThread(id).catch((e) => setBanner(e.message)).finally(() => setLoadingThread(false))
  }

  // A turn still runs on the server (stream lost, or another tab): poll until it ends.
  useEffect(() => {
    if (!running || activeId === null || live) return
    const id = activeId
    const timer = setInterval(() => {
      adamApi.thread(id).then(async (t) => {
        if (!t.running) { await loadThread(id); loadThreads(); loadPending() }
      }).catch(() => {})
    }, 3000)
    return () => clearInterval(timer)
  }, [running, activeId, live, loadThread, loadThreads, loadPending])

  // Keep the view at the bottom while new text arrives (unless the founder scrolled up).
  useEffect(() => {
    const el = scroller.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [messages, live, threadProposals])

  const onEvent = useCallback((e: TurnEvent) => {
    if (e.event === 'text') setLive((l) => l && { ...l, text: l.text + e.data.delta, activity: null })
    else if (e.event === 'tool_start') setLive((l) => l && { ...l, activity: TOOL_LABEL[e.data.name] ?? 'Adam utilise un outil' })
    else if (e.event === 'tool_end') setLive((l) => l && { ...l, activity: e.data.ok ? l.activity : `${TOOL_LABEL[e.data.name] ?? 'Outil'} : échec, Adam ajuste` })
    else if (e.event === 'proposal') {
      const p = e.data.proposal
      setThreadProposals((list) => upsert(list, p))
      setPending((list) => (p.status === 'pending' ? upsert(list, p) : list.filter((x) => x.id !== p.id)))
    } else if (e.event === 'error') setLive((l) => l && { ...l, error: e.data.message, activity: null })
  }, [])

  async function send() {
    const text = draft.trim()
    if (!text || live || running) return
    setBanner(null)
    let threadId: number
    try {
      threadId = activeId ?? await createThread(text)
    } catch (e) { setBanner((e as Error).message); return }
    setDraft('')
    stick.current = true
    setLive({ text: '', activity: 'Adam réfléchit', error: null, userText: text })
    const outcome = await runStream(threadId, text)
    try { await loadThread(threadId) } catch { /* the banner below explains */ }
    setLive(null)
    if (outcome) setBanner(outcome)
    loadThreads(); loadPending()
  }

  /** New thread titled by its first message; shown at once (no reset: the turn starts right after). */
  async function createThread(text: string): Promise<number> {
    const r = await adamApi.createThread(text)
    setThreads((t) => [r.thread, ...(t ?? [])])
    setActiveId(r.thread.id)
    return r.thread.id
  }

  /** Streams one turn; returns the error to show, or null. */
  async function runStream(threadId: number, text: string): Promise<string | null> {
    const seen: { error: string | null } = { error: null }
    try {
      await streamTurn(threadId, text, (ev) => {
        if (ev.event === 'error') seen.error = ev.data.message
        onEvent(ev)
      })
      return seen.error
    } catch (e) {
      if (e instanceof AdamError && e.status === 409) return 'Adam répond déjà dans ce fil. La réponse s’affichera dès qu’elle sera prête.'
      if (e instanceof AdamError) return e.message
      return 'Connexion interrompue. Adam termine sa réponse côté serveur ; elle s’affichera automatiquement.'
    }
  }

  function onDecided(p: AdamProposal) {
    setThreadProposals((list) => upsert(list, p))
    loadPending()
    if (activeId !== null) adamApi.proposals({ status: 'all', threadId: activeId }).then((r) => setThreadProposals(r.proposals)).catch(() => {})
  }

  // Messages and this thread's proposals in time order (replaced plans are hidden).
  const timeline = useMemo(() => {
    const items: Array<{ at: string; key: string; msg?: AdamMessage; proposal?: AdamProposal }> = [
      ...messages.map((m) => ({ at: m.created_at, key: `m${m.id}`, msg: m })),
      ...threadProposals.filter((p) => p.status !== 'superseded').map((p) => ({ at: p.created_at, key: `p${p.id}`, proposal: p })),
    ]
    return items.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
  }, [messages, threadProposals])

  const activeTitle = threads?.find((t) => t.id === activeId)?.title ?? (activeId ? `Fil #${activeId}` : 'Nouveau fil')
  const busy = !!live || running

  const threadList = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0, flex: 1 }}>
      <button onClick={() => { openThread(null); setDrawer(false) }} style={{ ...btn('primary'), justifyContent: 'center' }}><Plus size={15} /> Nouveau fil</button>
      <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2, minHeight: 0, flex: 1 }}>
        {threads === null && <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: 8 }}>Chargement…</div>}
        {threads?.length === 0 && <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: 8 }}>Aucun fil pour le moment.</div>}
        {threads?.map((t) => {
          const on = t.id === activeId
          return (
            <button key={t.id} onClick={() => { openThread(t.id); setDrawer(false) }} className={on ? undefined : 'admin-nav-item'} style={{
              textAlign: 'left', border: 'none', cursor: 'pointer', padding: '9px 10px', borderRadius: 9,
              background: on ? 'color-mix(in srgb, var(--brand) 12%, transparent)' : 'transparent', minWidth: 0,
            }}>
              <div style={{ fontSize: 13, fontWeight: on ? 650 : 500, color: on ? 'var(--brand)' : 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title || `Fil #${t.id}`}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{ago(t.updated_at)}</div>
            </button>
          )
        })}
      </div>
    </div>
  )

  return (
    <div style={{ display: 'flex', gap: 14, height, minHeight: 0 }}>
      {!isMobile && (
        <aside style={{ width: 250, flexShrink: 0, display: 'flex', flexDirection: 'column', background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 14, padding: 10, minHeight: 0 }}>
          {threadList}
        </aside>
      )}
      {isMobile && drawer && (
        <>
          <div onClick={() => setDrawer(false)} style={{ position: 'fixed', inset: 0, zIndex: 120, background: 'rgba(0,0,0,.45)' }} />
          <aside style={{ position: 'fixed', top: 0, left: 0, bottom: 0, width: 'min(86vw, 320px)', zIndex: 121, background: 'var(--sidebar)', borderRight: '1px solid var(--border)', padding: '14px 12px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>Fils avec Adam</span>
              <button aria-label="Fermer" onClick={() => setDrawer(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'grid' }}><X size={18} /></button>
            </div>
            {threadList}
          </aside>
        </>
      )}

      <section style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 14, minHeight: 0, overflow: 'hidden' }}>
        <header style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', borderBottom: '1px solid var(--border)' }}>
          {isMobile && (
            <button aria-label="Fils" onClick={() => setDrawer(true)} style={{ ...btn('ghost'), padding: '6px 9px' }}><MessagesSquare size={15} /></button>
          )}
          <div style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 650, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{activeTitle}</div>
          {busy && <Badge tone="brand">En cours</Badge>}
          {isMobile && activeId !== null && (
            <button aria-label="Nouveau fil" onClick={() => openThread(null)} style={{ ...btn('ghost'), padding: '6px 9px' }}><Plus size={15} /></button>
          )}
        </header>

        {pending.length > 0 && (
          <div style={{ borderBottom: '1px solid var(--border)', background: 'color-mix(in srgb, var(--warning) 6%, var(--card))' }}>
            <button onClick={() => setShowPending(!showPending)} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '10px 14px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text)', fontSize: 13, fontWeight: 600 }}>
              <span>Propositions en attente ({pending.length})</span>
              {showPending ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>
            {showPending && (
              <div style={{ padding: '0 14px 14px', display: 'flex', flexDirection: 'column', gap: 10, maxHeight: '45vh', overflowY: 'auto' }}>
                {pending.map((p) => <ProposalCard key={p.id} proposal={p} onDecided={onDecided} />)}
              </div>
            )}
          </div>
        )}

        <div ref={scroller} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80 }}
          style={{ flex: 1, overflowY: 'auto', padding: isMobile ? '14px 12px' : '18px 20px', display: 'flex', flexDirection: 'column', gap: 14, minHeight: 0 }}>
          {activeId === null && !live && (
            <div style={{ margin: 'auto', maxWidth: 420, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13, lineHeight: 1.6 }}>
              <div style={{ fontSize: 15, fontWeight: 650, color: 'var(--text)', marginBottom: 6 }}>Parle avec Adam</div>
              Adam lit les KPI, le brief, les objectifs et les engagements. Il propose des plans et des mises à jour du brief : rien n’est appliqué sans ton Qbel.
            </div>
          )}
          {loadingThread && <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>Chargement du fil…</div>}

          {timeline.map((it) => it.msg
            ? <Bubble key={it.key} msg={it.msg} />
            : <div key={it.key} style={{ maxWidth: 680, width: '100%' }}><ProposalCard proposal={it.proposal!} onDecided={onDecided} /></div>)}

          {live && (
            <>
              <Bubble msg={{ id: -1, role: 'user', text: live.userText, tools: [], created_at: '' }} />
              {(live.text || live.error) && <Bubble msg={{ id: -2, role: 'assistant', text: live.text, tools: [], created_at: '' }} />}
              {live.activity && <Activity text={live.activity} />}
              {live.error && <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--destructive)' }}><AlertTriangle size={14} /> {live.error}</div>}
            </>
          )}
          {!live && running && <Activity text="Adam termine sa réponse" />}
        </div>

        {banner && (
          <div style={{ padding: '8px 14px', fontSize: 12.5, color: 'var(--destructive)', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <AlertTriangle size={14} style={{ flexShrink: 0 }} /> {banner}
          </div>
        )}

        <form onSubmit={(e) => { e.preventDefault(); send() }} style={{ display: 'flex', gap: 8, alignItems: 'flex-end', padding: 12, borderTop: '1px solid var(--border)' }}>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (!isMobile && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
            placeholder={busy ? 'Adam répond…' : 'Écris à Adam'}
            rows={2}
            maxLength={20000}
            style={{ ...inputStyle, flex: 1, resize: 'none', fontFamily: 'inherit', fontSize: isMobile ? 16 : 13.5, lineHeight: 1.45, maxHeight: 180 }}
          />
          <button type="submit" aria-label="Envoyer" disabled={busy || !draft.trim()} style={{ ...btn('primary'), padding: '10px 12px', opacity: busy || !draft.trim() ? 0.55 : 1 }}>
            <Send size={16} />
          </button>
        </form>
      </section>
    </div>
  )
}

function Activity({ text }: { text: string }) {
  return (
    <div className="adam-activity" style={{ fontSize: 12.5, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 8 }}>
      <span className="adam-dot" /> {text}…
    </div>
  )
}

function Bubble({ msg }: { msg: AdamMessage }) {
  const mine = msg.role === 'user'
  if (mine) {
    return (
      <div style={{ alignSelf: 'flex-end', maxWidth: '85%', background: 'color-mix(in srgb, var(--brand) 12%, transparent)', color: 'var(--text)', padding: '9px 13px', borderRadius: '14px 14px 4px 14px', fontSize: 13.5, lineHeight: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
        {msg.text}
      </div>
    )
  }
  return (
    <div style={{ alignSelf: 'stretch', maxWidth: 760, minWidth: 0 }}>
      <div style={{ fontSize: 11.5, fontWeight: 650, color: 'var(--brand)', marginBottom: 4, letterSpacing: '.02em' }}>Adam</div>
      {msg.text ? <Markdown text={msg.text} /> : <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>(pas de texte)</div>}
      {msg.tools.length > 0 && (
        <div style={{ marginTop: 6, fontSize: 11.5, color: 'var(--text-muted)' }}>
          Outils : {[...new Set(msg.tools)].map((t) => (TOOL_LABEL[t] ?? t).replace(/^Adam /, '')).join(', ')}
        </div>
      )}
    </div>
  )
}
