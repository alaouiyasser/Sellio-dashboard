'use client'
// Welcome offers (technical spec « Founder admin » → app/admin/billing/welcome-offers/page.tsx): what a new
// account receives at signup (the one active offer), and the offers the founder can give a merchant from his
// page (« Attribuer une offre », once per merchant). An edit applies to later grants only.
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Gift, Loader2, Pencil, Plus, RefreshCw, Star } from 'lucide-react'
import { Card, PageHead, Skeleton, ErrorBox, Badge, dateFr, th, td, btn, inputStyle } from '@/components/admin/ui'
import BillingTabs from '@/components/admin/billing/BillingTabs'
import { adminBillingApi } from '@/lib/admin-billing-api'
import { emptyOffer, offerBody, offerSummary, offerToForm, type OfferForm, type WelcomeOffer } from '@/lib/admin-billing'

const FIELDS: { name: keyof OfferForm; label: string; width: number }[] = [
  { name: 'name', label: 'Nom', width: 200 },
  { name: 'actions', label: 'Actions', width: 90 },
  { name: 'ai_confirmation_dh', label: 'Solde IA (DH)', width: 110 },
  { name: 'site_welcome_orders', label: 'Commandes site sans commission', width: 110 },
  { name: 'free_months_essentiel', label: 'Mois Essentiel offerts', width: 90 },
]

export default function AdminWelcomeOffersPage() {
  const [offers, setOffers] = useState<WelcomeOffer[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  /** id of the offer being edited, 'new' for a new one. */
  const [editing, setEditing] = useState<string | null>(null)
  const [form, setForm] = useState<OfferForm>(emptyOffer)
  const [makeActive, setMakeActive] = useState(false)

  const load = useCallback(() => {
    adminBillingApi.offers().then((r) => { setOffers(r); setError(null) }).catch((e) => setError(e.message))
  }, [])
  useEffect(load, [load])

  function open(o: WelcomeOffer | null) {
    setEditing(o ? o.id : 'new'); setForm(o ? offerToForm(o) : emptyOffer); setMakeActive(false)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const r = offerBody(form)
    if ('error' in r) { toast.error(r.error); return }
    const isNew = editing === 'new'
    setBusy('form')
    try {
      if (isNew) await adminBillingApi.createOffer({ ...r.body, ...(makeActive ? { active: true } : {}) })
      else await adminBillingApi.updateOffer(editing!, r.body)
      toast.success(isNew ? 'Offre créée' : 'Offre modifiée (pour les prochaines attributions)')
      setEditing(null); load()
    } catch (err) { toast.error((err as Error).message) } finally { setBusy(null) }
  }

  async function setActive(o: WelcomeOffer, active: boolean) {
    if (!confirm(active
      ? `« ${o.name} » devient l’offre donnée à chaque nouvelle inscription (${offerSummary(o)}). L’offre active actuelle s’arrête.`
      : `Arrêter « ${o.name} » ? Les nouvelles inscriptions ne reçoivent plus d’offre de bienvenue.`)) return
    setBusy(o.id)
    try { await adminBillingApi.updateOffer(o.id, { active }); toast.success(active ? 'Offre active changée' : 'Offre arrêtée'); load() }
    catch (err) { toast.error((err as Error).message) } finally { setBusy(null) }
  }

  const active = offers?.find((o) => o.active) ?? null

  return (
    <div className="admin-page" style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 1300 }}>
      <PageHead title="Offres de bienvenue" subtitle={active ? `À l’inscription : « ${active.name} » (${offerSummary(active)}).` : 'Aucune offre active : les nouvelles inscriptions ne reçoivent rien.'}
        right={<div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={load} style={btn('ghost')}><RefreshCw size={14} /> Actualiser</button>
          <button type="button" onClick={() => open(null)} style={btn('primary')}><Plus size={14} /> Nouvelle offre</button>
        </div>} />
      <BillingTabs />
      {error && <ErrorBox message={error} onRetry={load} />}
      {!offers && !error && <Skeleton h={220} />}

      {editing && (
        <Card title={editing === 'new' ? 'Nouvelle offre' : 'Modifier l’offre'} icon={Gift}
          hint="Une modification vaut pour les attributions suivantes : ce qui a déjà été donné reste dans les soldes.">
          <form onSubmit={submit} style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            {FIELDS.map((f) => (
              <label key={f.name} style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--text-muted)', maxWidth: f.width + 40 }}>
                {f.label}
                <input value={form[f.name]} inputMode={f.name === 'name' ? 'text' : 'decimal'} onChange={(e) => setForm((x) => ({ ...x, [f.name]: e.target.value }))}
                  style={{ ...inputStyle, width: f.width }} />
              </label>
            ))}
            {editing === 'new' && (
              <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13, color: 'var(--text)' }}>
                <input type="checkbox" checked={makeActive} onChange={(e) => setMakeActive(e.target.checked)} /> Donner à chaque nouvelle inscription
              </label>
            )}
            <button type="submit" disabled={busy !== null} style={btn('primary')}>{busy === 'form' ? <Loader2 size={14} className="animate-spin" /> : null} Enregistrer</button>
            <button type="button" onClick={() => setEditing(null)} style={btn('ghost')}>Annuler</button>
          </form>
        </Card>
      )}

      {offers && (
        <Card title="Offres" icon={Gift} pad={false}>
          {offers.length === 0 ? <div style={{ padding: 20, fontSize: 13, color: 'var(--text-muted)' }}>Aucune offre.</div> : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead><tr><th style={th}>Nom</th><th style={th}>Contenu</th><th style={th}>Attribuée</th><th style={th}>Créée</th><th style={th} /></tr></thead>
                <tbody>{offers.map((o) => (
                  <tr key={o.id}>
                    <td style={td}><b>{o.name}</b> {o.active && <Badge tone="success">Inscriptions</Badge>}</td>
                    <td style={{ ...td, whiteSpace: 'normal' }}>{offerSummary(o)}</td>
                    <td style={td}>{o.grants ?? 0} fois</td>
                    <td style={td}>{dateFr(o.created_at)}</td>
                    <td style={td}>
                      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                        <button type="button" onClick={() => open(o)} style={btn('ghost')}><Pencil size={14} /> Modifier</button>
                        <button type="button" disabled={busy !== null} onClick={() => setActive(o, !o.active)} style={btn(o.active ? 'danger' : 'ghost')}>
                          {busy === o.id ? <Loader2 size={14} className="animate-spin" /> : <Star size={14} />} {o.active ? 'Arrêter' : 'Pour les inscriptions'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  )
}
