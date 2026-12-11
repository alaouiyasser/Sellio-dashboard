'use client'

import PageHeader from '@/components/layout/PageHeader'
import ReviewsManager from '@/components/store/ReviewsManager'
import { tx } from '@/lib/i18n'

export default function ReviewsPage() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <PageHeader title={tx('Avis clients')} subtitle={tx('Les avis de votre boutique Sellio')} />
      <div style={{ flex: 1, overflow: 'auto', overflowX: 'hidden', padding: 'var(--page-pad, 20px)' }}>
        <div style={{ maxWidth: 860, margin: '0 auto' }}><ReviewsManager /></div>
      </div>
    </div>
  )
}
