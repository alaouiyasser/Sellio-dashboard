'use client'
// Plan Démarrage account activation for merchants WITHOUT a Sellio store (their own Shopify / YouCan /
// WooCommerce site). The capacity banner's « Activer mon compte » leads here when there is no store.

import PageHeader from '@/components/layout/PageHeader'
import AccountActivation from '@/components/store/AccountActivation'
import { tx } from '@/lib/i18n'

export default function ActivationPage() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <PageHeader title={tx('Activer mon compte')} subtitle={tx('Plan Démarrage')} />
      <div style={{ flex: 1, overflow: 'auto', overflowX: 'hidden', padding: 24 }}>
        <div style={{ maxWidth: 640 }}><AccountActivation /></div>
      </div>
    </div>
  )
}
