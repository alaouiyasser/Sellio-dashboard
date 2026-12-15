'use client'
// Founder console → « Réclamations » (/admin/reclamations, the link of the phone alert): every request a merchant
// sent from the dashboard assistant (« Parler à l’équipe Sellio »), with what was sent with it: the page, the order
// (status, why it waits), the conversation with the assistant, the account state and the browser errors.
// « Marquer traitée » (+ an optional answer) shows « Traitée » and the answer to the merchant, with a bell notification.
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { CheckCircle2, ChevronDown, ChevronUp, Loader2, MessageCircle, RefreshCw } from 'lucide-react'
import { adminApi, type MerchantTicket } from '@/lib/admin-api'
import { waLink } from '@/lib/storefront'
import { Badge, Card, PageHead, Skeleton, ErrorBox, dateFr, btn, inputStyle } from '@/components/admin/ui'

const KIND: Record<MerchantTicket['kind'], { label: string; tone: 'destructive' | 'brand' | 'warning' }> = {
  complaint: { label: 'Réclamation', tone: 'destructive' },
  human: { label: 'Question', tone: 'brand' },
  bug: { label: 'Problème technique', tone: 'warning' },
}
type Filter = 'received' | 'done'

export default function AdminTicketsPage() {
  const [filter, setFilter] = useState<Filter>('received')
  const [rows, setRows] = useState<MerchantTicket[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    adminApi.tickets(filter).then((r) => { setRows(r.tickets); setError(null) }).catch((e) => setError(e.message))
  }, [filter])
  useEffect(load, [load])

  return (
    <div className="admin-page" style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 1100 }}>
      <PageHead title="Réclamations" subtitle="Les demandes envoyées par les marchands depuis l’assistant du dashboard. Répondez sur WhatsApp, puis « Marquer traitée » : le marchand voit « Traitée » et votre réponse."
        right={<button type="button" onClick={load} style={btn('ghost')}><RefreshCw size={14} /> Actualiser</button>} />
      <div style={{ display: 'flex', gap: 8 }}>
        {(['received', 'done'] as const).map((f) => (
          <button key={f} type="button" onClick={() => { if (f !== filter) { setRows(null); setFilter(f) } }} aria-pressed={filter === f} style={{ ...btn(filter === f ? 'primary' : 'ghost') }}>
            {f === 'received' ? 'À traiter' : 'Traitées'}
          </button>
        ))}
      </div>
      {error && <ErrorBox message={error} onRetry={load} />}
      {!error && rows === null && <Skeleton h={220} />}
      {rows?.length === 0 && (
        <Card><div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>{filter === 'received' ? 'Aucune demande à traiter.' : 'Aucune demande traitée.'}</div></Card>
      )}
      {rows?.map((t) => <TicketCard key={t.id} t={t} onDone={() => setRows((x) => (x ?? []).filter((y) => y.id !== t.id))} />)}
    </div>
  )
}

function TicketCard({ t, onDone }: { t: MerchantTicket; onDone: () => void }) {
  const [more, setMore] = useState(false)
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)
  const name = t.tenants?.name || t.tenants?.owner_name || t.tenant_id.slice(0, 8)
  const wa = waLink(t.tenants?.owner_phone)
  const ctx = t.context ?? {}
  const order = ctx.order

  async function close() {
    if (busy) return
    setBusy(true)
    try { await adminApi.closeTicket(t.id, reply.trim()); toast.success(`Demande de « ${name} » traitée`); onDone() }
    catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <Card>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <Badge tone={KIND[t.kind].tone}>{KIND[t.kind].label}</Badge>
            <strong style={{ fontSize: 15 }}>{name}</strong>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{dateFr(t.created_at, true)}{t.page ? ` · ${t.page}` : ''}{t.order_ref ? ` · commande ${t.order_ref}` : ''}</span>
          </div>
          {wa && <a href={wa} target="_blank" rel="noopener noreferrer" style={{ ...btn('ghost'), textDecoration: 'none' }}><MessageCircle size={14} /> WhatsApp</a>}
        </div>
        <div style={{ fontSize: 14, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{t.message}</div>

        {order && (
          <div style={{ fontSize: 13, background: 'var(--bg)', borderRadius: 10, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
            {order.found ? (<>
              <div><strong>Commande {order.ref}</strong> · {order.statusLabel}</div>
              {order.blockedBecause && <div>Pourquoi : {order.blockedBecause}</div>}
              {order.action && <div style={{ color: 'var(--text-muted)' }}>Action proposée : {order.action}</div>}
            </>) : <div>Commande introuvable : {order.hint}</div>}
          </div>
        )}

        <button type="button" onClick={() => setMore((m) => !m)} style={{ ...btn('ghost'), alignSelf: 'flex-start' }}>
          {more ? <ChevronUp size={14} /> : <ChevronDown size={14} />} {more ? 'Masquer le contexte' : 'Voir le contexte (conversation, compte, erreurs)'}
        </button>
        {more && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
            {(ctx.conversation?.length ?? 0) > 0 && (
              <div>
                <div style={{ fontWeight: 650, marginBottom: 4 }}>Conversation avec l’assistant</div>
                {ctx.conversation!.map((m, i) => (
                  <div key={i} style={{ padding: '4px 0', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}><strong>{m.role === 'user' ? 'Marchand' : 'Assistant'} :</strong> {m.content}</div>
                ))}
              </div>
            )}
            {order?.timeline && order.timeline.length > 0 && (
              <div>
                <div style={{ fontWeight: 650, marginBottom: 4 }}>Chronologie de la commande</div>
                {order.timeline.map((s, i) => <div key={i}>{dateFr(s.at, true)} · {s.what}</div>)}
              </div>
            )}
            {ctx.account && (
              <div>
                <div style={{ fontWeight: 650, marginBottom: 4 }}>Compte</div>
                <pre style={{ margin: 0, fontSize: 12, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', background: 'var(--bg)', padding: 10, borderRadius: 8 }}>{JSON.stringify(ctx.account, null, 1)}</pre>
              </div>
            )}
            {(ctx.clientErrors?.length ?? 0) > 0 && (
              <div>
                <div style={{ fontWeight: 650, marginBottom: 4 }}>Erreurs du navigateur</div>
                {ctx.clientErrors!.map((e, i) => <div key={i} style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{e}</div>)}
              </div>
            )}
            {ctx.userAgent && <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>{ctx.userAgent}</div>}
          </div>
        )}

        {t.status === 'received' ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <textarea value={reply} onChange={(e) => setReply(e.target.value)} rows={2} maxLength={2000}
              placeholder="Réponse visible par le marchand (optionnel)" style={{ ...inputStyle, flex: 1, minWidth: 220, height: 'auto', padding: 10, resize: 'vertical' }} />
            <button type="button" onClick={close} disabled={busy} style={btn('primary')}>
              {busy ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Marquer traitée
            </button>
          </div>
        ) : (
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            Traitée le {dateFr(t.done_at, true)}{t.reply ? ` · Réponse : ${t.reply}` : ''}
          </div>
        )}
      </div>
    </Card>
  )
}
