'use client'
// Presentation step (10 Dec 2026), first screen of the signup and required page for accounts that have
// done nothing yet: store name, orders a day, own website or not. « 0 » is a real answer (just starting):
// it passes, but Sellio's ads only learn from merchants who already have orders.
import { useState } from 'react'
import { Globe, Store } from 'lucide-react'
import { tx } from '@/lib/i18n'
import { ORDER_BUCKETS, type OrderBucket, type QualificationAnswer } from '@/lib/store-api'
import { inputCls, primaryBtn } from '@/lib/auth-client'

const BUCKET_LABEL: Record<OrderBucket, string> = {
  '0': 'Je débute : 0 commande pour l’instant',
  '1-5': '1 à 5 commandes par jour',
  '5-10': '5 à 10 commandes par jour',
  '10-30': '10 à 30 commandes par jour',
  '30+': 'Plus de 30 commandes par jour',
}

const pill = (on: boolean) =>
  `flex w-full items-center gap-3 rounded-xl border p-3 text-start text-sm transition ${on ? 'border-brand bg-brand/5 font-semibold text-foreground' : 'border-border bg-card text-foreground hover:border-brand'}`

export function QualifyForm({ initial, busy, submitLabel, onSubmit }: {
  initial?: Partial<QualificationAnswer>; busy?: boolean; submitLabel: string
  onSubmit: (a: QualificationAnswer) => void
}) {
  const [storeName, setStoreName] = useState(initial?.storeName ?? '')
  const [bucket, setBucket] = useState<OrderBucket | null>(initial?.bucket ?? null)
  const [hasSite, setHasSite] = useState<boolean | null>(initial?.hasSite ?? null)
  const ready = storeName.trim().length >= 2 && bucket !== null && hasSite !== null

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (ready) onSubmit({ storeName: storeName.trim(), bucket: bucket!, hasSite: hasSite! }) }}>
      <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground">
        {tx('Nom de votre boutique')}
        <input className={inputCls} value={storeName} onChange={(e) => setStoreName(e.target.value)} placeholder={tx('Ex : Dar Lmesk')} maxLength={60} />
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium text-foreground">{tx('Combien de commandes recevez-vous par jour ?')}</legend>
        {ORDER_BUCKETS.map((b) => (
          <button key={b} type="button" aria-pressed={bucket === b} onClick={() => setBucket(b)} className={pill(bucket === b)}>
            <span className={`h-4 w-4 shrink-0 rounded-full border-2 ${bucket === b ? 'border-brand bg-brand' : 'border-border'}`} />
            {tx(BUCKET_LABEL[b])}
          </button>
        ))}
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium text-foreground">{tx('Vous avez déjà un site ?')}</legend>
        <button type="button" aria-pressed={hasSite === false} onClick={() => setHasSite(false)} className={pill(hasSite === false)}>
          <Store className="h-4 w-4 shrink-0 text-brand" /> {tx('Non, je crée ma boutique Sellio')}
        </button>
        <button type="button" aria-pressed={hasSite === true} onClick={() => setHasSite(true)} className={pill(hasSite === true)}>
          <Globe className="h-4 w-4 shrink-0 text-brand" /> {tx('Oui : Shopify, YouCan ou WooCommerce')}
        </button>
      </fieldset>

      <button type="submit" disabled={!ready || busy} className={primaryBtn}>{submitLabel}</button>
    </form>
  )
}
