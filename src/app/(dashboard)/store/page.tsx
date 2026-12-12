'use client'

import PageHeader from '@/components/layout/PageHeader'
import { useLang } from '@/components/layout/LanguageProvider'
import StoreWizard from '@/components/store/StoreWizard'
import { tx } from '@/lib/i18n'

export default function StorePage() {
  const { t } = useLang()
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <PageHeader title={t('nav.store')} subtitle={tx('Créez votre boutique Sellio')} />
      {/* No scroll box here: the page itself scrolls, so the editor's phone preview can stay in view
          (position: sticky in StoreWizard). 'clip' hides sideways overflow without making a scroll box. */}
      <div style={{ flex: 1, overflowX: 'clip' }}>
        <StoreWizard />
      </div>
    </div>
  )
}
