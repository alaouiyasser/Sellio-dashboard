'use client'
import { useState } from 'react'
import { toast } from 'sonner'
import { Loader2, Plus } from 'lucide-react'
import { profileOf, storeApi, type Category, type StoreProfile } from '@/lib/store-api'
import { tx } from '@/lib/i18n'
import { btn, chip, input, muted } from './ui'

/**
 * A catalogue with no category yet: one tap on a niche suggestion (or a typed name) creates the category and opens
 * the product form in it, so the first product is never more than one step away.
 */
export default function QuickCategory({ profile, onCreated, onMore }: { profile: StoreProfile; onCreated: (c: Category) => void; onMore?: () => void }) {
  const [busy, setBusy] = useState('')
  const [name, setName] = useState('')
  const create = async (n: string) => {
    const v = n.replace(/\s+/g, ' ').trim()
    if (v.length < 2 || busy) return
    setBusy(v)
    try { onCreated(await storeApi.createCategory(v)) }
    catch (e) { toast.error((e as Error).message) }
    finally { setBusy('') }
  }
  return (
    <div>
      <p style={muted}>{tx('Dans quelle catégorie rangez-vous ce produit ? Vos clients la verront dans le menu de la boutique.')}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
        {profileOf(profile).categories.map((c) => (
          <button key={c} type="button" disabled={!!busy} onClick={() => create(tx(c))} style={{ ...chip(false), opacity: busy && busy !== tx(c) ? 0.5 : 1 }}>
            {busy === tx(c) ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />} {tx(c)}
          </button>
        ))}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); create(name) }} style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={tx('Autre catégorie…')} aria-label={tx('Nom de la catégorie')} style={{ ...input, flex: 1, minWidth: 180 }} />
        <button type="submit" disabled={!!busy || name.trim().length < 2} style={btn('primary', !!busy || name.trim().length < 2)}>{tx('Créer et ajouter un produit')}</button>
      </form>
      {onMore && <button type="button" onClick={onMore} style={{ ...btn('ghost'), marginTop: 10 }}>{tx('Organiser toutes mes catégories')}</button>}
    </div>
  )
}
