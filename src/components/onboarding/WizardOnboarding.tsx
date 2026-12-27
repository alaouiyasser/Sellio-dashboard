'use client'
import { authFetch } from '@/lib/api-fetch'
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase'
import { fetchIntegrations, connectIntegration, updateIntegration, initialFormValues, missingFields, type IntegrationItem } from '@/lib/integrations-api'
import IntegrationFields from '@/components/integrations/IntegrationFields'
import { toast } from 'sonner'
import { fetchWaMode, type WaMode } from '@/lib/whatsapp-mode'
import OfficialNumberCard from '@/components/OfficialNumberCard'
import { Truck, Phone, Smartphone, QrCode, Info, Check, ArrowLeft, ArrowRight } from 'lucide-react'

import { tx } from '@/lib/i18n'
const API = typeof window !== 'undefined' && window.location.hostname !== 'localhost' ? '' : 'http://localhost:3001'

const card: React.CSSProperties = {
  background: 'var(--card)', border: '1px solid var(--border)',
  borderRadius: 16, padding: 32, maxWidth: 560, margin: '0 auto',
}
const input: React.CSSProperties = {
  width: '100%', padding: '12px 14px', borderRadius: 10,
  border: '1px solid var(--border)', background: 'var(--bg)',
  color: 'var(--text)', fontSize: 14, outline: 'none',
  boxSizing: 'border-box' as const, marginBottom: 12,
}
const pill = (active: boolean): React.CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', gap: 8,
  padding: '10px 20px', borderRadius: 10, cursor: 'pointer', fontSize: 14, fontWeight: 600,
  border: `2px solid ${active ? 'var(--brand)' : 'var(--border)'}`,
  background: active ? 'color-mix(in srgb, var(--brand) 10%, transparent)' : 'transparent',
  color: active ? 'var(--brand)' : 'var(--text-muted)',
})
const nextBtn = (on: boolean): React.CSSProperties => ({
  flex: 2, padding: 13, borderRadius: 12, border: 'none', fontSize: 14,
  fontWeight: 600, cursor: on ? 'pointer' : 'not-allowed',
  background: on ? 'var(--brand)' : 'var(--border)', color: '#fff',
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
})
const backBtn: React.CSSProperties = {
  flex: 1, padding: 13, borderRadius: 12, fontSize: 14, cursor: 'pointer',
  border: '1px solid var(--border)', background: 'transparent', color: 'var(--text-muted)',
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
}
const h2: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 9, fontSize: 18, fontWeight: 700, color: 'var(--text)', marginBottom: 6 }

/**
 * First setup on /livraison: the delivery company, then WhatsApp.
 * The questions about the merchant (how he heard of Sellio, city, products, volume) and the website steps were removed
 * on 27 Dec 2026 (founder): the sign-up already asks enough, and a website is connected straight from « Sites ».
 */
interface Props { tenantId: string; onComplete: () => void }

export default function WizardOnboarding({ tenantId, onComplete }: Props) {
  const [step, setStep] = useState<'carrier' | 'whatsapp' | 'qr'>('carrier')

  const [deliveryProvider, setDeliveryProvider] = useState<string | null>(null)
  const [carrierForm, setCarrierForm] = useState<Record<string, string>>({})
  // The carrier goes through the integrations hub: same fields, same credential check, and it shows up in Livraison.
  const [catalog, setCatalog] = useState<IntegrationItem[]>([])
  useEffect(() => { fetchIntegrations(tenantId).then(setCatalog).catch(() => {}) }, [tenantId])
  const carriers = catalog.filter((i) => i.category === 'carrier' && i.status !== 'coming_soon')

  const [waPhone, setWaPhone] = useState('')
  const [waAge, setWaAge] = useState<string | null>(null)
  const [waLimit, setWaLimit] = useState(300)
  // Alerts go to the number verified at signup (it is also the login number, so it is not edited here).
  const [alertPhone, setAlertPhone] = useState<string | null>(null)
  useEffect(() => {
    createClient().from('tenants').select('owner_phone').eq('id', tenantId).maybeSingle()
      .then(({ data }) => setAlertPhone((data as any)?.owner_phone ?? null))
  }, [tenantId])

  const [qrCode, setQrCode] = useState<string | null>(null)
  const [waMode, setWaMode] = useState<WaMode | null>(null)
  useEffect(() => { fetchWaMode().then(setWaMode) }, [])

  async function finishCloud() {
    setLoading(true)
    try {
      await finishOnboarding()
    } finally { setLoading(false) }
  }
  const [loading, setLoading] = useState(false)

  const AGES = [
    { v: 'new',         label: tx("Nouveau (< 1 semaine)"),  limit: 30  },
    { v: '1_2_weeks',   label: tx("1-2 semaines"),           limit: 80  },
    { v: '2_4_weeks',   label: tx("2-4 semaines"),           limit: 150 },
    { v: 'established', label: tx("Etabli (+ 1 mois)"),      limit: 300 },
  ]

  function validatePhone(phone: string): boolean { return /^\+[1-9]\d{7,14}$/.test(phone.trim()) }

  async function handleSaveDelivery() {
    if (!deliveryProvider) return
    const carrier = carriers.find((c) => c.slug === deliveryProvider)
    if (carrier) {
      const missing = missingFields(carrier, carrierForm)
      if (missing.length) { toast.error(tx("Champs requis : {0}", [missing.map((f) => f.label).join(', ')])); return }
    }
    setLoading(true)
    try {
      // The carrier is connected in the Integrations hub (single source of truth):
      // credentials are checked by the API and orders can be shipped automatically.
      if (carrier) {
        await connectIntegration(tenantId, carrier.slug, carrier.method === 'api' ? carrierForm : {})
        await updateIntegration(tenantId, carrier.slug, { isDefault: true }).catch(() => {})
      }
      const supabase = createClient()
      await supabase.from('tenants').update({ delivery_provider: deliveryProvider }).eq('id', tenantId)
      toast.success(tx("Livraison configurée"))
      setStep('whatsapp')
    } catch (e: any) { toast.error(tx(e.message)) } finally { setLoading(false) }
  }

  async function finishOnboarding() {
    try {
      const supabase = createClient()
      await supabase.from('tenants').update({ onboarding_completed: true }).eq('id', tenantId)
    } catch {}
    onComplete()
  }

  async function handleWhatsApp() {
    if (!waPhone || !waAge) return
    if (!validatePhone(waPhone)) { toast.error(tx("Format invalide - ex: +212776168329")); return }
    setLoading(true)
    try {
      const supabase = createClient()
      const res = await authFetch(`${API}/api/whatsapp/${tenantId}/instance/create`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone_number: waPhone, daily_limit: waLimit, number_age: waAge }),
      })
      const data = await res.json()
      if (data.ok && data.qrcode?.base64) { setQrCode(data.qrcode.base64); setStep('qr') }
      else if (data.ok) { toast.success(tx("WhatsApp connecté")); finishOnboarding() }
      else { toast.error(data.error ?? 'Erreur WhatsApp') }
    } catch (e: any) { toast.error(e.message) } finally { setLoading(false) }
  }

  const TOTAL = 2
  // Filled segments of the progress bar.
  const progress = step === 'carrier' ? 1 : 2

  if (step === 'qr' && qrCode) return (
    <div style={card}>
      <div style={{ textAlign: 'center', marginBottom: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}><Smartphone size={32} strokeWidth={1.8} color="var(--brand)" /></div>
        <h2 style={{ fontSize: 20, fontWeight: 700, color: 'var(--text)', margin: 0 }}>{tx("Scannez le QR Code")}</h2>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 8 }}>{tx("Ouvrez WhatsApp - Appareils Lies - Scanner")}</p>
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 24 }}>
        <div style={{ padding: 12, background: '#fff', borderRadius: 12 }}>
          <img src={qrCode} alt={tx("QR")} width={200} height={200} />
        </div>
      </div>
      <button onClick={finishOnboarding} style={{
        width: '100%', padding: 13, borderRadius: 12, background: '#25D366',
        color: '#fff', border: 'none', fontSize: 15, fontWeight: 700, cursor: 'pointer',
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
      }}>
        <Check size={17} strokeWidth={2.6} /> {tx("J'ai scanne, continuer")}
      </button>
    </div>
  )

  return (
    <div style={card}>
      <div style={{ display: 'flex', gap: 6, marginBottom: 28 }}>
        {Array.from({ length: TOTAL }).map((_, i) => (
          <div key={i} style={{ flex: 1, height: 4, borderRadius: 4, background: i < progress ? 'var(--brand)' : 'var(--border)', transition: 'background 0.3s' }} />
        ))}
      </div>

      {step === 'carrier' && (
        <div>
          <div style={{ fontSize: 13, color: 'var(--brand)', fontWeight: 600, marginBottom: 6 }}>{tx("ÉTAPE 1 /")} {TOTAL}</div>
          <h2 style={h2}><Truck size={20} strokeWidth={2.2} color="var(--brand)" /> {tx("Société de livraison")}</h2>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 20 }}>{tx("Choisissez votre partenaire de livraison")}</p>
          <select
            data-guide="connect-carrier"
            value={deliveryProvider ?? ''}
            onChange={(e) => {
              const slug = e.target.value || null
              setDeliveryProvider(slug)
              const c = carriers.find((x) => x.slug === slug)
              setCarrierForm(c ? initialFormValues(c) : {})
            }}
            style={{ ...input, cursor: 'pointer' }}
          >
            <option value="">{tx("— Choisir un transporteur —")}</option>
            <optgroup label={tx("API (synchronisation automatique)")}>
              {carriers.filter((c) => c.method === 'api').map((c) => (
                <option key={c.slug} value={c.slug}>{c.name}{c.country && c.country !== 'MA' ? ` (${c.country})` : ''}</option>
              ))}
            </optgroup>
            <optgroup label={tx("Manuel (export / import Excel)")}>
              {carriers.filter((c) => c.method !== 'api').map((c) => (
                <option key={c.slug} value={c.slug}>{c.name}</option>
              ))}
            </optgroup>
          </select>
          {deliveryProvider && carriers.find((c) => c.slug === deliveryProvider)?.method !== 'api' && (
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7, fontSize: 12, color: 'var(--text-muted)', padding: '10px 12px', borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--border)', marginBottom: 12 }}>
              <Info size={14} strokeWidth={2.2} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{tx("Vous exporterez vos commandes en Excel, votre transporteur remplira les statuts, puis vous importerez le fichier. Idéal pour les transporteurs marocains sans API.")}</span>
            </div>
          )}

          {(() => {
            const c = carriers.find((x) => x.slug === deliveryProvider)
            if (!c || c.method !== 'api' || c.fields.length === 0) return null
            return (
              <div style={{ marginBottom: 12 }}>
                <IntegrationFields item={c} form={carrierForm} tenantId={tenantId} onChange={(k, v) => setCarrierForm((f) => ({ ...f, [k]: v }))} />
              </div>
            )
          })()}

          <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
            <button onClick={handleSaveDelivery} disabled={loading || !deliveryProvider} style={nextBtn(!!deliveryProvider && !loading)}>
              {loading ? tx("Enregistrement...") : <>{tx("Suivant")} <ArrowRight size={15} /></>}
            </button>
          </div>
        </div>
      )}

      {step === 'whatsapp' && waMode?.provider === 'cloud' && (
        <div>
          <div style={{ fontSize: 13, color: 'var(--brand)', fontWeight: 600, marginBottom: 6 }}>{tx("ÉTAPE 2 /")} {TOTAL}</div>
          <h2 style={h2}><Smartphone size={20} strokeWidth={2.2} color="var(--brand)" /> {tx("WhatsApp")}</h2>
          <div style={{ margin: '12px 0 16px' }}><OfficialNumberCard displayNumber={waMode.displayNumber} /></div>
          {alertPhone && (
            <p style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, color: 'var(--text-muted)', margin: '0 0 20px' }}>
              <Phone size={14} strokeWidth={2.2} /> {tx("Vos alertes de commandes arrivent sur votre numero")} {alertPhone}.
            </p>
          )}
          <div style={{ display: 'flex', gap: 10 }}>
            <button onClick={() => setStep('carrier')} style={backBtn}><ArrowLeft size={15} /> {tx("Retour")}</button>
            <button onClick={finishCloud} disabled={loading} style={nextBtn(!loading)}>
              {loading ? tx("Finalisation...") : <>{tx("Terminer")} <Check size={15} /></>}
            </button>
          </div>
        </div>
      )}

      {step === 'whatsapp' && waMode?.provider !== 'cloud' && (
        <div>
          <div style={{ fontSize: 13, color: 'var(--brand)', fontWeight: 600, marginBottom: 6 }}>{tx("ÉTAPE 2 /")} {TOTAL}</div>
          <h2 style={h2}><Smartphone size={20} strokeWidth={2.2} color="var(--brand)" /> {tx("Connexion WhatsApp")}</h2>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 16 }}>{tx("Numero WhatsApp dedie a votre boutique")}</p>

          <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx("Numero WhatsApp")}</label>
          <input value={waPhone} onChange={e => setWaPhone(e.target.value)} placeholder='+212600000000' style={input} />

          <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 8 }}>{tx("Anciennete du numero")}</label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
            {AGES.map(a => (
              <button key={a.v} onClick={() => { setWaAge(a.v); setWaLimit(a.limit) }} style={{ ...pill(waAge === a.v), display: 'block', textAlign: 'left' as const }}>
                {tx(a.label)}
                <span style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginTop: 2 }}>{tx("Limite:")} {a.limit} {tx("msg/jour")}</span>
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <button onClick={() => setStep('carrier')} style={backBtn}><ArrowLeft size={15} /> {tx("Retour")}</button>
            <button onClick={handleWhatsApp} disabled={loading || !waPhone || !waAge} style={{ ...nextBtn(!!waPhone && !!waAge && !loading), background: waPhone && waAge && !loading ? '#25D366' : 'var(--border)' }}>
              {loading ? tx("Connexion...") : <><QrCode size={16} strokeWidth={2.2} /> {tx("Scanner QR")}</>}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
