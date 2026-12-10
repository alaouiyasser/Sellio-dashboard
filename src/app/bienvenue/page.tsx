'use client'
// Presentation page, required before the guide for accounts that have done nothing yet (no answer, no
// store, no site, no order): Google sign-ups, and accounts created before this page existed. The phone
// signup asks the same questions on its first screen and never lands here.
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { AuthShell } from '@/components/auth/AuthShell'
import { QualifyForm } from '@/components/onboarding/QualifyForm'
import { storeApi, type Qualification, type QualificationAnswer } from '@/lib/store-api'
import { sellioTrackQualified } from '@/lib/sellio-pixel'
import { tx } from '@/lib/i18n'

export default function WelcomePage() {
  const [q, setQ] = useState<Qualification | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    storeApi.qualification()
      .then((x) => { if (!x.needed) window.location.replace('/dashboard'); else setQ(x) })
      .catch(() => window.location.replace('/dashboard'))   // never lock the merchant out
  }, [])

  async function submit(a: QualificationAnswer) {
    setBusy(true)
    try {
      const r = await storeApi.qualify(a)
      try { sessionStorage.setItem('sellio_qualified', '1') } catch {}
      await sellioTrackQualified(r.metaEventId, r.bucket)
      window.location.href = r.next
    } catch (e) { toast.error((e as Error).message); setBusy(false) }
  }

  return (
    <AuthShell subtitle={tx('Présentez votre boutique')}>
      {!q ? <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-brand" /></div> : (
        <QualifyForm initial={{ storeName: q.storeName ?? '', hasSite: q.hasSite ?? undefined }} busy={busy}
          submitLabel={tx('Continuer')} onSubmit={submit} />
      )}
    </AuthShell>
  )
}
