'use client'

import CarrierProblemNotice from './CarrierProblemNotice'
import { authFetch } from '@/lib/api-fetch'
import { useEffect, useState, useCallback, useRef } from 'react'
import { createClient } from '@/lib/supabase'
import {
  fetchIntegrations, connectIntegration, disconnectIntegration, updateIntegration,
  deleteWaInstance, toggleWaInstance, initialFormValues, missingFields, readStoreReturn, readShopifyLaunch, startShopifyConnect,
  type IntegrationItem,
} from '@/lib/integrations-api'
import IntegrationFields from './IntegrationFields'
import StoreOneClick from './StoreOneClick'
import SitePicker from './SitePicker'
import StockSyncPanel from './StockSyncPanel'
import { toast } from 'sonner'
import { sellioTrackLead } from '@/lib/sellio-pixel'
import { GATE_OK_KEY } from '@/lib/onboarding-gate-api'
import { fetchWaMode, type WaMode } from '@/lib/whatsapp-mode'
import OfficialNumberCard from '@/components/OfficialNumberCard'
import { Plus, Check, X, Settings2, Power, Loader2, MessageCircle, AlertTriangle, Store, Truck, type LucideIcon } from 'lucide-react'
import BrandLogo from '@/components/common/BrandLogo'
import PageHeader from '@/components/layout/PageHeader'
import ShipModeCard from '@/components/integrations/ShipModeCard'
import EliteWebhookCard from '@/components/integrations/EliteWebhookCard'
import PixelListCard from '@/components/integrations/PixelListCard'

import { tx } from '@/lib/i18n'
import { sessionUser } from '@/lib/session-user'
const card: React.CSSProperties = {
  background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 14, padding: 18,
}
const sectionTitle: React.CSSProperties = { fontSize: 16, fontWeight: 800, color: 'var(--text)', letterSpacing: '-0.01em' }
/** Modal box: never taller than the screen; its content scrolls inside (long carrier forms on a laptop or a phone). */
const modalPanel: React.CSSProperties = {
  width: '100%', maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto', overscrollBehavior: 'contain',
  background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 16, boxSizing: 'border-box',
}
const smallBtn: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 13px', borderRadius: 9,
  fontSize: 12.5, fontWeight: 600, cursor: 'pointer', border: '1px solid var(--border)',
  background: 'var(--bg)', color: 'var(--text)', whiteSpace: 'nowrap',
}
const addBtn: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 9,
  fontSize: 13, fontWeight: 600, cursor: 'pointer', border: 'none',
  background: 'var(--brand)', color: '#fff', whiteSpace: 'nowrap',
}

/** 'stores' = Boutiques (/integrations: YouCan, Shopify, WooCommerce + WhatsApp); 'carriers' = Livraison (/livraison). */
/** First API carrier connected by a quiz merchant → he becomes a lead: Lead on Sellio's pixel (same id as the API). */
async function leadEvent(r: unknown) {
  const x = (r ?? {}) as { leadEventId?: unknown; pains?: unknown }
  if (typeof x.leadEventId !== 'string') return
  try { sessionStorage.removeItem(GATE_OK_KEY) } catch {}
  await sellioTrackLead(x.leadEventId, typeof x.pains === 'string' ? x.pains : undefined)
}

export type IntegrationsScope = 'stores' | 'carriers' | 'pixels' | 'whatsapp'

/** Connexions → Sites (stores), Livraison (carriers), Pixels (pixels); Agent IA embeds the WhatsApp number (whatsapp). */
const HEADER: Record<IntegrationsScope, { title: string; subtitle: string }> = {
  stores: { title: 'Sites', subtitle: 'Connectez votre site YouCan, Shopify ou WooCommerce : ses commandes arrivent dans Sellio.' },
  carriers: { title: 'Livraison', subtitle: 'Connectez vos transporteurs pour expédier vos commandes.' },
  pixels: { title: 'Pixels', subtitle: 'Mesurez vos publicités Meta et TikTok : Purchase est envoyé quand le client confirme sa commande sur WhatsApp.' },
  whatsapp: { title: 'WhatsApp', subtitle: '' },
}

export default function IntegrationsManager({ scope = 'stores', embedded = false }: { scope?: IntegrationsScope; embedded?: boolean }) {
  const [tid, setTid] = useState<string | null>(null)
  const [items, setItems] = useState<IntegrationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [addCat, setAddCat] = useState<null | 'ecommerce' | 'carrier'>(null)
  const [modal, setModal] = useState<IntegrationItem | null>(null)
  const [form, setForm] = useState<Record<string, string>>({})
  const [manual, setManual] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [waInstances, setWaInstances] = useState<Array<{ instance_key: string; phone_number: string; status: string; messages_today?: number; daily_limit?: number }>>([])
  const [waModal, setWaModal] = useState(false)
  const [waPhone, setWaPhone] = useState('')
  const [waQr, setWaQr] = useState<string | null>(null)
  const [waBusy, setWaBusy] = useState(false)
  const waPoll = useRef<ReturnType<typeof setInterval> | null>(null)
  const [waMode, setWaMode] = useState<WaMode | null>(null)
  useEffect(() => { fetchWaMode().then(setWaMode) }, [])

  const load = useCallback(async (tenantId: string) => {
    try {
      const list = await fetchIntegrations(tenantId)
      setItems(list)
      // /livraison?connect=<slug> (delivery step after signup): open that carrier's form once.
      const want = new URLSearchParams(window.location.search).get('connect')
      if (want) {
        window.history.replaceState(null, '', window.location.pathname)
        const it = list.find((i) => i.slug === want && i.category === 'carrier' && !i.connection && i.status !== 'coming_soon')
        if (it) { setModal(it); setForm(initialFormValues(it)) }
      }
      if (scope === 'whatsapp' && (await fetchWaMode()).provider !== 'cloud') try {
        const API = typeof window !== 'undefined' && window.location.hostname !== 'localhost' ? '' : 'http://localhost:3001'
        // Sync real Evolution state first (webhook-independent), then load
        try { await authFetch(`${API}/api/whatsapp/${tenantId}/instances/sync`, { method: 'POST' }) } catch {}
        const r = await authFetch(`${API}/api/whatsapp/${tenantId}/instances`)
        const d = await r.json()
        if (d.ok) setWaInstances(d.instances ?? [])
      } catch {}
    } catch { toast.error(tx("Erreur de chargement")) }
    finally { setLoading(false) }
  }, [scope])

  useEffect(() => {
    const supabase = createClient()
    sessionUser(supabase).then(async ({ data }) => {
      if (!data.user) return
      const { data: t } = await supabase.from('tenants').select('id').eq('id', data.user.id).single()
      if (t) { setTid(t.id); load(t.id) }
    })
  }, [load])

  const connected = (cat: 'ecommerce' | 'carrier') =>
    items.filter((i) => i.category === cat && i.connection)
  const available = (cat: 'ecommerce' | 'carrier') =>
    items.filter((i) => i.category === cat && !i.connection && i.status !== 'coming_soon')

  async function openConnect(item: IntegrationItem) {
    setModal(item); setForm(initialFormValues(item)); setAddCat(null); setManual(false)
  }

  // Back from YouCan / WooCommerce approval.
  useEffect(() => {
    if (!tid) return
    const r = readStoreReturn()
    if (!r) return
    const name = r.store === 'youcan' ? 'YouCan' : r.store === 'shopify' ? 'Shopify' : 'WooCommerce'
    if (!r.ok) { toast.error(`${name} : ${tx(r.message ?? 'Connexion de la boutique échouée')}`); return }
    toast.success(r.store === 'woocommerce' ? tx('Autorisation reçue, Sellio configure votre boutique…') : tx('Boutique {0} connectée', [name]))
    load(tid)
    // WooCommerce finishes the webhook in the background: refresh once more.
    if (r.store === 'woocommerce') setTimeout(() => load(tid), 6000)
  }, [tid, load])

  // Opened from Shopify (install link / "Open app"): go straight to the approval for that shop.
  useEffect(() => {
    if (!tid) return
    const shop = readShopifyLaunch()
    if (!shop) return
    startShopifyConnect(tid, shop, 'integrations')
      .then((url) => { window.location.href = url })
      .catch((e) => toast.error(tx(e?.message || 'Connexion Shopify impossible')))
  }, [tid])
  async function submitConnect() {
    if (!tid || !modal) return
    const missing = missingFields(modal, form)
    if (missing.length) { toast.error(tx("Champs requis : {0}", [missing.map((f) => f.label).join(', ')])); return }
    setBusy(modal.slug)
    try {
      const r = await connectIntegration(tid, modal.slug, form)
      toast.success(tx("{0} connecté", [modal.name]))
      await leadEvent(r)
      setModal(null); await load(tid)
    } catch (e: any) { toast.error(e?.message ? tx(e.message) : tx("Erreur")) }
    finally { setBusy(null) }
  }
  async function toggle(item: IntegrationItem) {
    if (!tid) return
    setBusy(item.slug)
    try {
      const isDisabled = item.connection?.status === 'disabled'
      const r = await updateIntegration(tid, item.slug, { enabled: isDisabled })
      toast.success(isDisabled ? 'Activé' : 'Désactivé')
      await leadEvent(r)
      await load(tid)
    } catch (e: any) { toast.error(e?.message || 'Erreur') }
    finally { setBusy(null) }
  }
  async function remove(item: IntegrationItem) {
    if (!tid) return
    if (!confirm(tx("Déconnecter {0} ?", [item.name]))) return
    setBusy(item.slug)
    try {
      await disconnectIntegration(tid, item.slug)
      toast.success(tx("Déconnecté"))
      await load(tid)
    } catch (e: any) { toast.error(e?.message || 'Erreur') }
    finally { setBusy(null) }
  }

  async function removeWa(instanceKey: string, phone: string) {
    if (!tid) return
    if (!confirm(tx("Supprimer le numéro {0} ?", [phone]))) return
    setWaBusy(true)
    try {
      await deleteWaInstance(tid, instanceKey)
      toast.success(tx("Numéro supprimé"))
      await refreshWa()
    } catch (e: any) { toast.error(e?.message || 'Erreur') }
    finally { setWaBusy(false) }
  }

  async function toggleWa(instanceKey: string, currentStatus: string) {
    if (!tid) return
    const enabling = currentStatus === 'disabled'
    setWaBusy(true)
    try {
      await toggleWaInstance(tid, instanceKey, enabling)
      toast.success(enabling ? 'Activé' : 'Désactivé')
      await refreshWa()
    } catch (e: any) { toast.error(e?.message || 'Erreur') }
    finally { setWaBusy(false) }
  }

  const WA_API = typeof window !== 'undefined' && window.location.hostname !== 'localhost' ? '' : 'http://localhost:3001'

  async function refreshWa() {
    if (!tid) return
    try {
      const r = await authFetch(`${WA_API}/api/whatsapp/${tid}/instances`)
      const d = await r.json()
      if (d.ok) setWaInstances(d.instances ?? [])
    } catch {}
  }

  function startWaPoll() {
    if (waPoll.current) clearInterval(waPoll.current)
    waPoll.current = setInterval(async () => {
      await refreshWa()
      try {
        const r = await authFetch(`${WA_API}/api/whatsapp/${tid}/instances`)
        const d = await r.json()
        const online = (d.instances ?? []).some((i: any) => i.status === 'online' && i.phone_number === ('+212' + waPhone.replace(/^\+?212/, '')))
        if (online) {
          clearInterval(waPoll.current!)
          setWaQr(null); setWaModal(false); setWaPhone('')
          toast.success(tx("Numéro WhatsApp connecté"))
          refreshWa()
        }
      } catch {}
    }, 5000)
  }

  async function handleAddNumber() {
    const full = '+212' + waPhone.replace(/^\+?212/, '').replace(/\s/g, '')
    if (waPhone.replace(/^\+?212/, '').length < 9) { toast.error(tx("Numéro invalide")); return }
    setWaBusy(true)
    try {
      const res = await authFetch(`${WA_API}/api/whatsapp/${tid}/instance/create`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone_number: full }),
      })
      const data = await res.json()
      if (data.ok && data.qrcode?.base64) {
        setWaQr(data.qrcode.base64); startWaPoll()
        toast(tx("Scannez le QR code avec WhatsApp"))
      } else {
        toast.error(data.error ?? 'Erreur lors de la création')
      }
    } catch (e: any) { toast.error(e.message) }
    finally { setWaBusy(false) }
  }

  if (loading) return <div style={{ minHeight: '50vh', display: 'grid', placeItems: 'center', color: 'var(--text-muted)' }}>{tx("Chargement...")}</div>

  return (
    <div data-guide={embedded ? undefined : 'connect'}>
      {!embedded && <PageHeader title={tx(HEADER[scope].title)} subtitle={tx(HEADER[scope].subtitle)} />}
      <div style={embedded ? undefined : { padding: '20px 24px 64px', maxWidth: 900, margin: '0 auto' }}>
      {scope === 'carriers' && tid && <ShipModeCard tenantId={tid} />}
      {/* No website yet: the platforms themselves, one tap from the connection. */}
      {scope === 'stores' && !connected('ecommerce').length && available('ecommerce').length > 0 && (
        <SitePicker items={available('ecommerce')} onPick={openConnect} />
      )}
      {scope === 'stores' && (connected('ecommerce').length > 0 || !available('ecommerce').length) && (
        <ConnectedSection
          icon={Store}
          title={tx("Plateforme e-commerce")}
          connected={connected('ecommerce')}
          available={available('ecommerce')}
          onAdd={() => setAddCat(addCat === 'ecommerce' ? null : 'ecommerce')}
          showAdd={addCat === 'ecommerce'}
          onPick={openConnect}
          onToggle={toggle}
          onRemove={remove}
          busy={busy}
        />
      )}
      {scope === 'carriers' && (
        <ConnectedSection
          tenantId={tid}
          onReload={() => tid ? load(tid) : undefined}
          icon={Truck}
          title={tx("Société de livraison")}
          connected={connected('carrier')}
          available={available('carrier')}
          onAdd={() => setAddCat(addCat === 'carrier' ? null : 'carrier')}
          showAdd={addCat === 'carrier'}
          onPick={openConnect}
          onToggle={toggle}
          onRemove={remove}
          busy={busy}
        />
      )}

      {/* ─── WHATSAPP (Agent IA page) ─── */}
      {scope === 'whatsapp' && (waMode?.provider === 'cloud' ? (
      <section style={{ marginBottom: 32 }}>
        <h2 style={{ ...sectionTitle, marginBottom: 12 }}>{tx("WhatsApp")}</h2>
        <OfficialNumberCard displayNumber={waMode.displayNumber} />
      </section>
      ) : (
      <section style={{ marginBottom: 32 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <h2 style={sectionTitle}>{tx("WhatsApp")}</h2>
          <button onClick={() => { setWaModal(true); setWaPhone(''); setWaQr(null) }} style={addBtn}><Plus size={15} /> {tx("Ajouter un numéro")}</button>
        </div>
        {waInstances.length === 0 ? (
          <div style={{ ...card, color: 'var(--text-muted)', fontSize: 13.5, textAlign: 'center', padding: 24 }}>
            {tx("Aucun numéro WhatsApp. Cliquez sur « Ajouter un numéro ».")}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {waInstances.map((wa) => {
              const online = wa.status === 'online'
              const isDisabled = wa.status === 'disabled'
              const statusLabel = isDisabled ? tx('Désactivé') : online ? tx('En ligne') : tx('Hors ligne')
              const statusColor = isDisabled ? 'var(--text-muted)' : online ? '#16a34a' : 'var(--text-muted)'
              return (
                <div key={wa.instance_key} style={{ ...card, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div style={{ width: 38, height: 38, borderRadius: 9, background: '#25D366', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                      <MessageCircle size={20} color="#fff" strokeWidth={2.2} />
                    </div>
                    <div>
                      <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text)' }}>{wa.phone_number || tx("Numéro WhatsApp")}</div>
                      <div style={{ fontSize: 12, color: statusColor, marginTop: 1 }}>
                        {statusLabel} · {wa.messages_today ?? 0}/{wa.daily_limit ?? 300} {tx("msg")}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button onClick={() => toggleWa(wa.instance_key, wa.status)} disabled={waBusy} style={smallBtn}>
                      <Power size={14} /> {wa.status === 'disabled' ? tx("Activer") : tx("Désactiver")}
                    </button>
                    <button onClick={() => removeWa(wa.instance_key, wa.phone_number)} disabled={waBusy} style={{ ...smallBtn, color: 'var(--destructive)' }}>
                      <X size={14} /> {tx("Supprimer")}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>
      ))}

      {/* ─── META PIXEL (Sellio store: pixel + Conversions API) ─── */}
      {scope === 'pixels' && tid && <PixelListCard tenantId={tid} platform="meta" />}
      {scope === 'pixels' && tid && <PixelListCard tenantId={tid} platform="tiktok" />}

      {/* WhatsApp add-number modal */}
      {scope === 'whatsapp' && waModal && (
        <div onClick={() => !waBusy && !waQr && setWaModal(false)} style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,0.5)', display: 'grid', placeItems: 'center', padding: 16 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ ...modalPanel, maxWidth: 400, padding: 22, textAlign: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>{tx("Ajouter un numéro WhatsApp")}</div>
              <button onClick={() => { setWaModal(false); setWaQr(null); if (waPoll.current) clearInterval(waPoll.current) }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}><X size={18} /></button>
            </div>

            {!waQr ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 0, marginBottom: 16, border: '1px solid var(--border)', borderRadius: 9, overflow: 'hidden', background: 'var(--bg)' }}>
                  <span style={{ padding: '11px 12px', fontSize: 14, fontWeight: 600, color: 'var(--text-muted)', background: 'var(--card)', borderRight: '1px solid var(--border)', whiteSpace: 'nowrap' }}>+212</span>
                  <input
                    value={waPhone}
                    onChange={(e) => setWaPhone(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="6 00 00 00 00"
                    inputMode="numeric"
                    style={{ flex: 1, padding: '11px 12px', border: 'none', background: 'transparent', color: 'var(--text)', fontSize: 14, outline: 'none' }}
                  />
                </div>
                <button onClick={handleAddNumber} disabled={waBusy} style={{ ...addBtn, width: '100%', justifyContent: 'center', padding: 11 }}>
                  {waBusy ? <Loader2 size={15} className="animate-spin" /> : <><MessageCircle size={15} /> {tx("Générer le QR code")}</>}
                </button>
              </>
            ) : (
              <>
                <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 14 }}>{tx("Ouvrez WhatsApp → Appareils connectés → Connecter un appareil → Scannez")}</p>
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
                  <img src={waQr} alt={tx("QR WhatsApp")} width={220} height={220} style={{ borderRadius: 10, border: '1px solid var(--border)' }} />
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{tx("En attente de connexion...")}</div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Connect modal */}
      {modal && (
        <div onClick={() => !busy && setModal(null)} style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,0.5)', display: 'grid', placeItems: 'center', padding: 16 }}>
          <div onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" style={{ ...modalPanel, maxWidth: 420, padding: '22px 22px 0' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>{modal.connection ? tx("Modifier") : tx("Connecter")} {modal.name}</div>
              <button onClick={() => !busy && setModal(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}><X size={18} /></button>
            </div>
            {modal.oneClick && !manual && tid ? (
              <div style={{ paddingBottom: 22 }}>
                <StoreOneClick item={modal} tenantId={tid} returnTo="integrations"
                  onManual={modal.oneClick !== 'youcan-oauth' ? () => setManual(true) : undefined} />
              </div>
            ) : (<>
            <IntegrationFields item={modal} form={form} tenantId={tid} onChange={(k, v) => setForm((s) => ({ ...s, [k]: v }))} />
            {/* Always in view: long forms (Ozon, Sendit…) scroll above it. */}
            <div style={{ display: 'flex', gap: 8, marginTop: 20, position: 'sticky', bottom: 0, background: 'var(--card)', padding: '12px 0 22px', borderTop: '1px solid var(--border)' }}>
              <button onClick={() => setModal(null)} disabled={!!busy} style={{ ...smallBtn, flex: 1, justifyContent: 'center', padding: 10 }}>{tx("Annuler")}</button>
              <button onClick={submitConnect} disabled={!!busy} style={{ ...addBtn, flex: 2, justifyContent: 'center', padding: 10 }}>
                {busy ? <Loader2 size={15} className="animate-spin" /> : <><Check size={15} /> {tx("Enregistrer")}</>}
              </button>
            </div>
            </>)}
          </div>
        </div>
      )}
      </div>
    </div>
  )
}

function ConnectedSection({ icon: Icon, title, connected, available, single, onAdd, showAdd, onPick, onToggle, onRemove, busy, tenantId, onReload }: {
  tenantId?: string | null
  onReload?: () => void | Promise<void>
  title: string
  connected: IntegrationItem[]
  available: IntegrationItem[]
  single?: boolean
  onAdd: () => void
  showAdd: boolean
  onPick: (i: IntegrationItem) => void
  onToggle: (i: IntegrationItem) => void
  onRemove: (i: IntegrationItem) => void
  busy: string | null
  icon: LucideIcon
}) {
  const canAdd = !single || connected.length === 0
  return (
    <section style={{ marginBottom: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <h2 style={{ ...sectionTitle, display: 'flex', alignItems: 'center', gap: 8 }}><Icon size={17} strokeWidth={1.8} color="var(--text-muted)" />{title}</h2>
        {canAdd && available.length > 0 && (
          <button onClick={onAdd} style={addBtn}><Plus size={15} /> {tx("Ajouter")}</button>
        )}
      </div>

      {connected.length === 0 && !showAdd && (
        <div style={{ ...card, color: 'var(--text-muted)', fontSize: 13.5, textAlign: 'center', padding: 24 }}>
          {tx("Aucune intégration. Cliquez sur « Ajouter ».")}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {connected.map((item) => {
          const disabled = item.connection?.status === 'disabled'
          const failing = item.connection?.status === 'error'
          // Connected, but the carrier refused a parcel for an account reason (e.g. Ameex without pickup address).
          const toFix = !failing && !disabled && item.connection?.problem?.level === 'warning'
          return (
            <div key={item.slug} style={{ ...card, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', opacity: disabled ? 0.6 : 1, ...(failing && { borderColor: 'var(--destructive)' }), ...(toFix && { borderColor: 'var(--warning)' }) }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <BrandLogo id={item.slug} name={item.name} kind={item.category === 'carrier' ? 'carrier' : item.category === 'ecommerce' ? 'ecommerce' : 'other'} size={38} fallbackSrc={item.logo} />
                <div>
                  <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text)' }}>{item.name}</div>
                  <div style={{ fontSize: 12, color: disabled ? 'var(--text-muted)' : failing ? 'var(--destructive)' : toFix ? 'var(--warning)' : '#16a34a', marginTop: 1 }}>
                    {disabled ? tx("Désactivé") : failing ? tx("Erreur de connexion") : toFix ? tx("Connecté · action requise") : item.method === 'api' ? tx("Connecté · API") : tx("Connecté · Manuel")}
                    {item.connection?.isDefault && tx(" · Par défaut")}
                  </div>
                  {failing && !item.connection?.problem && (
                    <div style={{ fontSize: 12, color: 'var(--destructive)', marginTop: 3, maxWidth: 420 }}>
                      <AlertTriangle size={13} strokeWidth={1.8} style={{ verticalAlign: -2, marginInlineEnd: 5 }} />{item.connection?.lastError || tx("Clé refusée par le transporteur")} {tx("— cliquez sur « Modifier » pour mettre à jour la clé.")}
                    </div>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {item.action && !disabled && (
                  <a href={item.action.url} target="_blank" rel="noopener noreferrer"
                    title={tx("Shopify s’ouvre avec le formulaire déjà placé : cliquez sur Enregistrer.")}
                    style={{ ...smallBtn, background: 'var(--brand)', color: '#fff', border: 'none', textDecoration: 'none' }}>
                    {item.action.label}
                  </a>
                )}
                <button onClick={() => onPick(item)} disabled={busy === item.slug} style={smallBtn}><Settings2 size={14} /> {tx("Modifier")}</button>
                <button onClick={() => onToggle(item)} disabled={busy === item.slug} style={smallBtn}><Power size={14} /> {disabled ? tx("Activer") : tx("Désactiver")}</button>
                <button onClick={() => onRemove(item)} disabled={busy === item.slug} style={{ ...smallBtn, color: 'var(--destructive)' }}><X size={14} /></button>
              </div>
              {item.connection?.problem && !disabled && (
                <CarrierProblemNotice problem={item.connection.problem} carrier={item.name} />
              )}
              {item.slug === 'elite' && tenantId && (
                <EliteWebhookCard tenantId={tenantId} url={item.webhookUrl} onChanged={() => onReload?.()} />
              )}
              {(item.slug === 'shopify' || item.slug === 'youcan') && tenantId && !disabled && (
                <StockSyncPanel tenantId={tenantId} provider={item.slug} shopDomain={item.connection?.config?.shopDomain} />
              )}
            </div>
          )
        })}
      </div>

      {showAdd && (
        <div style={{ ...card, marginTop: 10 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 10 }}>{tx("Choisir :")}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {available.map((item) => (
              <button key={item.slug} onClick={() => onPick(item)} style={{ ...smallBtn, padding: '6px 12px 6px 7px' }}>
                <BrandLogo id={item.slug} name={item.name} kind={item.category === 'carrier' ? 'carrier' : 'ecommerce'} size={24} fallbackSrc={item.logo} />{item.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
