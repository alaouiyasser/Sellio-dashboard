// Unknown store, offline store, someone else's draft, unknown product: one answer, like the API.
// Outside the store frame (no StoreShell): the buyer's language straight from the sf_lang cookie.
import { storeLang } from '@/lib/storefront-server'
import { dirOf, st } from '@/lib/store-i18n'

export default async function StoreNotFound() {
  const lang = await storeLang()
  return (
    <main dir={dirOf(lang)} lang={lang} style={{ minHeight: '70vh', display: 'grid', placeItems: 'center', padding: 24, fontFamily: 'system-ui, sans-serif', textAlign: 'center', background: '#fff', color: '#1a1f36' }}>
      <div>
        <h1 style={{ fontSize: 26, margin: '0 0 8px' }}>{st(lang, 'Page introuvable')}</h1>
        <p style={{ opacity: 0.7, margin: 0 }}>{st(lang, 'Cette boutique ou ce produit n’existe pas, ou n’est pas en ligne.')}</p>
      </div>
    </main>
  )
}
