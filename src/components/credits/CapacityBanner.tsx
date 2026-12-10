'use client'
// Plan Démarrage: what can still be delivered (GET /api/credits/balance), above every dashboard page.
// Renders nothing for other plans, without a state, or when the API cannot be reached.
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { AlertTriangle, CheckCircle2, Clock, PauseCircle, Truck } from 'lucide-react'
import { capacityBanner, creditsApi, type CapacityStateName, type CreditsBalance } from '@/lib/credits-api'
import { storeApi } from '@/lib/store-api'
import { carrierBanner } from '@/lib/carrier-banner'
import { tx } from '@/lib/i18n'
import { sellioTrackSetup } from '@/lib/sellio-pixel'

const LOOK: Record<CapacityStateName, { icon: typeof Clock; color: string; href: string }> = {
  // With a Sellio store: its « Mettre en ligne » step; without one (own website): /activation.
  not_activated: { icon: Clock, color: 'var(--warning)', href: '/store' },
  ok: { icon: CheckCircle2, color: 'var(--success)', href: '/credits' },
  low: { icon: AlertTriangle, color: 'var(--warning)', href: '/credits' },
  paused: { icon: PauseCircle, color: 'var(--destructive)', href: '/credits' },
}

export default function CapacityBanner() {
  const pathname = usePathname()
  const [data, setData] = useState<CreditsBalance | null>(null)
  /** Not activated only: does the merchant have a Sellio store? null = not known yet. */
  const [hasStore, setHasStore] = useState<boolean | null>(null)

  // Refreshed on each page, like the credits pill of the top bar.
  useEffect(() => {
    let alive = true
    creditsApi.balance().then((d) => {
      if (!alive) return
      setData(d)
      // Sellio's own ads: store/site + carrier done → SetupCompleted from the browser (same id as the API).
      if (d.sellioSetupEventId) sellioTrackSetup(d.sellioSetupEventId)
    }).catch(() => { if (alive) setData(null) })
    return () => { alive = false }
  }, [pathname])

  const notActivated = capacityBanner(data)?.state === 'not_activated'
  useEffect(() => {
    if (!notActivated || hasStore !== null) return
    let alive = true
    storeApi.get().then((st) => { if (alive) setHasStore(!!st) }).catch(() => { if (alive) setHasStore(false) })
    return () => { alive = false }
  }, [notActivated, hasStore])

  // No delivery company connected: nothing is confirmed nor sent, whatever the plan or the credits.
  const carrier = carrierBanner(data)
  if (carrier) {
    const color = 'var(--destructive)'
    const message = carrier.held > 0
      ? tx('Aucune société de livraison connectée : {0} commande(s) en attente, aucun message envoyé.', [carrier.held])
      : tx('Aucune société de livraison connectée : vos commandes seront mises en attente et aucun message ne sera envoyé.')
    return (
      <div role="status" style={{
        flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '9px 24px', fontSize: 13,
        color: 'var(--text)', background: `color-mix(in srgb, ${color} 10%, var(--card))`,
        borderBottom: `1px solid color-mix(in srgb, ${color} 35%, var(--border))`,
      }}>
        <Truck size={16} strokeWidth={2} color={color} style={{ flexShrink: 0 }} aria-hidden />
        <span style={{ flex: 1, minWidth: 180, fontWeight: 600 }}>{message}</span>
        {pathname !== '/integrations' && <Link href="/integrations" style={{ color: 'var(--brand)', fontWeight: 700, textDecoration: 'none', whiteSpace: 'nowrap' }}>{tx('Connecter une société de livraison')}</Link>}
      </div>
    )
  }

  const view = capacityBanner(data)
  if (!view) return null
  const { icon: Icon, color } = LOOK[view.state]
  const href = view.state === 'not_activated' ? (hasStore ? '/store' : '/activation') : LOOK[view.state].href
  const message = {
    not_activated: tx('Votre compte n’est pas encore activé.'),
    ok: tx('Capacité disponible : {0} livraison(s)', [view.available]),
    low: tx('Capacité presque épuisée : {0} livraison(s) disponible(s)', [view.available]),
    paused: tx('Capacité épuisée : les nouvelles commandes sont mises en attente jusqu’à la recharge.'),
  }[view.state]
  const action = view.state === 'not_activated' ? tx('Activer mon compte') : view.state === 'ok' ? tx('Voir mes crédits') : tx('Recharger')

  return (
    <div role="status" style={{
      flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '9px 24px', fontSize: 13,
      color: 'var(--text)', background: `color-mix(in srgb, ${color} 10%, var(--card))`,
      borderBottom: `1px solid color-mix(in srgb, ${color} 35%, var(--border))`,
    }}>
      <Icon size={16} strokeWidth={2} color={color} style={{ flexShrink: 0 }} aria-hidden />
      <span style={{ flex: 1, minWidth: 180, fontWeight: 600 }}>{message}</span>
      {pathname !== href && !(view.state === 'not_activated' && hasStore === null) && <Link href={href} style={{ color: 'var(--brand)', fontWeight: 700, textDecoration: 'none', whiteSpace: 'nowrap' }}>{action}</Link>}
    </div>
  )
}
