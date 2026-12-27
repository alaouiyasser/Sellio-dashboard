'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import WizardOnboarding from '@/components/onboarding/WizardOnboarding'
import IntegrationsManager from '@/components/integrations/IntegrationsManager'
import { toast } from 'sonner'
import { tx } from '@/lib/i18n'
import { sessionUser } from '@/lib/session-user'

/** /integrations (Connexions → Sites): straight to the platforms. /livraison: the guided setup first, then the manager. */
export default function IntegrationsPage({ scope }: { scope: 'stores' | 'carriers' }) {
  return scope === 'stores' ? <Sites /> : <Livraison />
}

/** No question and no setup flag here (founder, 27 Dec 2026): a merchant who opens « Sites » connects his website. */
function Sites() {
  const router = useRouter()
  // Old links: /integrations#livraison now lives at /livraison, the pixels at /pixels, WhatsApp at /agent-ia.
  useEffect(() => {
    const h = window.location.hash.toLowerCase()
    if (h === '#livraison') router.replace('/livraison')
    else if (h.includes('pixel') || h.includes('tiktok') || h.includes('meta')) router.replace('/pixels')
    else if (h.includes('whatsapp')) router.replace('/agent-ia')
  }, [router])
  return <IntegrationsManager scope="stores" />
}

function Livraison() {
  const [tenantId, setTenantId] = useState<string | null>(null)
  const [done, setDone] = useState<boolean | null>(null)

  useEffect(() => {
    const supabase = createClient()
    sessionUser(supabase).then(async ({ data }) => {
      if (!data.user) return
      const { data: tenant } = await supabase
        .from('tenants')
        .select('id, onboarding_completed')
        .eq('id', data.user.id)
        .single()
      if (tenant) {
        setTenantId(tenant.id)
        setDone(!!(tenant as { onboarding_completed?: boolean | null }).onboarding_completed)
      }
    })
  }, [])

  if (!tenantId || done === null) return (
    <div style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ color: 'var(--text-muted)', fontSize: 14 }}>{tx("Chargement...")}</div>
    </div>
  )

  // Onboarding terminé → tableau de gestion
  if (done) return <IntegrationsManager scope="carriers" />

  // Premier setup → assistant guidé
  return (
    <div style={{ padding: '28px 16px 64px' }}>
      <div data-guide="connect" style={{ maxWidth: 560, margin: '0 auto' }}><WizardOnboarding
        tenantId={tenantId}
        onComplete={() => { toast.success(tx("Configuration terminée")); setDone(true) }}
      /></div>
    </div>
  )
}
