'use client'
// Founder console → Liste d'appels, bottom card: makes the light WebP copies (400 / 800 / 1200 px) of the store images
// uploaded before copies existed (API POST /admin/store-images/variants: each call works about 40 s, then answers with
// what is left, so the proxy's 120 s limit is never hit). New uploads get their
// copies at once; this is needed once, then only if a run stopped. Until an image has copies, stores show its original.
import { useState } from 'react'
import { toast } from 'sonner'
import { ImageIcon, Loader2 } from 'lucide-react'
import { adminApi, type StoreImageVariantsResult } from '@/lib/admin-api'
import { Card, btn } from '@/components/admin/ui'

/** Calls in one press: up to 60 calls of about 40 s (big photos take a few seconds each). More remaining → press again. */
const MAX_ROUNDS = 60

export default function StoreImagesCard() {
  const [busy, setBusy] = useState(false)
  const [total, setTotal] = useState<{ converted: number; created: number; failed: number; remaining: number; done: boolean } | null>(null)

  async function run() {
    setBusy(true)
    const sum = { converted: 0, created: 0, failed: 0, remaining: 0, done: false }
    try {
      for (let i = 0; i < MAX_ROUNDS; i++) {
        const r: StoreImageVariantsResult = await adminApi.storeImageVariants(100)
        sum.converted += r.converted; sum.created += r.created; sum.remaining = r.remaining; sum.done = r.done
        // Unreadable files are retried on every call: count them once, from the last call.
        sum.failed = r.failed
        setTotal({ ...sum })
        if (r.done || r.converted === 0) break
      }
      toast.success(sum.done ? 'Photos des boutiques optimisées' : 'Lot terminé : relancez pour la suite')
    } catch (e) {
      toast.error((e as Error).message)
    } finally { setBusy(false) }
  }

  return (
    <Card title="Vitesse des boutiques" icon={ImageIcon}
      hint="Crée les versions légères (WebP) des photos envoyées avant la mise à jour. Les nouvelles photos les ont déjà. Sans risque : les originaux ne changent pas."
      right={<button type="button" onClick={run} disabled={busy} style={{ ...btn('primary'), opacity: busy ? 0.7 : 1 }}>
        {busy ? <Loader2 size={14} className="animate-spin" /> : <ImageIcon size={14} />} Optimiser les photos
      </button>}>
      <p style={{ margin: 0, fontSize: 13 }} role="status">
        {!total ? (busy ? 'En cours, gardez la page ouverte : la première réponse arrive en moins d’une minute.' : 'Pas encore lancé depuis cette page.')
          : (busy ? 'En cours, gardez la page ouverte : ' : '') + `${total.converted} photo${total.converted > 1 ? 's' : ''} optimisée${total.converted > 1 ? 's' : ''} (${total.created} versions créées)`
            + (total.remaining ? `, ${total.remaining} restante${total.remaining > 1 ? 's' : ''}${busy ? '' : ' : relancez'}` : ', tout est fait')
            + (total.failed ? `. ${total.failed} fichier${total.failed > 1 ? 's' : ''} illisible${total.failed > 1 ? 's' : ''} : la boutique garde l’original.` : '.')}
      </p>
    </Card>
  )
}
