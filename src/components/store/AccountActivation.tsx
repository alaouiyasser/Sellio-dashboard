'use client'
// Account activation WITHOUT a Sellio store (plan Démarrage merchant who already has a Shopify / YouCan /
// WooCommerce site). Same step as the wizard's « Mettre en ligne »: follow Sellio on Instagram, the
// founder activates by hand. Nothing is asked at signup: the merchant sends the request with
// « Demander l’activation », and only then the founder sees it in the admin. Everything (Instagram account, support
// number, links) comes from GET /api/store/activation; nothing is hard-coded here.
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import Link from 'next/link'
import { AtSign, CheckCircle2, Loader2, Store, XCircle } from 'lucide-react'
import { storeApi, FREE_DELIVERIES_ON_ACTIVATION, PLAN_PRICE_DH, type Activation } from '@/lib/store-api'
import { tx } from '@/lib/i18n'
import { useBilling } from '@/components/billing/useBilling'
import { CopyButton, btn, card, h2, muted } from './ui'
import RequestSent from './RequestSent'
import CarrierRequired from './CarrierRequired'

export default function AccountActivation() {
  const [a, setA] = useState<Activation | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  // Modular billing: no free deliveries at activation, the plan is chosen after; Instagram is optional.
  const { modular } = useBilling()

  async function request() {
    setSending(true)
    try { setA(await storeApi.requestActivation()); toast.success(tx('Demande envoyée')) }
    catch (e) { toast.error((e as Error).message) }
    finally { setSending(false) }
  }

  useEffect(() => { storeApi.activation().then(setA).catch((e) => setError((e as Error).message)) }, [])

  if (error) return <div style={card}><p style={{ ...muted, color: 'var(--destructive)' }}>{error}</p></div>
  if (!a) return <div style={{ ...card, textAlign: 'center' }}><Loader2 size={18} className="animate-spin" style={{ display: 'inline', color: 'var(--text-muted)' }} /></div>

  if (a.accountActivated) {
    return (
      <div style={{ ...card, borderColor: 'var(--success)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--success)', fontWeight: 700 }}><CheckCircle2 size={18} /> {tx('Votre compte est activé')}</div>
      </div>
    )
  }

  // A merchant who has a Sellio store activates it from its « Mettre en ligne » step.
  if (a.hasStore) {
    return (
      <div style={card}>
        <p style={muted}>{tx('Votre compte s’active depuis l’étape « Mettre en ligne » de votre boutique.')}</p>
        <Link href="/store" style={{ ...btn('primary'), textDecoration: 'none', marginTop: 12 }}><Store size={14} /> {tx('Ma boutique')}</Link>
      </div>
    )
  }

  const rejected = a.request?.status === 'rejected'
  const pending = a.request?.status === 'pending'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <h2 style={h2}>{tx('Activez votre compte')}</h2>
        <p style={muted}>{tx('Tant que votre compte n’est pas activé, les commandes de votre site sont gardées en attente : aucun message WhatsApp n’est envoyé. Elles sont traitées dès l’activation.')}</p>
      </div>

      {pending && a.configured && <RequestSent instagramHandle={a.instagramHandle} optional={!!modular} />}

      {rejected && (
        <div style={{ ...card, borderColor: 'var(--destructive)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--destructive)', fontWeight: 700 }}><XCircle size={18} /> {tx('Activation refusée')}</div>
          {a.request?.reason && <p style={{ ...muted, marginTop: 6, color: 'var(--text)' }}>{tx('Raison : {0}', [a.request.reason])}</p>}
          <p style={{ ...muted, marginTop: 6 }}>{tx('Contactez le support Sellio sur WhatsApp.')}</p>
        </div>
      )}

      {!pending && <CarrierRequired connected={a.carrierConnected} supportWhatsapp={a.supportWhatsapp} />}

      {!a.configured ? (
        <div style={card}>
          <strong style={{ fontSize: 14, color: 'var(--text)' }}>{tx('Activation bientôt disponible')}</strong>
        </div>
      ) : (
        <div style={card}>
          <p style={muted}>{tx('Aucun paiement : notre équipe active votre compte après vérification.')}</p>
          <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
            {a.instagramHandle && <Line k={tx('Compte Instagram')} v={`@${a.instagramHandle}`} />}
          </div>
          <ol style={{ listStyle: 'decimal', margin: '14px 0 0', paddingInlineStart: 20, fontSize: 13, lineHeight: 1.7, color: 'var(--text)' }}>
            {a.carrierConnected !== undefined && <li>{tx('Connectez votre société de livraison.')}</li>}
            <li>{modular ? tx('Suivez @{0} sur Instagram (facultatif).', [a.instagramHandle]) : tx('Abonnez-vous à @{0} sur Instagram.', [a.instagramHandle])}</li>
            {!pending && <li>{tx('Cliquez « Demander l’activation ».')}</li>}
          </ol>
          <p style={{ ...muted, marginTop: 10 }}>{modular ? tx('Après l’activation, vous choisissez votre formule dans « Facturation ».') : tx('À l’activation : {0} livraisons offertes, puis {1} DH par commande livrée.', [FREE_DELIVERIES_ON_ACTIVATION, PLAN_PRICE_DH])}</p>
          <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
            {a.instagramUrl && (
              <a href={a.instagramUrl} target="_blank" rel="noreferrer" style={{ ...btn('ghost'), textDecoration: 'none' }}>
                <AtSign size={14} /> {tx('Suivre sur Instagram')}
              </a>
            )}
            {!pending && (
              <button type="button" onClick={request} disabled={sending || a.carrierConnected === false} style={btn('primary', sending || a.carrierConnected === false)}>
                {sending && <Loader2 size={14} className="animate-spin" />} {tx('Demander l’activation')}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function Line({ k, v, copy }: { k: string; v: string; copy?: boolean }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '8px 12px', borderRadius: 10, background: 'var(--bg)', border: '1px solid var(--border)', flexWrap: 'wrap' }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{k}</div>
        <div dir="ltr" style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)', wordBreak: 'break-all' }}>{v}</div>
      </div>
      {copy && <CopyButton text={v} />}
    </div>
  )
}
