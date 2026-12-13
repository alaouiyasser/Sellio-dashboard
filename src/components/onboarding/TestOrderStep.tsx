'use client'
// Last onboarding step: a demo order sent by Sellio to the merchant's own WhatsApp
// (API: POST /api/onboarding/test-order). It is never shipped, charged or counted.
import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { gateApi } from '@/lib/onboarding-gate-api'
import { groupOf } from '@/lib/order-view'
import { tx } from '@/lib/i18n'
import { MessageCircle, Check, X, ArrowRight, Loader2 } from 'lucide-react'

type Sent = { orderId: string; phone: string }
const POLL_MS = 3000
const POLL_FOR_MS = 15 * 60_000

export default function TestOrderStep({ onDone }: { onDone: () => void }) {
  const [sent, setSent] = useState<Sent | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const started = useRef(0)

  // Follow the order until the merchant answers on WhatsApp.
  useEffect(() => {
    if (!sent) return
    const supabase = createClient()
    started.current = Date.now()
    let stop = false
    const tick = async () => {
      if (stop) return
      const { data } = await supabase.from('orders').select('status').eq('id', sent.orderId).maybeSingle()
      const s = (data as { status?: string } | null)?.status ?? null
      if (!stop) setStatus(s)
      const g = s ? groupOf(s) : 'pending'
      if (g === 'pending' && Date.now() - started.current < POLL_FOR_MS) timer = setTimeout(tick, POLL_MS)
    }
    let timer = setTimeout(tick, POLL_MS)
    return () => { stop = true; clearTimeout(timer) }
  }, [sent])

  async function send() {
    setSending(true); setError(null)
    try {
      const r = await gateApi.testOrder()
      setSent({ orderId: r.orderId, phone: r.phone }); setStatus('pending')
    } catch (e: any) { setError(tx(e.message)) } finally { setSending(false) }
  }

  const group = status ? groupOf(status) : null
  const done = group !== null && group !== 'pending'

  return (
    <div>
      <h2 style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 18, fontWeight: 700, color: 'var(--text)', marginBottom: 6 }}>
        <MessageCircle size={20} strokeWidth={2.2} color="#25D366" /> {tx("Essayez Sellio sur vous-même")}
      </h2>
      <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 20, lineHeight: 1.5 }}>
        {tx("Recevez une commande test sur votre WhatsApp et répondez comme un client. Elle n'est jamais envoyée à un transporteur ni facturée.")}
      </p>

      {!sent && (
        <button onClick={send} disabled={sending} style={{
          width: '100%', padding: 13, borderRadius: 12, border: 'none', fontSize: 15, fontWeight: 700,
          background: sending ? 'var(--border)' : '#25D366', color: '#fff', cursor: sending ? 'not-allowed' : 'pointer',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 12,
        }}>
          {sending ? <><Loader2 size={16} className="animate-spin" /> {tx("Envoi...")}</> : <><MessageCircle size={16} /> {tx("Envoyer une commande test")}</>}
        </button>
      )}

      {error && <p style={{ fontSize: 13, color: 'var(--danger, #e5484d)', margin: '0 0 12px' }}>{error}</p>}

      {sent && (
        <div style={{ padding: 14, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)', marginBottom: 16, fontSize: 13, color: 'var(--text)' }}>
          <div style={{ marginBottom: 8 }}>{tx("Commande test envoyée au {0}. Ouvrez WhatsApp et répondez au message de Sellio.", [sent.phone])}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
            {group === 'cancelled'
              ? <><X size={16} color="var(--text-muted)" /> {tx("Commande test annulée, comme quand un client refuse.")}</>
              : done
                ? <><Check size={16} color="#25D366" strokeWidth={2.6} /> {tx("Commande test confirmée : c'est exactement ce qui se passe avec vos vrais clients.")}</>
                : <><Loader2 size={16} className="animate-spin" color="var(--brand)" /> {tx("En attente de votre réponse sur WhatsApp...")}</>}
          </div>
        </div>
      )}

      <button onClick={onDone} style={{
        width: '100%', padding: 13, borderRadius: 12, fontSize: 14, fontWeight: 600, cursor: 'pointer',
        border: done ? 'none' : '1px solid var(--border)', background: done ? 'var(--brand)' : 'transparent',
        color: done ? '#fff' : 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
      }}>
        {done ? tx("Voir mes commandes") : tx("Passer cette étape")} <ArrowRight size={15} />
      </button>
    </div>
  )
}
