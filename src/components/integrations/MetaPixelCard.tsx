'use client'
// « Meta Pixel » — the merchant's pixel on their Sellio store (browser) + the Conversions API (server, same event ids).
// Same frame as ShipModeCard. The token is never shown back: only « token enregistré ». The token is optional:
// without it the pixel runs in the browser only, and the server-only features (ConfirmedOrder, test event) are off.
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Loader2, Send } from 'lucide-react'
import {
  PIXEL_ID_RE, MetaPixelError, fetchMetaPixel, saveMetaPixel, sendMetaTestEvent,
  type MetaPixelSettings, type MetaTestResult,
} from '@/lib/meta-pixel-api'
import { tx, intlLocale } from '@/lib/i18n'

type Field = 'pixelId' | 'accessToken' | 'testEventCode'

export default function MetaPixelCard({ tenantId }: { tenantId: string }) {
  const [saved, setSaved] = useState<MetaPixelSettings | null>(null)
  const [failed, setFailed] = useState(false)
  const [pixelId, setPixelId] = useState('')
  const [token, setToken] = useState('')
  const [testCode, setTestCode] = useState('')
  const [enabled, setEnabled] = useState(false)
  const [confirmedEvent, setConfirmedEvent] = useState(false)
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})
  const [busy, setBusy] = useState(false)
  const [testing, setTesting] = useState(false)
  const [result, setResult] = useState<MetaTestResult | null>(null)
  const [idTouched, setIdTouched] = useState(false)

  function load(s: MetaPixelSettings) {
    setSaved(s); setPixelId(s.pixelId ?? ''); setTestCode(s.testEventCode ?? ''); setEnabled(s.enabled); setConfirmedEvent(s.sendConfirmedEvent); setToken(''); setIdTouched(false)
  }
  useEffect(() => { fetchMetaPixel(tenantId).then(load).catch(() => setFailed(true)) }, [tenantId])

  const cleanId = pixelId.replace(/\s/g, '')
  const idOk = PIXEL_ID_RE.test(cleanId)
  // A token saved, or one typed now: the server-side features (Conversions API) can be used.
  const tokenReady = !!saved?.hasToken || token.trim() !== ''
  // « Commande confirmée » is sent by the server only: never ON without a token.
  const confirmedOn = tokenReady && confirmedEvent
  const dirty = !!saved && (cleanId !== (saved.pixelId ?? '') || token.trim() !== '' || testCode.trim() !== (saved.testEventCode ?? '')
    || enabled !== saved.enabled || confirmedOn !== saved.sendConfirmedEvent)
  const idError = errors.pixelId ?? (idTouched && cleanId !== '' && !idOk ? tx("Identifiant du pixel invalide (chiffres uniquement)") : undefined)

  async function save() {
    if (busy || !dirty) return
    if (!idOk) { setIdTouched(true); setErrors({ pixelId: tx("Identifiant du pixel invalide (chiffres uniquement)") }); return }
    setErrors({}); setBusy(true)
    try {
      load(await saveMetaPixel(tenantId, { pixelId: cleanId, accessToken: token.trim() || undefined, testEventCode: testCode.trim(), enabled, sendConfirmedEvent: confirmedOn }))
      toast.success(tx("Pixel Meta enregistré"))
    } catch (e) {
      const msg = e instanceof Error && e.message ? tx(e.message) : tx("Échec de l'enregistrement")
      if (e instanceof MetaPixelError && e.field) setErrors({ [e.field]: msg })
      else toast.error(msg)
    } finally { setBusy(false) }
  }

  async function test() {
    if (testing) return
    setTesting(true); setResult(null)
    try { setResult(await sendMetaTestEvent(tenantId)) }
    catch (e) { toast.error(e instanceof Error && e.message ? tx(e.message) : tx("Échec de l'envoi")) }
    finally { setTesting(false) }
  }

  const input: React.CSSProperties = { height: 36, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', fontSize: 13, width: '100%' }
  const label: React.CSSProperties = { fontSize: 12, color: 'var(--text-muted)', display: 'grid', gap: 4 }
  const note: React.CSSProperties = { fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.45 }
  const err = (f: Field) => errors[f] && <span id={`mp-err-${f}`} style={{ color: 'var(--destructive)', fontSize: 12 }}>{errors[f]}</span>
  const canTest = !!saved?.pixelId && saved.hasToken && !!saved.testEventCode && !dirty
  const fmt = (iso: string) => new Date(iso).toLocaleString(intlLocale(), { dateStyle: 'medium', timeStyle: 'short' })
  const lastTest = saved?.lastTestAt ? fmt(saved.lastTestAt) : null
  // The saved test code, still in the field: when Meta stops getting it (the API drops it 24 h after it was set).
  const testExpiry = saved?.testEventCode && saved.testEventCodeExpiresAt && testCode.trim() === saved.testEventCode ? fmt(saved.testEventCodeExpiresAt) : null

  return (
    <section style={{ marginBottom: 24, background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 12, padding: 20 }}>
      <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>{tx("Meta Pixel")}</h2>
      <p style={{ margin: '4px 0 14px', fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.5 }}>
        {tx("Mesurez vos publicités Facebook et Instagram sur votre boutique Sellio : le pixel dans le navigateur et l’API Conversions côté serveur, sans doublons.")}
      </p>

      {failed ? (
        <div style={{ fontSize: 13, color: 'var(--destructive)' }}>{tx("Impossible de charger le pixel Meta.")}</div>
      ) : !saved ? (
        <div style={{ height: 160, borderRadius: 10, background: 'var(--brand-tint-soft)' }} aria-busy />
      ) : (
        <>
          <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            <label style={label}>
              {tx("Identifiant du pixel")}
              <input value={pixelId} onChange={(e) => { setPixelId(e.target.value.replace(/[^\d\s]/g, '')); setErrors((x) => ({ ...x, pixelId: undefined })) }}
                onBlur={() => setIdTouched(true)}
                inputMode="numeric" autoComplete="off" dir="ltr" placeholder="123456789012345" maxLength={24} style={input}
                aria-invalid={!!idError} aria-describedby={idError ? 'mp-err-pixelId' : undefined} />
              {idError && <span id="mp-err-pixelId" style={{ color: 'var(--destructive)', fontSize: 12 }}>{idError}</span>}
            </label>
            <label style={label}>
              {tx("Token d’accès (API Conversions, facultatif)")}
              <input type="password" value={token} onChange={(e) => { setToken(e.target.value); setErrors((x) => ({ ...x, accessToken: undefined })) }}
                autoComplete="new-password" dir="ltr" spellCheck={false} style={input}
                placeholder={saved.hasToken ? tx("Token enregistré — laissez vide pour le garder") : 'EAA…'}
                aria-invalid={!!errors.accessToken} aria-describedby={errors.accessToken ? 'mp-err-accessToken' : undefined} />
              {err('accessToken')}
            </label>
            <label style={label}>
              {tx("Code d’événement test (facultatif)")}
              <input value={testCode} onChange={(e) => { setTestCode(e.target.value.replace(/\s/g, '')); setErrors((x) => ({ ...x, testEventCode: undefined })) }}
                autoComplete="off" dir="ltr" placeholder="TEST12345" maxLength={40} style={input}
                aria-invalid={!!errors.testEventCode} aria-describedby={[errors.testEventCode && 'mp-err-testEventCode', testCode.trim() && 'mp-test-note'].filter(Boolean).join(' ') || undefined} />
              {err('testEventCode')}
              {testCode.trim() !== '' && (
                <span id="mp-test-note" style={note}>
                  {tx("À utiliser seulement pendant vos tests : tant qu’un code est enregistré, les événements envoyés par le serveur sont marqués comme tests (Meta demande de le retirer ensuite). Il est supprimé automatiquement 24 h après son enregistrement.")}
                  {testExpiry && <><br />{tx("Code test actif jusqu’au {0}", [testExpiry])}</>}
                </span>
              )}
            </label>
          </div>

          <div style={{ display: 'grid', gap: 8, marginTop: 14 }}>
            <Toggle on={enabled} onChange={setEnabled} label={tx("Activer le pixel sur ma boutique")}
              hint={tx("PageView, ViewContent, AddToCart, InitiateCheckout et Purchase dans le navigateur. Avec le token, Purchase part aussi du serveur, avec le même identifiant d’événement.")} />
            {enabled && idOk && !tokenReady && (
              <div role="status" style={{ ...note, padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--brand-tint-soft)', color: 'var(--text)' }}>
                {tx("Pixel actif dans le navigateur uniquement. Ajoutez le token d’accès pour envoyer aussi les événements depuis le serveur (API Conversions).")}
              </div>
            )}
            <Toggle on={confirmedOn} onChange={setConfirmedEvent} disabled={!tokenReady} label={tx("Envoyer l’événement « commande confirmée »")}
              hint={tokenReady
                ? tx("Événement personnalisé ConfirmedOrder quand le client confirme sur WhatsApp (commandes de moins de 7 jours).")
                : tx("Nécessite le token d’accès : cet événement est envoyé depuis le serveur (API Conversions).")} />
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 16 }}>
            <div style={{ display: 'grid', gap: 4 }}>
            <button onClick={test} disabled={!canTest || testing} aria-describedby={!saved.hasToken ? 'mp-test-needs-token' : undefined}
              title={!canTest ? tx("Enregistrez l’identifiant, le token et un code d’événement test d’abord") : undefined} style={{
              height: 34, padding: '0 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', fontSize: 13, fontWeight: 600,
              display: 'inline-flex', alignItems: 'center', gap: 6, cursor: !canTest ? 'not-allowed' : testing ? 'wait' : 'pointer', opacity: !canTest ? 0.5 : 1,
            }}>
              {testing ? <Loader2 size={15} className="animate-spin" /> : <Send size={14} />}{tx("Envoyer un événement test")}
            </button>
            {!saved.hasToken && <span id="mp-test-needs-token" style={note}>{tx("L’événement test passe par l’API Conversions : enregistrez d’abord le token d’accès.")}</span>}
            </div>
            <button onClick={save} disabled={busy || !dirty} style={{
              height: 34, padding: '0 16px', borderRadius: 8, border: 'none', background: 'var(--brand)', color: 'var(--brand-foreground)', fontSize: 13, fontWeight: 600,
              display: 'inline-flex', alignItems: 'center', gap: 6, cursor: busy ? 'wait' : 'pointer', opacity: busy || !dirty ? 0.5 : 1,
            }}>
              {busy && <Loader2 size={15} className="animate-spin" />}{tx("Enregistrer")}
            </button>
          </div>

          {result ? (
            <div role="status" style={{ marginTop: 14, padding: '10px 12px', borderRadius: 8, fontSize: 12.5, lineHeight: 1.6,
              border: `1px solid ${result.ok ? 'var(--border)' : 'var(--destructive)'}`, background: result.ok ? 'var(--brand-tint-soft)' : 'transparent', color: 'var(--text)' }}>
              <strong>{result.ok ? tx("Meta a reçu l’événement test") : tx("Meta a refusé l’événement test")}</strong>
              <div dir="ltr" style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 12, marginTop: 4, wordBreak: 'break-word' }}>
                HTTP {result.httpStatus ?? '—'}
                {result.eventsReceived !== null && <> · events_received: {result.eventsReceived}</>}
                {result.fbtraceId && <> · fbtrace_id: {result.fbtraceId}</>}
                {result.error && <div>{result.error}</div>}
                {result.messages.map((m, i) => <div key={i}>{m}</div>)}
              </div>
              {result.ok && <div style={{ color: 'var(--text-muted)', marginTop: 4 }}>{tx("Vérifiez-le dans le Gestionnaire d’événements → Tester les événements.")}</div>}
            </div>
          ) : lastTest && (
            <div style={{ marginTop: 12, fontSize: 12, color: saved.lastTestOk ? 'var(--text-muted)' : 'var(--destructive)' }}>
              {saved.lastTestOk ? tx("Dernier test réussi : {0}", [lastTest]) : tx("Dernier test échoué : {0}", [lastTest])}
            </div>
          )}
        </>
      )}
    </section>
  )
}

function Toggle({ on, onChange, label, hint, disabled = false }: { on: boolean; onChange: (v: boolean) => void; label: string; hint: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => { if (!disabled) onChange(!on) }} style={{
      display: 'flex', alignItems: 'flex-start', gap: 12, textAlign: 'start', padding: '12px 14px', borderRadius: 10, cursor: disabled ? 'not-allowed' : 'pointer',
      border: `1px solid ${on ? 'var(--brand)' : 'var(--border)'}`, background: on ? 'var(--brand-tint-soft)' : 'var(--card)', transition: 'all 150ms ease',
      opacity: disabled ? 0.6 : 1,
    }}>
      <span aria-hidden style={{ width: 34, height: 20, borderRadius: 999, flexShrink: 0, marginTop: 1, position: 'relative', background: on ? 'var(--brand)' : 'var(--border)', transition: 'background 150ms ease' }}>
        <span style={{ position: 'absolute', top: 2, insetInlineStart: on ? 16 : 2, width: 16, height: 16, borderRadius: '50%', background: '#fff', transition: 'inset-inline-start 150ms ease' }} />
      </span>
      <span>
        <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: on ? 'var(--brand)' : 'var(--text)' }}>{label}</span>
        <span style={{ display: 'block', fontSize: 12, color: 'var(--text-muted)', marginTop: 2, lineHeight: 1.45 }}>{hint}</span>
      </span>
    </button>
  )
}
