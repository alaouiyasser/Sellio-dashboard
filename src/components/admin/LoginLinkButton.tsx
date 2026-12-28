'use client'
// « Lien de connexion » (26 Dec 2026): after the call, the founder sends the merchant his own link on WhatsApp; it
// opens his account in the browser he uses, once, without a password (API modules/auth/login-link.ts). The founder
// sends it himself: the button only prepares the WhatsApp message (he can read and change it before sending).
import { useState } from 'react'
import { toast } from 'sonner'
import { Copy, KeyRound, Loader2, MessageCircle } from 'lucide-react'
import { adminApi } from '@/lib/admin-api'
import { waLink, waNumber } from '@/lib/storefront'
import { formatPhone } from '@/lib/account-profile'
import { btn } from '@/components/admin/ui'

/** The WhatsApp message in the founder's name. Pure. `days`: how long the link works (null: Supabase's short link,
 *  before docs/sql/2026-12-27-login-links.sql). The dashboard's address for later is always in it. */
export function loginLinkMessage(name: string, url: string, days: number | null = null): string {
  // French and professional, like every message from Sellio (founder, 27 Dec 2026); he can change it before sending.
  const valid = days ? `valable ${days} jours, une seule fois` : 'il ne fonctionne qu’une fois'
  return `Bonjour${name.trim() ? ` ${name.trim()}` : ''}, votre compte Sellio est prêt. Ouvrez ce lien pour entrer directement, sans mot de passe (${valid}) :\n${url}\n\nEnsuite, votre dashboard est toujours sur app.sellioagency.com`
}

export default function LoginLinkButton({ tenantId, compact = false }: { tenantId: string; compact?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [link, setLink] = useState<{ url: string; text: string; wa: string | null; name: string; phone: string | null; days: number | null } | null>(null)

  async function make() {
    setBusy(true)
    try {
      const r = await adminApi.loginLink(tenantId)
      const text = loginLinkMessage(r.name, r.url, r.days ?? null)
      const base = r.phone ? waLink(r.phone) : null
      const n = waNumber(r.phone)
      setLink({ url: r.url, text, wa: base ? `${base}?text=${encodeURIComponent(text)}` : null, name: r.name, phone: n ? formatPhone(`+${n}`) : null, days: r.days ?? null })
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }
  async function copy() {
    if (!link) return
    try { await navigator.clipboard.writeText(link.text); toast.success('Message copié') } catch { toast.error('Copie impossible sur cet appareil') }
  }

  const pad = compact ? { padding: '6px 12px', fontSize: 12.5 } : {}
  if (!link) {
    return (
      <button type="button" onClick={make} disabled={busy} title="Un lien personnel, à usage unique : il ouvre son compte sans mot de passe dans le navigateur qu’il utilise."
        style={{ ...btn('ghost'), ...pad, opacity: busy ? 0.6 : 1 }}>
        {busy ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />} Lien de connexion
      </button>
    )
  }
  return (
    <span style={{ display: 'inline-flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      {/* Who it goes to, checked before sending: a wrong number would open his account for someone else. */}
      <span style={{ fontSize: 12.5, color: 'var(--text)', fontWeight: 600 }}>
        Pour « {link.name} » · {link.phone ?? 'aucun numéro WhatsApp : copiez le message'}
      </span>
      {link.wa && (
        <a href={link.wa} target="_blank" rel="noreferrer" style={{ ...btn('primary'), ...pad, textDecoration: 'none' }}>
          <MessageCircle size={14} /> Envoyer sur WhatsApp
        </a>
      )}
      <button type="button" onClick={copy} style={{ ...btn('ghost'), ...pad }}><Copy size={14} /> Copier le message</button>
      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
        {link.days
          ? `Vérifiez le numéro. Le lien marche ${link.days} jours, une seule fois : ne l’ouvrez pas vous-même. Un nouveau lien remplace l’ancien.`
          : 'Vérifiez le numéro. Une seule fois et il expire vite : envoyez-le maintenant, sans l’ouvrir vous-même. Un nouveau lien remplace l’ancien.'}
      </span>
    </span>
  )
}
