'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { RefreshCw, AlertTriangle } from 'lucide-react'
import { CopyValue } from './SetupGuide'
import { rotateEliteWebhook } from '@/lib/integrations-api'
import { tx } from '@/lib/i18n'

/**
 * Elite sends parcel updates to Sellio through an address that belongs to this merchant only.
 * Shown once Elite is connected: the address, a copy button and the 3 steps to paste it in Elite.
 */
export default function EliteWebhookCard({ tenantId, url, onChanged }: {
  tenantId: string
  url: string | null | undefined
  onChanged: () => void | Promise<void>
}) {
  const [busy, setBusy] = useState(false)

  async function renew() {
    if (!confirm(tx("Créer une nouvelle adresse ? L’ancienne cessera de fonctionner : vous devrez coller la nouvelle dans Elite."))) return
    setBusy(true)
    try {
      await rotateEliteWebhook(tenantId)
      toast.success(tx("Nouvelle adresse créée. Collez-la dans Elite."))
      await onChanged()
    } catch (e) { toast.error(e instanceof Error && e.message ? e.message : tx("Erreur")) }
    finally { setBusy(false) }
  }

  if (!url) {
    return (
      <div style={{ fontSize: 12.5, color: 'var(--destructive)', display: 'flex', gap: 6, alignItems: 'flex-start' }}>
        <AlertTriangle size={14} strokeWidth={1.8} style={{ flexShrink: 0, marginTop: 2 }} />
        {tx("L’adresse de suivi Elite n’est pas encore disponible. Réessayez dans quelques minutes ou contactez le support Sellio.")}
      </div>
    )
  }

  const steps = [
    tx("Ouvrez votre espace Elite, puis Configuration API."),
    tx("Sur votre token, collez l’adresse ci-dessus dans le champ webhook, puis enregistrez."),
    tx("C’est tout : le statut de vos colis Elite se met à jour automatiquement dans Sellio."),
  ]
  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 10, background: 'var(--bg)', padding: '12px 14px', width: '100%' }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>{tx("Votre adresse de suivi Elite")}</div>
      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
        {tx("Elite l’utilise pour informer Sellio de chaque étape de vos colis. Gardez-la pour vous.")}
      </div>
      <CopyValue label={tx("Adresse de suivi Elite")} value={url} />
      <ol style={{ margin: '12px 0 0', paddingInlineStart: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {steps.map((s, i) => <li key={i} style={{ fontSize: 12.5, color: 'var(--text)', lineHeight: 1.5 }}>{s}</li>)}
      </ol>
      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 10, lineHeight: 1.5 }}>
        {tx("Facultatif : cochez « Recevoir aussi les notes du livreur » sur ce token pour voir ses notes dans Sellio.")}
      </div>
      <button type="button" onClick={renew} disabled={busy}
        style={{ marginTop: 10, display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 11px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text-muted)', fontSize: 12, fontWeight: 600, cursor: busy ? 'default' : 'pointer' }}>
        <RefreshCw size={13} strokeWidth={1.8} /> {tx("Créer une nouvelle adresse")}
      </button>
    </div>
  )
}
