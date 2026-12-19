'use client'
// The last look before a plan call (19 Dec 2026): what changes, when, what it costs and what is lost, then one
// button. A sheet from the bottom on a phone, a centred window from 640 px. Escape and « Retour » close it
// (not while sending); Tab stays inside; the focus goes back to the button that opened it.
import { useEffect, useId, useRef } from 'react'
import { AlertTriangle, Loader2, X } from 'lucide-react'
import type { Msg } from '@/lib/billing'
import { tx } from '@/lib/i18n'

/** A rule's message in the merchant's language; its plan names are French keys too (formatted money and days pass through). */
export const txMsg = (m: Msg) => tx(m.msg, m.vars?.map((v) => (typeof v === 'string' ? tx(v) : v)))

export default function PlanChangeDialog({ title, lines, cta, tone, busy, error, onConfirm, onClose }: {
  title: Msg; lines: Msg[]; cta: string; tone: 'brand' | 'warning'; busy: boolean; error: string | null
  onConfirm: () => void; onClose: () => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLButtonElement>(null)
  const go = useRef<HTMLButtonElement>(null)
  const titleId = useId()
  const bodyId = useId()

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    // A change that applies at once opens on « Retour »: Enter alone never confirms it.
    ;(tone === 'warning' ? back.current : go.current)?.focus()
    return () => { opener?.focus?.() }
  }, [tone])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) { e.preventDefault(); onClose() }
      if (e.key !== 'Tab' || !box.current) return
      const items = [...box.current.querySelectorAll<HTMLElement>('button:not([disabled])')]
      if (!items.length) return
      const first = items[0]!, last = items[items.length - 1]!
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [busy, onClose])

  const accent = tone === 'warning' ? 'var(--warning)' : 'var(--brand)'
  return (
    <div role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={bodyId} className="plan-wrap"
      onClick={() => { if (!busy) onClose() }}
      style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.45)', display: 'flex', justifyContent: 'center' }}>
      <style>{`.plan-wrap{align-items:flex-end}.plan-sheet{border-radius:18px 18px 0 0;animation:plan-up .18s ease-out}@keyframes plan-up{from{transform:translateY(16px);opacity:0}to{transform:none;opacity:1}}@media (min-width:640px){.plan-wrap{align-items:center;padding:16px}.plan-sheet{border-radius:18px}}@media (prefers-reduced-motion:reduce){.plan-sheet{animation:none}}`}</style>
      <div ref={box} onClick={(e) => e.stopPropagation()} className="plan-sheet"
        style={{ width: '100%', maxWidth: 460, maxHeight: '92dvh', overflowY: 'auto', background: 'var(--card)', border: '1px solid var(--border)', textAlign: 'start', padding: 18 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
          {tone === 'warning' && <AlertTriangle size={20} color="var(--warning)" style={{ flexShrink: 0, marginTop: 2 }} aria-hidden />}
          <div id={titleId} style={{ flex: 1, fontSize: 16, fontWeight: 800 }}>{txMsg(title)}</div>
          <button type="button" onClick={onClose} disabled={busy} aria-label={tx('Fermer')}
            style={{ background: 'none', border: 0, cursor: busy ? 'not-allowed' : 'pointer', color: 'var(--text-muted)', padding: 4, margin: -4 }}><X size={18} /></button>
        </div>
        <ul id={bodyId} style={{ margin: '14px 0 0', padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {lines.map((l, i) => (
            <li key={i} style={{ display: 'flex', gap: 8, fontSize: 14, lineHeight: 1.45 }}>
              <span aria-hidden style={{ width: 6, height: 6, borderRadius: 3, background: i === 0 ? accent : 'var(--text-muted)', flexShrink: 0, marginTop: 8 }} />
              <span style={{ fontWeight: i === 0 ? 700 : 400 }}>{txMsg(l)}</span>
            </li>
          ))}
        </ul>
        {error && <div role="alert" style={{ marginTop: 14, padding: '10px 12px', borderRadius: 10, fontSize: 13, color: 'var(--destructive)', background: 'color-mix(in srgb, var(--destructive) 8%, var(--card))' }}>{error}</div>}
        <div style={{ display: 'flex', gap: 8, marginTop: 18, flexWrap: 'wrap-reverse' }}>
          <button ref={back} type="button" onClick={onClose} disabled={busy}
            style={{ flex: '1 1 140px', height: 46, borderRadius: 12, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text)', fontWeight: 600, cursor: busy ? 'not-allowed' : 'pointer' }}>{tx('Retour')}</button>
          <button ref={go} type="button" onClick={onConfirm} disabled={busy} aria-busy={busy}
            style={{ flex: '1 1 180px', height: 46, borderRadius: 12, border: 0, background: accent, color: '#fff', fontWeight: 700, cursor: busy ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: busy ? 0.8 : 1 }}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden />}{busy ? tx('Envoi…') : tx(cta)}
          </button>
        </div>
      </div>
    </div>
  )
}
