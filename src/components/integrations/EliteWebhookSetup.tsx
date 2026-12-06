'use client'

import { useEffect, useState } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { CopyValue } from './SetupGuide'
import { fetchEliteWebhook } from '@/lib/integrations-api'
import { tx } from '@/lib/i18n'

/** What the merchant does in Elite with the address (shown in the connect form and on the card). */
export const eliteWebhookStep = () =>
  tx("Dans Elite > Configuration API > Générer un token, collez cette adresse dans le champ webhook (cochez aussi 'Recevoir les notes du livreur')")

/**
 * Top of the Elite connect form, BEFORE the token field: Elite only takes the webhook URL when the
 * token is generated (it cannot be added to an existing token). The URL is created on first
 * opening and never changes on connect, reconnect or token replacement.
 */
export default function EliteWebhookSetup({ tenantId }: { tenantId: string }) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    fetchEliteWebhook(tenantId)
      .then((u) => { if (live) setUrl(u) })
      .catch(() => { if (live) setFailed(true) })
    return () => { live = false }
  }, [tenantId, attempt])
  const load = () => { setFailed(false); setAttempt((n) => n + 1) }

  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 10, background: 'var(--bg)', padding: '12px 14px' }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>{tx("1. Votre adresse de suivi Elite")}</div>
      {url ? (
        <CopyValue label={tx("Adresse de suivi Elite")} value={url} />
      ) : failed ? (
        <div style={{ fontSize: 12.5, color: 'var(--destructive)', display: 'flex', gap: 6, alignItems: 'flex-start', marginTop: 8 }}>
          <AlertTriangle size={14} strokeWidth={1.8} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>
            {tx("L’adresse de suivi Elite n’est pas encore disponible. Réessayez dans quelques minutes ou contactez le support Sellio.")}{' '}
            <button type="button" onClick={load} style={{ background: 'none', border: 'none', padding: 0, color: 'var(--brand)', fontWeight: 600, cursor: 'pointer', fontSize: 12.5 }}>{tx("Réessayer")}</button>
          </span>
        </div>
      ) : (
        <div style={{ fontSize: 12.5, color: 'var(--text-muted)', display: 'flex', gap: 6, alignItems: 'center', marginTop: 8 }}>
          <Loader2 size={14} className="animate-spin" /> {tx("Chargement...")}
        </div>
      )}
      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)', marginTop: 12 }}>{tx("2. Dans Elite")}</div>
      <div style={{ fontSize: 12.5, color: 'var(--text)', lineHeight: 1.5, marginTop: 4 }}>{eliteWebhookStep()}</div>
      <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5, marginTop: 6 }}>
        {tx("Un token créé sans cette adresse ne transmet aucun suivi : Elite ne permet pas de l’ajouter ensuite.")}
      </div>
      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)', marginTop: 12 }}>{tx("3. Collez le token généré ci-dessous")}</div>
    </div>
  )
}
