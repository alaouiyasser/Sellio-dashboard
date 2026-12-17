'use client'
// « Copier le lien » and « Envoyer sur WhatsApp » on an order (founder's decision, 16 Dec 2026): Sellio's number
// writes only to customers of AI-confirmed orders; for the others, the merchant sends the tracking link from
// his own WhatsApp. Any user with access to orders sees these buttons; nothing is charged.
import { useState } from 'react'
import { Copy, Check, MessageCircle } from 'lucide-react'
import { billingApi } from '@/lib/billing-api'
import { tx } from '@/lib/i18n'

export default function TrackingShare({ tenantId, orderId, compact }: { tenantId: string; orderId: string; compact?: boolean }) {
  const [busy, setBusy] = useState<'copy' | 'wa' | null>(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function share(kind: 'copy' | 'wa') {
    setBusy(kind); setError(null)
    // The WhatsApp window is opened right away (inside the click) so the browser does not block it.
    const win = kind === 'wa' ? window.open('about:blank', '_blank') : null
    try {
      const s = await billingApi.trackingShare(tenantId, orderId)
      if (kind === 'copy') {
        await navigator.clipboard.writeText(s.link)
        setCopied(true); setTimeout(() => setCopied(false), 2000)
      } else if (s.whatsappUrl) {
        if (win) win.location.href = s.whatsappUrl; else window.location.href = s.whatsappUrl
      }
    } catch {
      win?.close()
      setError(tx('Lien de suivi indisponible pour le moment'))
    } finally { setBusy(null) }
  }

  const btn: React.CSSProperties = { height: compact ? 32 : 38, padding: '0 12px', borderRadius: 10, display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, cursor: 'pointer' }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button onClick={() => share('copy')} disabled={!!busy} style={{ ...btn, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)' }}>
          {copied ? <Check size={15} color="var(--success)" /> : <Copy size={15} />}{copied ? tx('Copié') : tx('Copier le lien')}
        </button>
        <button onClick={() => share('wa')} disabled={!!busy} style={{ ...btn, border: 0, background: '#25D366', color: '#fff' }}>
          <MessageCircle size={15} />{tx('Envoyer sur WhatsApp')}
        </button>
      </div>
      {!compact && <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('Le message de suivi part de votre WhatsApp, avec le lien de la commande.')}</div>}
      {error && <div role="alert" style={{ fontSize: 12, color: 'var(--destructive)' }}>{error}</div>}
    </div>
  )
}
