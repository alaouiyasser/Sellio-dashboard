'use client'
// « Sites » while no website is connected: one card per platform, straight to its connection (founder, 27 Dec 2026:
// no question before it). What the merchant has to do comes from the way his platform connects (StoreOneClick).
import { ChevronRight } from 'lucide-react'
import BrandLogo from '@/components/common/BrandLogo'
import type { IntegrationItem } from '@/lib/integrations-api'
import { tx } from '@/lib/i18n'

/** YouCan first (the most used in Morocco), then the order of the catalogue. */
const FIRST = ['youcan', 'shopify', 'woocommerce']
const rank = (slug: string) => (FIRST.indexOf(slug) + 1 || FIRST.length + 1)

const HOW: Record<NonNullable<IntegrationItem['oneClick']>, string> = {
  'youcan-oauth': 'Vous autorisez Sellio sur YouCan, en un clic.',
  'shopify-oauth': 'Avec l’adresse myshopify.com de votre boutique.',
  'wc-auth': 'Avec l’adresse de votre site.',
}

export default function SitePicker({ items, onPick }: { items: IntegrationItem[]; onPick: (item: IntegrationItem) => void }) {
  return (
    <section data-guide="connect-site" aria-labelledby="site-picker" style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 14, padding: 18, marginBottom: 32 }}>
      <h2 id="site-picker" style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)', margin: '0 0 14px' }}>{tx('Choisissez la plateforme de votre boutique')}</h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {[...items].sort((a, b) => rank(a.slug) - rank(b.slug)).map((item) => (
          <button key={item.slug} type="button" className="site-pick" onClick={() => onPick(item)}>
            <BrandLogo id={item.slug} name={item.name} kind="ecommerce" size={40} fallbackSrc={item.logo} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 14.5, fontWeight: 700 }}>{item.name}</span>
              {item.oneClick && <span style={{ display: 'block', fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2, lineHeight: 1.45 }}>{tx(HOW[item.oneClick])}</span>}
            </span>
            <span className="site-pick-go"><span className="site-pick-label">{tx('Connecter')}</span> <ChevronRight size={15} strokeWidth={2.2} className="rtl:rotate-180" /></span>
          </button>
        ))}
      </div>
    </section>
  )
}
