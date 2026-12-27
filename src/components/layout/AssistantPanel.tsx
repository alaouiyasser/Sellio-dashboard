'use client'

// « Aide »: the dashboard assistant, on every dashboard page (mounted by AppShell).
// - Chat: answers about Sellio's pages, the merchant's orders (« où est ma commande 1234 ? ») and billing,
//   in the merchant's language. Knows the page that is open and offers 3 questions for it.
// - « Parler à l’équipe Sellio », always visible: a request (question, réclamation, problème technique) that
//   reaches the founder with the page, the order, the conversation and the last browser errors.
// - « Mes demandes »: the merchant's requests, « Reçue » then « Traitée » with the team's answer.
// API: sellio/apps/api/src/routes/assistant.routes.ts. Pure helpers: src/lib/assistant.ts.

import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { Compass, Headset, Loader2, MessageCircleQuestion, Send, X, ChevronLeft, CheckCircle2, Inbox, RotateCcw } from 'lucide-react'
import { tx, intlLocale } from '@/lib/i18n'
import { assistantApi, AssistantApiError, type ChatMessage, type Ticket } from '@/lib/assistant-api'
import { GUIDE_EVENT } from '@/lib/guide'
import { suggestionsFor, pushError, orderRefIn, MESSAGE_MAX, TICKET_MIN, TICKET_KINDS, TICKET_STATUS, type TicketKind } from '@/lib/assistant'

const CONV_KEY = 'sellio.assistant.conversation'
const DAY_MS = 24 * 3600 * 1000
type View = 'chat' | 'team' | 'requests'

/** Minimal, safe rendering of the assistant's text: paragraphs, « - » lists and **bold** (no HTML). */
function Rich({ text }: { text: string }) {
  const bold = (line: string) => line.split(/(\*\*[^*]+\*\*)/g).map((p, i) =>
    p.startsWith('**') && p.endsWith('**') && p.length > 4 ? <strong key={i}>{p.slice(2, -2)}</strong> : <Fragment key={i}>{p}</Fragment>)
  const blocks: React.ReactNode[] = []
  let list: string[] = []
  const flush = () => { if (list.length) { blocks.push(<ul key={blocks.length} style={{ margin: '4px 0', paddingInlineStart: 18 }}>{list.map((l, i) => <li key={i}>{bold(l)}</li>)}</ul>); list = [] } }
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd()
    const item = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/)
    if (item) { list.push(item[1]); continue }
    flush()
    if (line.trim()) blocks.push(<p key={blocks.length} style={{ margin: '4px 0' }}>{bold(line.replace(/^#+\s*/, ''))}</p>)
  }
  flush()
  return <>{blocks}</>
}

export default function AssistantPanel() {
  const pathname = usePathname() ?? '/dashboard'
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<View>('chat')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<{ text: string; code: string; retry?: string } | null>(null)
  const [remaining, setRemaining] = useState<number | null>(null)
  const errors = useRef<string[]>([])
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const endRef = useRef<HTMLDivElement>(null)

  // Browser errors, sent with a request to the team (never anywhere else).
  useEffect(() => {
    const onError = (e: ErrorEvent) => { errors.current = pushError(errors.current, e.message) }
    const onRejection = (e: PromiseRejectionEvent) => { errors.current = pushError(errors.current, e.reason instanceof Error ? e.reason.message : String(e.reason ?? '')) }
    window.addEventListener('error', onError)
    window.addEventListener('unhandledrejection', onRejection)
    return () => { window.removeEventListener('error', onError); window.removeEventListener('unhandledrejection', onRejection) }
  }, [])

  // The bell's « Votre demande a été traitée » opens « Mes demandes » (?aide=demandes), once per visit of that link.
  const params = useSearchParams()
  const wantsRequests = params?.get('aide') === 'demandes'
  const [openedFor, setOpenedFor] = useState<string | null>(null)
  if (wantsRequests && openedFor !== pathname) { setOpenedFor(pathname); setOpen(true); setView('requests') }
  if (!wantsRequests && openedFor !== null) setOpenedFor(null)

  // Last conversation of the past 24 h comes back when the panel opens.
  const restored = useRef(false)
  useEffect(() => {
    if (!open || restored.current) return
    restored.current = true
    try {
      const saved = JSON.parse(localStorage.getItem(CONV_KEY) ?? 'null') as { id: string; at: number } | null
      if (!saved?.id || Date.now() - saved.at > DAY_MS) return
      assistantApi.conversation(saved.id).then((r) => {
        setConversationId(saved.id)
        setMessages(r.messages.filter((m) => m.role === 'user' || m.role === 'assistant'))
      }).catch(() => {})
    } catch { /* storage unavailable */ }
  }, [open])

  useEffect(() => { if (open && view === 'chat') setTimeout(() => inputRef.current?.focus(), 50) }, [open, view])
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }) }, [messages, sending, error])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  const ask = useCallback(async (text: string) => {
    const q = text.trim()
    if (!q || sending) return
    if (q.length > MESSAGE_MAX) { setError({ text: tx('Message trop long ({0} caractères maximum).', [MESSAGE_MAX]), code: 'too_long' }); return }
    setError(null)
    setSending(true)
    setInput('')
    setMessages((m) => [...m, { role: 'user', content: q }])
    try {
      const r = await assistantApi.chat(q, pathname, conversationId)
      setConversationId(r.conversationId)
      try { localStorage.setItem(CONV_KEY, JSON.stringify({ id: r.conversationId, at: Date.now() })) } catch { /* ignore */ }
      setMessages((m) => [...m, { role: 'assistant', content: r.reply }])
      setRemaining(r.remaining)
    } catch (e) {
      const err = e instanceof AssistantApiError ? e : new AssistantApiError(0, 'error', tx('Réessayez dans un instant.'))
      // The question stays visible; the retry sends it again.
      setError({ text: err.message, code: err.code, retry: err.code === 'daily_limit' || err.code === 'budget' ? undefined : q })
      setMessages((m) => m.slice(0, -1))
      if (err.code !== 'daily_limit' && err.code !== 'budget') setInput(q)
    } finally { setSending(false) }
  }, [sending, pathname, conversationId])

  function newConversation() {
    setMessages([]); setConversationId(null); setError(null)
    try { localStorage.removeItem(CONV_KEY) } catch { /* ignore */ }
  }

  const lastQuestion = [...messages].reverse().find((m) => m.role === 'user')?.content ?? ''
  const onStore = pathname.startsWith('/store')

  return (
    <>
      {!open && (
        <button type="button" onClick={() => { setOpen(true); setView('chat') }} aria-label={tx('Aide')} data-guide="help" className="assistant-fab"
          style={{
            position: 'fixed', insetInlineEnd: 16, bottom: `calc(${onStore ? 72 : 16}px + env(safe-area-inset-bottom))`, zIndex: 95,
            display: 'inline-flex', alignItems: 'center', gap: 8, height: 44, padding: '0 16px', borderRadius: 999, border: 'none',
            background: 'var(--brand)', color: '#fff', fontSize: 14, fontWeight: 650, cursor: 'pointer', boxShadow: '0 8px 24px rgba(0,0,0,.22)',
          }}>
          <MessageCircleQuestion size={18} strokeWidth={2} /> <span>{tx('Aide')}</span>
        </button>
      )}

      {open && (
        <section role="dialog" aria-modal="false" aria-label={tx('Assistant Sellio')} className="assistant-panel"
          style={{
            position: 'fixed', zIndex: 125, insetInlineEnd: 16, bottom: 16, width: 'min(420px, calc(100vw - 32px))', height: 'min(660px, calc(100dvh - 32px))',
            background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 16, boxShadow: '0 18px 48px rgba(0,0,0,.28)',
            display: 'flex', flexDirection: 'column', overflow: 'hidden',
          }}>
          <header style={{ padding: '12px 14px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 10 }}>
            {view !== 'chat' && (
              <button type="button" onClick={() => setView('chat')} aria-label={tx('Retour')} style={iconBtn}><ChevronLeft size={18} /></button>
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 15 }}>{view === 'team' ? tx('Parler à l’équipe Sellio') : view === 'requests' ? tx('Mes demandes') : tx('Assistant Sellio')}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {view === 'chat' ? tx('Questions sur Sellio, vos commandes et votre facturation') : view === 'team' ? tx('L’équipe vous répond sur WhatsApp') : tx('Suivez vos demandes à l’équipe')}
              </div>
            </div>
            {view === 'chat' && messages.length > 0 && (
              <button type="button" onClick={newConversation} title={tx('Nouvelle conversation')} aria-label={tx('Nouvelle conversation')} style={iconBtn}><RotateCcw size={16} /></button>
            )}
            <button type="button" onClick={() => setOpen(false)} aria-label={tx('Fermer')} style={iconBtn}><X size={18} /></button>
          </header>

          {view === 'chat' && (
            <div style={{ display: 'flex', gap: 8, padding: '10px 14px', borderBottom: '1px solid var(--separator)' }}>
              <button type="button" onClick={() => setView('team')} style={{ ...pill, flex: 1, background: 'var(--brand-tint-soft)', color: 'var(--brand)', borderColor: 'var(--brand)' }}>
                <Headset size={15} /> {tx('Parler à l’équipe Sellio')}
              </button>
              <button type="button" onClick={() => setView('requests')} style={pill}><Inbox size={15} /> {tx('Mes demandes')}</button>
            </div>
          )}

          {view === 'chat' && (
            <>
              <div style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 10, overscrollBehavior: 'contain' }} aria-live="polite">
                {messages.length === 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={bubble('assistant')}>
                      {tx('Bonjour ! Posez votre question en français, en arabe ou en darija. Je peux vous guider dans Sellio, retrouver une commande (« où est la commande 1234 ? ») et expliquer votre facturation.')}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('Questions fréquentes sur cette page')}</div>
                    {suggestionsFor(pathname).map((s) => (
                      <button key={s} type="button" onClick={() => ask(tx(s))} disabled={sending} style={{ ...pill, justifyContent: 'flex-start', textAlign: 'start', whiteSpace: 'normal', height: 'auto', padding: '9px 12px' }}>{tx(s)}</button>
                    ))}
                    <button type="button" onClick={() => { setOpen(false); window.dispatchEvent(new Event(GUIDE_EVENT)) }} style={{ ...pill, justifyContent: 'flex-start', color: 'var(--brand)' }}><Compass size={15} /> {tx('Revoir la visite guidée')}</button>
                  </div>
                )}
                {messages.map((m, i) => (
                  <div key={i} style={bubble(m.role)}>{m.role === 'assistant' ? <Rich text={m.content} /> : m.content}</div>
                ))}
                {sending && (
                  <div style={{ ...bubble('assistant'), display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--text-muted)' }}>
                    <Loader2 size={14} className="animate-spin" /> {tx('L’assistant écrit…')}
                  </div>
                )}
                {error && (
                  <div role="alert" style={{ border: '1px solid var(--destructive)', borderRadius: 12, padding: '10px 12px', fontSize: 13, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <span>{error.text}</span>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {error.retry && <button type="button" onClick={() => { const q = error.retry!; setInput(''); ask(q) }} style={pill}><RotateCcw size={14} /> {tx('Réessayer')}</button>}
                      <button type="button" onClick={() => setView('team')} style={pill}><Headset size={14} /> {tx('Parler à l’équipe Sellio')}</button>
                    </div>
                  </div>
                )}
                <div ref={endRef} />
              </div>
              <form onSubmit={(e) => { e.preventDefault(); ask(input) }} style={{ borderTop: '1px solid var(--border)', padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
                  <textarea ref={inputRef} value={input} onChange={(e) => setInput(e.target.value)} rows={1} maxLength={MESSAGE_MAX}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(input) } }}
                    placeholder={tx('Écrivez votre question…')} aria-label={tx('Votre question')}
                    style={{ flex: 1, resize: 'none', minHeight: 40, maxHeight: 120, padding: '9px 12px', borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 14, fontFamily: 'inherit' }} />
                  <button type="submit" disabled={sending || !input.trim()} aria-label={tx('Envoyer')}
                    style={{ ...iconBtn, width: 40, height: 40, borderRadius: 12, background: 'var(--brand)', color: '#fff', opacity: sending || !input.trim() ? 0.5 : 1 }}>
                    {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                  </button>
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
                  {remaining !== null && remaining <= 10 ? tx('{0} question(s) restante(s) sur 24 h', [remaining]) + ' · ' : ''}
                  {tx('L’assistant ne modifie rien dans votre compte.')}
                </div>
              </form>
            </>
          )}

          {view === 'team' && <TeamForm page={pathname} conversationId={conversationId} defaultOrderRef={orderRefIn(lastQuestion)} getErrors={() => errors.current} onSent={() => setView('requests')} />}
          {view === 'requests' && <Requests onNew={() => setView('team')} />}
        </section>
      )}
    </>
  )
}

function TeamForm({ page, conversationId, defaultOrderRef, getErrors, onSent }: {
  page: string; conversationId: string | null; defaultOrderRef: string | null; getErrors: () => string[]; onSent: () => void
}) {
  const [kind, setKind] = useState<TicketKind>('human')
  const [message, setMessage] = useState('')
  const [orderRef, setOrderRef] = useState(defaultOrderRef ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const ok = message.trim().length >= TICKET_MIN

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!ok || busy) return
    setBusy(true); setError(null)
    try {
      await assistantApi.sendTicket({ kind, message: message.trim(), orderRef: orderRef.trim() || null, page, conversationId, clientErrors: getErrors() })
      setSent(true)
    } catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }

  if (sent) return (
    <div style={{ flex: 1, padding: 24, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, textAlign: 'center' }}>
      <CheckCircle2 size={40} color="var(--success)" />
      <div style={{ fontWeight: 700, fontSize: 16 }}>{tx('Demande envoyée')}</div>
      <div style={{ fontSize: 13, color: 'var(--text-muted)', maxWidth: 300 }}>{tx('L’équipe Sellio a reçu votre demande avec la page et la conversation. Elle vous répond sur WhatsApp.')}</div>
      <button type="button" onClick={onSent} style={pill}><Inbox size={15} /> {tx('Voir mes demandes')}</button>
    </div>
  )

  return (
    <form onSubmit={submit} style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <fieldset style={{ border: 'none', padding: 0, margin: 0, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <legend style={label}>{tx('Type de demande')}</legend>
        {TICKET_KINDS.map((k) => (
          <button key={k.kind} type="button" aria-pressed={kind === k.kind} onClick={() => setKind(k.kind)}
            style={{ ...pill, ...(kind === k.kind ? { background: 'var(--brand)', color: '#fff', borderColor: 'var(--brand)' } : {}) }}>{tx(k.label)}</button>
        ))}
      </fieldset>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={label}>{tx('Votre message')}</span>
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={5} maxLength={MESSAGE_MAX} required
          placeholder={tx('Expliquez ce qui se passe, en français, en arabe ou en darija.')}
          style={{ resize: 'vertical', padding: '10px 12px', borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 14, fontFamily: 'inherit' }} />
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={label}>{tx('N° de commande (optionnel)')}</span>
        <input value={orderRef} onChange={(e) => setOrderRef(e.target.value)} maxLength={60} placeholder={tx('ex. 1234')}
          style={{ height: 38, padding: '0 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 14 }} />
      </label>
      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('Envoyé avec la page ouverte, votre conversation avec l’assistant et l’état de votre compte, pour une réponse plus rapide.')}</div>
      {error && <div role="alert" style={{ fontSize: 13, color: 'var(--destructive)' }}>{error}</div>}
      <button type="submit" disabled={!ok || busy}
        style={{ ...pill, height: 42, justifyContent: 'center', background: 'var(--brand)', color: '#fff', borderColor: 'var(--brand)', opacity: !ok || busy ? 0.55 : 1 }}>
        {busy ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} {tx('Envoyer à l’équipe')}
      </button>
    </form>
  )
}

function Requests({ onNew }: { onNew: () => void }) {
  const [rows, setRows] = useState<Ticket[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(() => { assistantApi.tickets().then((r) => { setRows(r.tickets); setError(null) }).catch((e) => setError((e as Error).message)) }, [])
  useEffect(load, [load])
  const date = (iso: string) => new Date(iso).toLocaleString(intlLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  const kindLabel = (k: TicketKind) => tx(TICKET_KINDS.find((x) => x.kind === k)?.label ?? k)

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
      {rows === null && !error && <div style={{ color: 'var(--text-muted)', fontSize: 13, display: 'flex', gap: 8, alignItems: 'center' }}><Loader2 size={14} className="animate-spin" /> {tx('Chargement...')}</div>}
      {error && <div role="alert" style={{ fontSize: 13 }}>{error} <button type="button" onClick={() => { setError(null); load() }} style={{ ...pill, marginTop: 8 }}>{tx('Réessayer')}</button></div>}
      {rows?.length === 0 && (
        <div style={{ textAlign: 'center', padding: '30px 10px', color: 'var(--text-muted)', fontSize: 13, display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center' }}>
          {tx('Aucune demande pour l’instant.')}
          <button type="button" onClick={onNew} style={pill}><Headset size={15} /> {tx('Parler à l’équipe Sellio')}</button>
        </div>
      )}
      {rows?.map((t) => (
        <article key={t.id} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{kindLabel(t.kind)} · {date(t.created_at)}{t.order_ref ? ` · #${t.order_ref}` : ''}</span>
            <span style={{
              fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999,
              background: t.status === 'done' ? 'var(--status-delivered-bg)' : 'var(--status-pending-bg)',
              color: t.status === 'done' ? 'var(--success)' : 'var(--warning)',
            }}>{tx(TICKET_STATUS[t.status])}</span>
          </div>
          <div style={{ fontSize: 13, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{t.message}</div>
          {t.reply && (
            <div style={{ fontSize: 13, background: 'var(--bg)', borderRadius: 10, padding: '8px 10px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
              <strong>{tx('Réponse de l’équipe')} : </strong>{t.reply}
            </div>
          )}
        </article>
      ))}
    </div>
  )
}

const iconBtn: React.CSSProperties = {
  width: 32, height: 32, borderRadius: 8, border: 'none', background: 'transparent', color: 'var(--text)',
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0,
}
const pill: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, height: 34, padding: '0 12px', borderRadius: 10, border: '1px solid var(--border)',
  background: 'var(--card)', color: 'var(--text)', fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap',
}
const label: React.CSSProperties = { fontSize: 12, fontWeight: 650, color: 'var(--text-muted)', marginBottom: 2 }
const bubble = (role: 'user' | 'assistant'): React.CSSProperties => ({
  alignSelf: role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '88%', padding: '9px 12px', borderRadius: 14, fontSize: 14, lineHeight: 1.5,
  whiteSpace: role === 'user' ? 'pre-wrap' : 'normal', overflowWrap: 'anywhere',
  background: role === 'user' ? 'var(--brand)' : 'var(--bg)', color: role === 'user' ? '#fff' : 'var(--text)',
  border: role === 'user' ? 'none' : '1px solid var(--border)',
})
