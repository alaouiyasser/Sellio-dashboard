'use client'
// One new account waiting for « Activer », as the founder's popup and bell show it: who, how to reach him, his quiz
// answers, and the « Activer » button (same confirmation and API call as « Liste d'appels »).
import Link from 'next/link'
import { toast } from 'sonner'
import { CheckCircle2, ClipboardList, Flame, Loader2, MessageCircle, Phone } from 'lucide-react'
import { adminApi, type CallItem } from '@/lib/admin-api'
import { modularEnabled } from '@/lib/admin-billing-api'
import { waLink } from '@/lib/storefront'
import { signupFacts } from '@/lib/signup-alerts'
import { btn } from '@/components/admin/ui'

export const CALLS_CHANGED_EVENT = 'sellio:calls-changed'

/** « Activer » after the founder's confirmation. true when the account is activated. */
export async function activateSignup(it: CallItem): Promise<boolean> {
  if (!it.requestId) return false
  const modular = await modularEnabled().catch(() => null)
  // Modular billing: with no plan yet (quiz sign-ups) the account opens on the plan picker (« later »); to pick the
  // plan with him during the call, the founder uses « Liste d'appels ».
  const noPlan = modular === true && !it.planChoice
  const gift = modular !== true ? 'il reçoit 20 livraisons offertes'
    : noPlan ? 'il y choisit sa formule (vous activez son choix dans Facturation ; pour la choisir avec lui, passez par « Liste d’appels »)'
    : 'sa formule s’active avec'
  if (!confirm(`Activer « ${it.name} » ? Son dashboard s’ouvre et ${gift} : faites-le pendant l’appel, puis connectez sa société de livraison ensemble.`)) return false
  try {
    await adminApi.approveActivation(it.requestId, noPlan ? 'later' : undefined)
    toast.success(`« ${it.name} » est activé`)
    window.dispatchEvent(new Event(CALLS_CHANGED_EVENT))
    return true
  } catch (e) {
    toast.error((e as Error).message)
    window.dispatchEvent(new Event(CALLS_CHANGED_EVENT))
    return false
  }
}

const telLink = (p: string) => `tel:${p.replace(/[^\d+]/g, '')}`

export default function SignupCard({ it, busy, onActivate, onOpen, compact = false }: {
  it: CallItem; busy: boolean; onActivate: () => void; onOpen?: () => void; compact?: boolean
}) {
  const phone = it.phones.find((p) => !!waLink(p)) ?? null
  const facts = signupFacts(it)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>{it.name}</span>
        {it.priority === 'hot' && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, padding: '1px 7px', borderRadius: 999, fontSize: 11, fontWeight: 700, color: 'var(--destructive)', background: 'color-mix(in srgb, var(--destructive) 12%, transparent)' }}>
            <Flame size={11} /> Chaud
          </span>
        )}
      </div>
      {phone && (
        <div style={{ display: 'flex', gap: 12, fontSize: 12.5 }}>
          <a href={waLink(phone)!} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--brand)', fontWeight: 650, textDecoration: 'none' }}>
            <MessageCircle size={13} /> +{waLink(phone)!.slice('https://wa.me/'.length)}
          </a>
          <a href={telLink(phone)} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--text)', fontWeight: 600, textDecoration: 'none' }}><Phone size={13} /> Appeler</a>
        </div>
      )}
      {facts.length > 0 && (
        <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'max-content 1fr', columnGap: 10, rowGap: 3, fontSize: 12 }}>
          {(compact ? facts.slice(0, 4) : facts).map((f) => (
            <div key={f.label} style={{ display: 'contents' }}>
              <dt style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{f.label}</dt>
              <dd style={{ margin: 0, color: 'var(--text)', overflowWrap: 'anywhere' }}>{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
        <button type="button" onClick={onActivate} disabled={busy} style={{ ...btn('primary'), padding: '6px 12px', fontSize: 12.5, opacity: busy ? 0.6 : 1 }}>
          {busy ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />} Activer
        </button>
        <Link href="/admin/stores" onClick={onOpen} style={{ ...btn('ghost'), padding: '6px 12px', fontSize: 12.5, textDecoration: 'none' }}>
          <ClipboardList size={13} /> Fiche d’appel
        </Link>
      </div>
    </div>
  )
}
