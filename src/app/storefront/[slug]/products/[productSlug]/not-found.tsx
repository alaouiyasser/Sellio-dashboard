'use client'
// Unknown store, offline store, someone else's draft, unknown product: one answer, like the API.
// Inside the store frame: the buyer's current language (StoreShell).
import { useStoreLang } from '@/components/storefront/lang'

export default function StoreNotFound() {
  const { t } = useStoreLang()
  return (
    <main style={{ minHeight: '70vh', display: 'grid', placeItems: 'center', padding: 24, fontFamily: 'system-ui, sans-serif', textAlign: 'center' }}>
      <div>
        <h1 style={{ fontSize: 26, margin: '0 0 8px' }}>{t('Page introuvable')}</h1>
        <p style={{ opacity: 0.7, margin: 0 }}>{t('Cette boutique ou ce produit n’existe pas, ou n’est pas en ligne.')}</p>
      </div>
    </main>
  )
}
