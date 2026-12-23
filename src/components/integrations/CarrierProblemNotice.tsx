'use client'

import { AlertTriangle, OctagonAlert } from 'lucide-react'
import { problemCopy, type CarrierProblem } from '@/lib/carrier-problems'
import { tx } from '@/lib/i18n'

/**
 * A carrier ACCOUNT problem in clear words: what is wrong, the steps to fix it on the carrier side, and
 * (optional) a way out with another connected carrier. Used before a send (ShipPanel) and on the carrier card.
 */
export default function CarrierProblemNotice({ problem, carrier, heading, linkToSettings, alternative }: {
  problem: CarrierProblem
  /** Display name of the carrier (Ameex, Ozon Express…). */
  carrier: string
  /** Line above the title (e.g. « Pas encore chez le transporteur »). */
  heading?: string
  /** Show the link to Livraison (not on the Livraison page itself). */
  linkToSettings?: boolean
  alternative?: { label: string; onClick: () => void }
}) {
  const copy = problemCopy(problem, carrier)
  const blocked = problem.level === 'blocked'
  const tone = blocked ? 'var(--destructive)' : 'var(--warning)'
  const Icon = blocked ? OctagonAlert : AlertTriangle
  return (
    <div role="alert" style={{ padding: 12, borderRadius: 10, background: `color-mix(in srgb, ${tone} 10%, transparent)`, border: `1px solid color-mix(in srgb, ${tone} 35%, transparent)`, width: '100%' }}>
      {heading && <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 4 }}>{heading}</div>}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: tone }}>
        <Icon size={14} strokeWidth={2.4} style={{ flexShrink: 0 }} /> {copy.title}
      </div>
      {copy.body && <div style={{ fontSize: 12, color: 'var(--text)', lineHeight: 1.45, marginTop: 4 }}>{copy.body}</div>}
      {copy.steps.length > 0 && (
        <ol style={{ margin: '8px 0 0', paddingInlineStart: 18, fontSize: 12, color: 'var(--text)', lineHeight: 1.5 }}>
          {copy.steps.map((s, i) => <li key={i}>{s}</li>)}
        </ol>
      )}
      {copy.support && <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 6, lineHeight: 1.45 }}>{copy.support}</div>}
      {(linkToSettings || alternative) && (
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 }}>
          {linkToSettings && <a href="/livraison" style={{ fontSize: 12, fontWeight: 600, color: 'var(--brand)' }}>{tx('Ouvrir Livraison')}</a>}
          {alternative && (
            <button type="button" onClick={alternative.onClick}
              style={{ fontSize: 12, fontWeight: 600, color: 'var(--brand)', background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}>
              {alternative.label}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
