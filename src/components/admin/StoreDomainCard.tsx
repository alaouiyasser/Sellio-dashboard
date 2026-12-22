'use client'
// Founder console → Activations, « Domaine d’un marchand »: assisted setup of a merchant's own domain (phase 4).
// The founder types the store's address (its slug), then uses the same panel as the merchant's Ma boutique →
// Paramètres (components/store/DomainPanel.tsx) through /api/admin/stores/<slug>/domain.
import { useMemo, useState } from 'react'
import { Globe } from 'lucide-react'
import { adminApi } from '@/lib/admin-api'
import { STORE_ROOT_DOMAIN } from '@/lib/storefront-host'
import DomainPanel from '@/components/store/DomainPanel'
import { Card, btn, inputStyle } from '@/components/admin/ui'

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/

/** « azn », « azn.sellioagency.store » or « https://azn.sellioagency.store/products/x » → « azn ». */
export const slugFromInput = (v: string) => {
  const h = v.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, '')
  const s = h.endsWith(`.${STORE_ROOT_DOMAIN}`) ? h.slice(0, -(STORE_ROOT_DOMAIN.length + 1)) : h
  return SLUG_RE.test(s) ? s : null
}

export default function StoreDomainCard() {
  const [typed, setTyped] = useState('')
  const [slug, setSlug] = useState<string | null>(null)
  // One client per store: the panel reloads only when the founder opens another store.
  const api = useMemo(() => (slug ? adminApi.storeDomain(slug) : null), [slug])
  const open = () => setSlug(slugFromInput(typed))
  return (
    <Card title="Domaine d’un marchand" icon={Globe} hint="Relier le domaine d’un marchand à sa boutique, avec lui au téléphone (gratuit).">
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: slug ? 14 : 0 }}>
        <input value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') open() }}
          placeholder={`azn ou azn.${STORE_ROOT_DOMAIN}`} dir="ltr" style={{ ...inputStyle, flex: '1 1 240px' }} aria-label="Adresse de la boutique" />
        <button type="button" onClick={open} disabled={!slugFromInput(typed)} style={{ ...btn('primary'), opacity: slugFromInput(typed) ? 1 : 0.6 }}>Ouvrir</button>
      </div>
      {api && <DomainPanel key={slug} api={api} who="founder" />}
    </Card>
  )
}
