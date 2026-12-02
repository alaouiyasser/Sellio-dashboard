'use client'
// Adam, the CEO agent: 4 tabs. Phase 2 = Chat only; Objectifs, Tâches and Journal arrive in phase 3.
import { useState } from 'react'
import { MessagesSquare, Target, ListChecks, BookOpen } from 'lucide-react'
import { PageHead } from '@/components/admin/ui'
import { useIsMobile } from '@/hooks/useIsMobile'
import AdamChat from '@/components/admin/adam/AdamChat'

const TABS = [
  { key: 'chat', label: 'Chat', icon: MessagesSquare, live: true },
  { key: 'goals', label: 'Objectifs', icon: Target, live: false },
  { key: 'tasks', label: 'Tâches', icon: ListChecks, live: false },
  { key: 'journal', label: 'Journal', icon: BookOpen, live: false },
] as const

export default function AdamPage() {
  const isMobile = useIsMobile()
  const [tab] = useState<(typeof TABS)[number]['key']>('chat')
  // Fill the screen: the mobile console bar is 56 px high.
  const screen = isMobile ? 'calc(100dvh - 56px)' : '100dvh'

  return (
    <div style={{ height: screen, display: 'flex', flexDirection: 'column', gap: 14, padding: isMobile ? 12 : 24, boxSizing: 'border-box', maxWidth: 1240 }}>
      {!isMobile && <PageHead title="Adam" subtitle="Directeur général de Sellio (agent IA). Il propose, tu décides." />}

      <div role="tablist" style={{ display: 'flex', gap: 4, padding: 3, borderRadius: 10, background: 'var(--card)', border: '1px solid var(--border)', alignSelf: 'flex-start', maxWidth: '100%', overflowX: 'auto' }}>
        {TABS.map(({ key, label, icon: Icon, live }) => {
          const on = key === tab
          return (
            <button key={key} role="tab" aria-selected={on} aria-disabled={!live} disabled={!live}
              title={live ? undefined : 'Disponible en phase 3'}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6, border: 'none', padding: '6px 11px', borderRadius: 7, fontSize: 12.5, fontWeight: 600, whiteSpace: 'nowrap',
                cursor: live ? 'pointer' : 'not-allowed', background: on ? 'var(--brand)' : 'transparent',
                color: on ? '#fff' : 'var(--text-muted)', opacity: live ? 1 : 0.55,
              }}>
              <Icon size={14} /> {label}
              {!live && <span style={{ fontSize: 10, fontWeight: 650, padding: '1px 6px', borderRadius: 999, border: '1px solid var(--border)' }}>Phase 3</span>}
            </button>
          )
        })}
      </div>

      <div style={{ flex: 1, minHeight: 0 }}>
        <AdamChat height="100%" />
      </div>
    </div>
  )
}
