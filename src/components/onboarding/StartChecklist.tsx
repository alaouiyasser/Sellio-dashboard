'use client'
// « Démarrer avec Sellio »: the steps a new merchant still has to take before the first real order
// (API: GET /api/onboarding/checklist). Shown on Accueil while incomplete, and on Commandes until the first
// real order. Loading, error or nothing left to do → renders nothing (the page stays as it was).
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Check, Clock, MessageCircle, Rocket, X } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { useLang } from '@/components/layout/LanguageProvider'
import { useIsMobile } from '@/hooks/useIsMobile'
import { tx } from '@/lib/i18n'
import { storeUrl } from '@/lib/store-api'
import { fetchChecklist } from '@/lib/checklist-api'
import {
  CHOOSE_OPTIONS, HIDDEN_KEY, PENDING_HINT, SHARE_MESSAGE, STEP_COPY, carrierStepCopy, isHidden, showChecklist, whatsappShareUrl, withHidden,
  type Checklist, type ChecklistStep,
} from '@/lib/checklist'
import { CopyButton, btn, card } from '@/components/store/ui'
import { sessionUser } from '@/lib/session-user'

export default function StartChecklist({ where }: { where: 'dashboard' | 'orders' }) {
  useLang() // re-render on language change
  const isMobile = useIsMobile()
  const [checklist, setChecklist] = useState<Checklist | null>(null)
  const [tenantId, setTenantId] = useState('')
  const [hidden, setHidden] = useState(true) // until localStorage is read: never flash a hidden card

  useEffect(() => {
    const ctrl = new AbortController()
    Promise.all([fetchChecklist(ctrl.signal), sessionUser(createClient())])
      .then(([c, { data }]) => {
        const id = data.user?.id ?? ''
        let raw: string | null = null
        try { raw = localStorage.getItem(HIDDEN_KEY) } catch { /* private mode */ }
        setTenantId(id)
        setHidden(isHidden(raw, id))
        setChecklist(c)
      })
      .catch(() => { /* no card: the page works without it */ })
    return () => ctrl.abort()
  }, [])

  if (!showChecklist(checklist, where, hidden) || !checklist) return null
  const c = checklist

  const hide = () => {
    try { localStorage.setItem(HIDDEN_KEY, withHidden(localStorage.getItem(HIDDEN_KEY), tenantId)) } catch { /* ignore */ }
    setHidden(true)
  }

  const pct = c.total ? Math.round((c.done / c.total) * 100) : 0

  return (
    <section aria-label={tx('Démarrer avec Sellio')} data-guide="checklist" style={{ ...card, marginBottom: 20, padding: isMobile ? 16 : 20 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
        <span style={{
          width: 36, height: 36, borderRadius: 10, display: 'grid', placeItems: 'center', flexShrink: 0,
          background: 'color-mix(in srgb, var(--brand) 12%, transparent)', color: 'var(--brand)',
        }}><Rocket size={18} /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)', margin: 0 }}>{tx('Démarrer avec Sellio')}</h2>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '2px 0 0' }}>
            {c.path === 'choose' ? tx('Dites-nous comment vous vendez, on vous guide pas à pas.') : tx('{0} sur {1} étapes', [c.done, c.total])}
          </p>
        </div>
        {where === 'dashboard' && (
          <button type="button" onClick={hide} aria-label={tx('Masquer')} title={tx('Masquer')}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4, display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12.5 }}>
            {!isMobile && tx('Masquer')} <X size={15} />
          </button>
        )}
      </div>

      {c.path === 'choose' ? (
        <>
        {c.steps.length > 0 && (
          <ol style={{ listStyle: 'none', padding: 0, margin: '8px 0 0' }}>
            {c.steps.map((s, i) => <Step key={s.id} step={s} index={i} isNext={c.next === s.id} slug={c.storeSlug} last={i === c.steps.length - 1} carrierChoice={c.carrierChoice ?? null} />)}
          </ol>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 10, marginTop: 16 }}>
          {CHOOSE_OPTIONS.map((o) => (
            <Link key={o.id} href={o.href} style={{
              display: 'block', padding: 14, borderRadius: 12, border: '1px solid var(--border)', textDecoration: 'none', color: 'var(--text)',
            }}>
              <div style={{ fontWeight: 700, fontSize: 14 }}>{tx(o.title)}</div>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>{tx(o.hint)}</div>
            </Link>
          ))}
        </div>
        </>
      ) : (
        <>
          <div role="progressbar" aria-valuemin={0} aria-valuemax={c.total} aria-valuenow={c.done}
            style={{ height: 6, borderRadius: 999, background: 'var(--border)', margin: '14px 0 6px', overflow: 'hidden' }}>
            <div style={{ width: `${pct}%`, height: '100%', background: 'var(--brand)', transition: 'width .3s' }} />
          </div>
          <ol style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {c.steps.map((s, i) => <Step key={s.id} step={s} index={i} isNext={c.next === s.id} slug={c.storeSlug} last={i === c.steps.length - 1} carrierChoice={c.carrierChoice ?? null} />)}
          </ol>
        </>
      )}
    </section>
  )
}

function Step({ step, index, isNext, slug, last, carrierChoice }: {
  step: ChecklistStep; index: number; isNext: boolean; slug: string | null; last: boolean; carrierChoice: Checklist['carrierChoice'] | null
}) {
  const base = STEP_COPY[step.id]
  const carrier = step.id === 'carrier' ? carrierStepCopy(carrierChoice ?? null) : null
  const title = carrier ? tx(carrier.title, carrier.titleVars) : tx(base.title)
  const hint = carrier ? tx(carrier.hint, carrier.hintVars) : tx(base.hint)
  const action = carrier ? carrier.action : base.action
  const done = step.state === 'done'
  const pending = step.state === 'pending'
  const link = step.id === 'share' && slug ? storeUrl(slug) : null
  return (
    <li style={{ display: 'flex', gap: 12, padding: '12px 0', borderBottom: last ? 'none' : '1px solid var(--border)' }}>
      <span aria-hidden style={{
        width: 24, height: 24, borderRadius: 999, flexShrink: 0, display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 700,
        background: done ? 'var(--success)' : pending ? 'color-mix(in srgb, var(--warning) 18%, transparent)' : 'transparent',
        color: done ? '#fff' : pending ? 'var(--warning)' : isNext ? 'var(--brand)' : 'var(--text-muted)',
        border: done || pending ? 'none' : `2px solid ${isNext ? 'var(--brand)' : 'var(--border)'}`,
      }}>{done ? <Check size={14} /> : pending ? <Clock size={13} /> : index + 1}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{
          fontSize: 14, fontWeight: isNext ? 700 : 600,
          color: done ? 'var(--text-muted)' : 'var(--text)', textDecoration: done ? 'line-through' : 'none',
        }}>
          {/* Every step left to do opens its page, not only the next one: nothing waits behind another step. */}
          {!done && !pending && !isNext && action
            ? <Link href={action.href} style={{ color: 'inherit', textDecoration: 'none' }}>{title} <span aria-hidden style={{ color: 'var(--brand)' }}>›</span></Link>
            : title}
          <span className="sr-only">{done ? ` (${tx('fait')})` : pending ? ` (${tx('en attente')})` : ''}</span>
        </div>
        {pending && <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '3px 0 0', lineHeight: 1.5 }}>{tx(PENDING_HINT)}</p>}
        {isNext && (
          <>
            <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '3px 0 10px', lineHeight: 1.5 }}>{hint}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {action && <Link href={action.href} style={{ ...btn('primary'), textDecoration: 'none' }}>{tx(action.label)}</Link>}
              {carrier?.help && <Link href={carrier.help.href} style={{ ...btn('ghost'), textDecoration: 'none' }}>{tx(carrier.help.label)}</Link>}
            </div>
            {link && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <code dir="ltr" style={{ fontSize: 12.5, padding: '8px 10px', borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--border)', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{link}</code>
                <CopyButton text={link} label={tx('Copier le lien')} />
                <a href={whatsappShareUrl(tx(SHARE_MESSAGE, [link]))} target="_blank" rel="noopener noreferrer" style={{ ...btn('ghost'), textDecoration: 'none' }}>
                  <MessageCircle size={14} /> {tx('Partager sur WhatsApp')}
                </a>
              </div>
            )}
          </>
        )}
      </div>
    </li>
  )
}
