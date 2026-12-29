'use client'
// /merci: the order the buyer just placed (summary saved by the COD form in sessionStorage, this store only,
// 2 hours at most), else a plain thank-you. Never an empty page, never a pixel event.
import { useSyncExternalStore } from 'react'
import Link from 'next/link'
import { CircleCheck } from 'lucide-react'
import { enabledSections, type PublicStore } from '@/lib/storefront'
import { parseSummary, summaryKey } from '@/lib/store-extras'
import { packContents } from '@/lib/store-packs'
import { Block, Footer, Img, btnStyle, homeHref, lookOf } from './kit'
import { useStoreLang } from './lang'

const noSubscribe = () => () => {}

export default function ThankYou({ store, base }: { store: PublicStore; base: string }) {
  const l = lookOf(store, base, useStoreLang().lang)
  // The saved text (a string, stable between renders); null on the server and when nothing is saved.
  const raw = useSyncExternalStore(noSubscribe, () => { try { return sessionStorage.getItem(summaryKey(store.slug)) } catch { return null } }, () => null)
  const summary = parseSummary(raw, store.slug)
  const { c, s, t } = l
  const row = { display: 'flex', justifyContent: 'space-between', gap: 12 } as const

  return (
    <>
      <Block l={l} narrow>
        <div role="status" style={{ textAlign: 'center', padding: '8px 0 4px', lineHeight: 1.6 }}>
          <CircleCheck size={44} style={{ color: s.accentUi, margin: '0 auto 10px', display: 'block' }} />
          <h1 style={{ fontSize: 26, fontWeight: 800, margin: '0 0 6px' }}>{summary ? l.tr('Commande reçue, merci !') : l.tr('Merci !')}</h1>
          <p style={{ margin: 0, opacity: 0.8 }}>
            {summary
              ? l.tr('Nous vous écrivons sur WhatsApp pour confirmer votre commande.')
              : l.tr('Si vous venez de commander, nous vous écrivons sur WhatsApp pour confirmer votre commande.')}
          </p>
        </div>

        {summary && (summary.lines.length > 0 || summary.total !== null) && (
          <div style={{ marginTop: 22, padding: 18, borderRadius: t.radius, background: c.secondary, color: s.textOnSecondary }}>
            {summary.lines.map((x, i) => (
              <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '8px 0', borderBottom: `1px solid ${s.textOnSecondary}1a` }}>
                <div style={{ width: 56, flexShrink: 0 }}><Img l={l} src={x.image} photo="thumb" /></div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{x.name}</div>
                  <div style={{ fontSize: 13, opacity: 0.75, whiteSpace: 'pre-line' }}>{[x.pack && x.variant ? packContents(x.variant) : x.variant, l.tr('Quantité : {0}', [x.quantity])].filter(Boolean).join(x.pack ? '\n' : ' · ')}</div>
                </div>
                <strong style={{ flexShrink: 0 }}>{l.money(x.total)}</strong>
              </div>
            ))}
            <dl style={{ margin: '12px 0 0', display: 'grid', gap: 4, fontSize: 14 }}>
              {summary.subtotal !== null && <div style={row}><dt>{l.tr('Sous-total')}</dt><dd style={{ margin: 0 }}>{l.money(summary.subtotal)}</dd></div>}
              {summary.couponCode && summary.discount != null && summary.discount > 0 && <div style={row}><dt>{l.tr('Code {0}', [summary.couponCode])}</dt><dd style={{ margin: 0 }}>-{l.money(summary.discount)}</dd></div>}
              {summary.shippingFee !== null && summary.shippingFee > 0 && <div style={row}><dt>{summary.city ? l.tr('Livraison ({0})', [summary.city]) : l.tr('Livraison')}</dt><dd style={{ margin: 0 }}>{l.money(summary.shippingFee)}</dd></div>}
              {summary.total !== null && <div style={{ ...row, fontWeight: 800, fontSize: 16 }}><dt>{l.tr('Total à payer à la livraison')}</dt><dd style={{ margin: 0 }}>{l.money(summary.total)}</dd></div>}
            </dl>
          </div>
        )}

        <div style={{ textAlign: 'center', marginTop: 24 }}>
          <Link href={homeHref(l)} data-sf-btn="" style={btnStyle(l)}>{l.tr('Retour à la boutique')}</Link>
        </div>
      </Block>
      {enabledSections(store).has('footer') && <Footer l={l} />}
    </>
  )
}
