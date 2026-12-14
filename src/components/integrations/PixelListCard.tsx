'use client'
// « Meta Pixel » / « TikTok Pixel » — the merchant's pixels on their Sellio store, one per ad account (10 at most).
// Every pixel that is ON loads on the store and gets the same events, with the same event ids (no double count).
// Browser pixel + server API (Meta Conversions API / TikTok Events API) when a token is saved. The token is never
// shown back: only « token enregistré ». Same frame as ShipModeCard.
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Loader2, Pencil, Plus, RotateCw, Send, Trash2 } from 'lucide-react'
import {
  LABEL_MAX, PIXEL_ID_RE, PixelError, addPixel, cleanPixelId, fetchPixels, removePixel, sendPixelTest, updatePixel,
  type PixelList, type PixelPlatform, type PixelTestResult, type SavedPixel,
} from '@/lib/pixels-api'
import { tx, intlLocale } from '@/lib/i18n'

type Field = 'pixelId' | 'accessToken' | 'testEventCode'

/** What differs between the two platforms (all texts are French keys, translated by tx()). */
function texts(p: PixelPlatform) {
  return p === 'meta' ? {
    title: tx("Meta Pixel"),
    intro: tx("Mesurez vos publicités Facebook et Instagram sur votre boutique Sellio : le pixel dans le navigateur et l’API Conversions côté serveur, sans doublons."),
    loadError: tx("Impossible de charger le pixel Meta."),
    idLabel: tx("Identifiant du pixel"), idPlaceholder: '123456789012345', idInvalid: tx("Identifiant du pixel invalide (chiffres uniquement)"),
    tokenLabel: tx("Token d’accès (API Conversions, facultatif)"), tokenPlaceholder: 'EAA…',
    browserOnly: tx("Pixel actif dans le navigateur uniquement. Ajoutez le token d’accès pour envoyer aussi les événements depuis le serveur (API Conversions)."),
    enableHint: tx("PageView, ViewContent, AddToCart, InitiateCheckout et Purchase dans le navigateur. Avec le token, Purchase part aussi du serveur, avec le même identifiant d’événement."),
    testNeedsToken: tx("L’événement test passe par l’API Conversions : enregistrez d’abord le token d’accès."),
    testOk: tx("Meta a reçu l’événement test"), testKo: tx("Meta a refusé l’événement test"),
    testWhere: tx("Vérifiez-le dans le Gestionnaire d’événements → Tester les événements."),
    testCodeNote: tx("À utiliser seulement pendant vos tests : tant qu’un code est enregistré, les événements envoyés par le serveur sont marqués comme tests (Meta demande de le retirer ensuite). Il est supprimé automatiquement 24 h après son enregistrement."),
    saved: tx("Pixel Meta enregistré"),
  } : {
    title: tx("TikTok Pixel"),
    intro: tx("Mesurez vos publicités TikTok sur votre boutique Sellio : le pixel dans le navigateur et l’API Events côté serveur, sans doublons."),
    loadError: tx("Impossible de charger le pixel TikTok."),
    idLabel: tx("Code du pixel TikTok"), idPlaceholder: 'C4ABCDEF1234567890AB', idInvalid: tx("Code du pixel TikTok invalide (lettres et chiffres uniquement)"),
    tokenLabel: tx("Token d’accès (API Events, facultatif)"), tokenPlaceholder: '…',
    browserOnly: tx("Pixel actif dans le navigateur uniquement. Ajoutez le token d’accès pour envoyer aussi les achats depuis le serveur (API Events)."),
    enableHint: tx("Pages vues, ViewContent, AddToCart, InitiateCheckout et Purchase dans le navigateur. Avec le token, Purchase part aussi du serveur, avec le même identifiant d’événement."),
    testNeedsToken: tx("L’événement test passe par l’API Events : enregistrez d’abord le token d’accès."),
    testOk: tx("TikTok a reçu l’événement test"), testKo: tx("TikTok a refusé l’événement test"),
    testWhere: tx("Vérifiez-le dans TikTok Events Manager → Tester les événements."),
    testCodeNote: tx("À utiliser seulement pendant vos tests : tant qu’un code est enregistré, les événements envoyés par le serveur sont marqués comme tests. Il est supprimé automatiquement 24 h après son enregistrement."),
    saved: tx("Pixel TikTok enregistré"),
  }
}

const errMsg = (e: unknown, fallback: string) => (e instanceof Error && e.message ? tx(e.message) : fallback)
const fmt = (iso: string) => new Date(iso).toLocaleString(intlLocale(), { dateStyle: 'medium', timeStyle: 'short' })
const nameOf = (p: SavedPixel, i: number) => p.label || tx("Pixel {0}", [String(i + 1)])

export default function PixelListCard({ tenantId, platform }: { tenantId: string; platform: PixelPlatform }) {
  const t = texts(platform)
  const [data, setData] = useState<PixelList | null>(null)
  const [failed, setFailed] = useState(false)
  // Which form is open: a pixel id (edit), 'new' (add) or none. One at a time.
  const [open, setOpen] = useState<string | null>(null)
  const [formDirty, setFormDirty] = useState(false)
  const [removing, setRemoving] = useState<string | null>(null)
  const [testing, setTesting] = useState<string | null>(null)
  const [result, setResult] = useState<{ pixelId: string; r: PixelTestResult } | null>(null)

  const [attempt, setAttempt] = useState(0)                                  // « Réessayer » loads again
  useEffect(() => {
    let live = true
    fetchPixels(tenantId, platform)
      .then((d) => { if (live) { setData(d); setFailed(false) } })
      .catch(() => { if (live) setFailed(true) })
    return () => { live = false }
  }, [tenantId, platform, attempt])

  /** Opens a form; asks first when the open one has unsaved changes. */
  function openForm(id: string | null) {
    if (formDirty && open !== null && !confirm(tx("Abandonner les modifications non enregistrées ?"))) return
    setOpen(id); setFormDirty(false); setResult(null)
  }

  async function remove(p: SavedPixel, i: number) {
    if (removing) return
    if (!confirm(tx("Supprimer le pixel « {0} » ? Il ne recevra plus aucun événement de votre boutique. Son token sera effacé.", [nameOf(p, i)]))) return
    setRemoving(p.pixelId)
    try {
      setData(await removePixel(tenantId, platform, p.pixelId))
      if (open === p.pixelId) { setOpen(null); setFormDirty(false) }
      if (result?.pixelId === p.pixelId) setResult(null)
      toast.success(tx("Pixel supprimé"))
    } catch (e) { toast.error(errMsg(e, tx("Échec de la suppression"))) }
    finally { setRemoving(null) }
  }

  async function test(p: SavedPixel) {
    if (testing) return
    setTesting(p.pixelId); setResult(null)
    try {
      const r = await sendPixelTest(tenantId, platform, p.pixelId)
      setResult({ pixelId: p.pixelId, r })
      setData(await fetchPixels(tenantId, platform).catch(() => data))       // « dernier test » of that pixel
    } catch (e) { toast.error(errMsg(e, tx("Échec de l'envoi"))) }
    finally { setTesting(null) }
  }

  const note: React.CSSProperties = { fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.45 }
  const pixels = data?.pixels ?? []
  const full = !!data && pixels.length >= data.max

  return (
    <section style={{ marginBottom: 24, background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 12, padding: 20 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>{t.title}</h2>
        {data && pixels.length > 0 && <span style={note}>{tx("{0} sur {1} pixels", [String(pixels.length), String(data.max)])}</span>}
      </div>
      <p style={{ margin: '4px 0 6px', fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.5 }}>{t.intro}</p>
      <p style={{ ...note, margin: '0 0 14px' }}>
        {tx("Plusieurs comptes publicitaires ? Ajoutez un pixel par compte : chaque pixel actif reçoit les mêmes événements, avec les mêmes identifiants, donc aucune commande n’est comptée deux fois.")}
      </p>

      {failed ? (
        <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', fontSize: 13, color: 'var(--destructive)' }}>
          {t.loadError}
          <button onClick={() => { setFailed(false); setAttempt((n) => n + 1) }} style={ghostBtn}><RotateCw size={14} />{tx("Réessayer")}</button>
        </div>
      ) : !data ? (
        <div style={{ height: 120, borderRadius: 10, background: 'var(--brand-tint-soft)' }} aria-busy aria-label={tx("Chargement…")} />
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {pixels.length === 0 && open !== 'new' && (
            <div style={{ padding: '18px 16px', borderRadius: 10, border: '1px dashed var(--border)', textAlign: 'center' }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>{tx("Aucun pixel pour l’instant")}</div>
              <div style={{ ...note, marginTop: 4 }}>{tx("Ajoutez le pixel de votre compte publicitaire pour mesurer les visites et les commandes de votre boutique.")}</div>
            </div>
          )}

          {pixels.map((p, i) => (
            <div key={p.pixelId} style={{ border: `1px solid ${open === p.pixelId ? 'var(--brand)' : 'var(--border)'}`, borderRadius: 10, padding: '12px 14px' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)', overflowWrap: 'anywhere' }}>{nameOf(p, i)}</div>
                  <div dir="ltr" style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 12, color: 'var(--text-muted)', marginTop: 2, textAlign: 'start' }}>{p.pixelId}</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                    <Chip tone={p.enabled ? 'on' : 'off'}>{p.enabled ? tx("Actif") : tx("Désactivé")}</Chip>
                    <Chip>{p.hasToken ? tx("Navigateur + serveur") : tx("Navigateur uniquement")}</Chip>
                    {platform === 'meta' && p.sendConfirmedEvent && <Chip>{tx("Commande confirmée")}</Chip>}
                    {p.testEventCode && <Chip tone="warn">{tx("Code test actif")}</Chip>}
                  </div>
                  {p.lastTestAt && result?.pixelId !== p.pixelId && (
                    <div style={{ fontSize: 12, marginTop: 6, color: p.lastTestOk ? 'var(--text-muted)' : 'var(--destructive)' }}>
                      {p.lastTestOk ? tx("Dernier test réussi : {0}", [fmt(p.lastTestAt)]) : tx("Dernier test échoué : {0}", [fmt(p.lastTestAt)])}
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {p.hasToken && p.testEventCode && open !== p.pixelId && (
                    <button onClick={() => test(p)} disabled={!!testing} style={{ ...ghostBtn, cursor: testing ? 'wait' : 'pointer' }}>
                      {testing === p.pixelId ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}{tx("Envoyer un événement test")}
                    </button>
                  )}
                  {open !== p.pixelId && (
                    <button onClick={() => openForm(p.pixelId)} style={ghostBtn}><Pencil size={14} />{tx("Modifier")}</button>
                  )}
                  <button onClick={() => remove(p, i)} disabled={removing === p.pixelId} aria-label={tx("Supprimer le pixel « {0} »", [nameOf(p, i)])}
                    style={{ ...ghostBtn, color: 'var(--destructive)', cursor: removing === p.pixelId ? 'wait' : 'pointer' }}>
                    {removing === p.pixelId ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}{tx("Supprimer")}
                  </button>
                </div>
              </div>
              {!p.hasToken && p.testEventCode && open !== p.pixelId && <div style={{ ...note, marginTop: 8 }}>{t.testNeedsToken}</div>}
              {result?.pixelId === p.pixelId && <TestResult platform={platform} r={result.r} t={t} />}
              {open === p.pixelId && (
                <PixelForm key={p.pixelId} tenantId={tenantId} platform={platform} saved={p} onDirty={setFormDirty}
                  onCancel={() => { setOpen(null); setFormDirty(false) }}
                  onSaved={(d) => { setData(d); setOpen(null); setFormDirty(false); toast.success(t.saved) }} />
              )}
            </div>
          ))}

          {open === 'new' ? (
            <div style={{ border: '1px solid var(--brand)', borderRadius: 10, padding: '12px 14px' }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>{tx("Nouveau pixel")}</div>
              <PixelForm tenantId={tenantId} platform={platform} saved={null} onDirty={setFormDirty}
                onCancel={() => { setOpen(null); setFormDirty(false) }}
                onSaved={(d) => { setData(d); setOpen(null); setFormDirty(false); toast.success(t.saved) }} />
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <button onClick={() => openForm('new')} disabled={full} style={{ ...primaryBtn, opacity: full ? 0.5 : 1, cursor: full ? 'not-allowed' : 'pointer' }}>
                <Plus size={15} />{pixels.length ? tx("Ajouter un autre pixel") : tx("Ajouter un pixel")}
              </button>
              {full && <span style={note}>{tx("Maximum atteint : {0} pixels. Supprimez-en un pour en ajouter un autre.", [String(data.max)])}</span>}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

// ─── The form (add or edit one pixel) ────────────────────────────────────────────────────────────

function PixelForm({ tenantId, platform, saved, onSaved, onCancel, onDirty }: {
  tenantId: string; platform: PixelPlatform; saved: SavedPixel | null
  onSaved: (d: PixelList) => void; onCancel: () => void; onDirty: (dirty: boolean) => void
}) {
  const t = texts(platform)
  const [label, setLabel] = useState(saved?.label ?? '')
  const [pixelId, setPixelId] = useState(saved?.pixelId ?? '')
  const [token, setToken] = useState('')
  const [testCode, setTestCode] = useState(saved?.testEventCode ?? '')
  const [enabled, setEnabled] = useState(saved ? saved.enabled : true)          // a new pixel is ON by default
  const [confirmedEvent, setConfirmedEvent] = useState(!!saved?.sendConfirmedEvent)
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})
  const [idTouched, setIdTouched] = useState(false)
  const [busy, setBusy] = useState(false)

  const cleanId = cleanPixelId(platform, pixelId)
  const idOk = PIXEL_ID_RE[platform].test(cleanId)
  const tokenReady = !!saved?.hasToken || token.trim() !== ''
  // « Commande confirmée » (Meta) is sent by the server only: never ON without a token.
  const confirmedOn = platform === 'meta' && tokenReady && confirmedEvent
  const dirty = saved
    ? cleanId !== saved.pixelId || label.trim() !== (saved.label ?? '') || token.trim() !== '' || testCode.trim() !== (saved.testEventCode ?? '')
      || enabled !== saved.enabled || (platform === 'meta' && confirmedOn !== !!saved.sendConfirmedEvent)
    : cleanId !== '' || label.trim() !== '' || token.trim() !== '' || testCode.trim() !== ''
  useEffect(() => { onDirty(dirty) }, [dirty, onDirty])
  const idError = errors.pixelId ?? (idTouched && cleanId !== '' && !idOk ? t.idInvalid : undefined)
  const changesId = !!saved && cleanId !== saved.pixelId && idOk
  const testExpiry = saved?.testEventCode && saved.testEventCodeExpiresAt && testCode.trim() === saved.testEventCode ? fmt(saved.testEventCodeExpiresAt) : null
  const uid = `px-${platform}-${saved?.pixelId ?? 'new'}`

  async function save() {
    if (busy || !dirty) return
    if (!idOk) { setIdTouched(true); setErrors({ pixelId: t.idInvalid }); return }
    setErrors({}); setBusy(true)
    const input = {
      pixelId: cleanId, label: label.trim(), accessToken: token.trim() || undefined, testEventCode: testCode.trim(), enabled,
      ...(platform === 'meta' && { sendConfirmedEvent: confirmedOn }),
    }
    try { onSaved(saved ? await updatePixel(tenantId, platform, saved.pixelId, input) : await addPixel(tenantId, platform, input)) }
    catch (e) {
      const msg = errMsg(e, tx("Échec de l'enregistrement"))
      if (e instanceof PixelError && e.field) setErrors({ [e.field]: msg })
      else toast.error(msg)
    } finally { setBusy(false) }
  }

  const input: React.CSSProperties = { height: 36, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', fontSize: 13, width: '100%' }
  const lab: React.CSSProperties = { fontSize: 12, color: 'var(--text-muted)', display: 'grid', gap: 4 }
  const note: React.CSSProperties = { fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.45 }
  const err = (f: Field) => errors[f] && <span id={`${uid}-err-${f}`} style={{ color: 'var(--destructive)', fontSize: 12 }}>{errors[f]}</span>

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save() }} style={{ marginTop: 12 }}>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        <label style={lab}>
          {tx("Nom (facultatif)")}
          <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={LABEL_MAX} autoComplete="off"
            placeholder={tx("Ex. Compte pub 2")} style={input} />
        </label>
        <label style={lab}>
          {t.idLabel}
          <input value={pixelId}
            onChange={(e) => { setPixelId(platform === 'meta' ? e.target.value.replace(/[^\d\s]/g, '') : e.target.value.replace(/[^A-Za-z0-9\s]/g, '').toUpperCase()); setErrors((x) => ({ ...x, pixelId: undefined })) }}
            onBlur={() => setIdTouched(true)} inputMode={platform === 'meta' ? 'numeric' : 'text'} autoCapitalize="characters"
            autoComplete="off" dir="ltr" spellCheck={false} placeholder={t.idPlaceholder} maxLength={40} style={input}
            aria-invalid={!!idError} aria-describedby={idError ? `${uid}-err-pixelId` : undefined} />
          {idError && <span id={`${uid}-err-pixelId`} style={{ color: 'var(--destructive)', fontSize: 12 }}>{idError}</span>}
          {changesId && saved?.hasToken && !token.trim() && <span style={note}>{tx("Le token enregistré suit le nouvel identifiant.")}</span>}
        </label>
        <label style={lab}>
          {t.tokenLabel}
          <input type="password" value={token} onChange={(e) => { setToken(e.target.value); setErrors((x) => ({ ...x, accessToken: undefined })) }}
            autoComplete="new-password" dir="ltr" spellCheck={false} style={input}
            placeholder={saved?.hasToken ? tx("Token enregistré — laissez vide pour le garder") : t.tokenPlaceholder}
            aria-invalid={!!errors.accessToken} aria-describedby={errors.accessToken ? `${uid}-err-accessToken` : undefined} />
          {err('accessToken')}
        </label>
        <label style={lab}>
          {tx("Code d’événement test (facultatif)")}
          <input value={testCode} onChange={(e) => { setTestCode(e.target.value.replace(/\s/g, '')); setErrors((x) => ({ ...x, testEventCode: undefined })) }}
            autoComplete="off" dir="ltr" placeholder="TEST12345" maxLength={40} style={input}
            aria-invalid={!!errors.testEventCode} aria-describedby={[errors.testEventCode && `${uid}-err-testEventCode`, testCode.trim() && `${uid}-test-note`].filter(Boolean).join(' ') || undefined} />
          {err('testEventCode')}
          {testCode.trim() !== '' && (
            <span id={`${uid}-test-note`} style={note}>
              {t.testCodeNote}
              {testExpiry && <><br />{tx("Code test actif jusqu’au {0}", [testExpiry])}</>}
            </span>
          )}
        </label>
      </div>

      <div style={{ display: 'grid', gap: 8, marginTop: 14 }}>
        <Toggle on={enabled} onChange={setEnabled} label={tx("Activer le pixel sur ma boutique")} hint={t.enableHint} />
        {enabled && idOk && !tokenReady && (
          <div role="status" style={{ ...note, padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--brand-tint-soft)', color: 'var(--text)' }}>
            {t.browserOnly}
          </div>
        )}
        {platform === 'meta' && (
          <Toggle on={confirmedOn} onChange={setConfirmedEvent} disabled={!tokenReady} label={tx("Envoyer l’événement « commande confirmée »")}
            hint={tokenReady
              ? tx("Événement personnalisé ConfirmedOrder quand le client confirme sur WhatsApp (commandes de moins de 7 jours).")
              : tx("Nécessite le token d’accès : cet événement est envoyé depuis le serveur (API Conversions).")} />
        )}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
        <button type="button" onClick={() => { if (!dirty || confirm(tx("Abandonner les modifications non enregistrées ?"))) onCancel() }} disabled={busy} style={ghostBtn}>
          {tx("Annuler")}
        </button>
        <button type="submit" disabled={busy || !dirty} style={{ ...primaryBtn, cursor: busy ? 'wait' : 'pointer', opacity: busy || !dirty ? 0.5 : 1 }}>
          {busy && <Loader2 size={15} className="animate-spin" />}{saved ? tx("Enregistrer") : tx("Ajouter le pixel")}
        </button>
      </div>
    </form>
  )
}

function TestResult({ platform, r, t }: { platform: PixelPlatform; r: PixelTestResult; t: ReturnType<typeof texts> }) {
  return (
    <div role="status" style={{ marginTop: 10, padding: '10px 12px', borderRadius: 8, fontSize: 12.5, lineHeight: 1.6,
      border: `1px solid ${r.ok ? 'var(--border)' : 'var(--destructive)'}`, background: r.ok ? 'var(--brand-tint-soft)' : 'transparent', color: 'var(--text)' }}>
      <strong>{r.ok ? t.testOk : t.testKo}</strong>
      <div dir="ltr" style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 12, marginTop: 4, wordBreak: 'break-word', textAlign: 'start' }}>
        HTTP {r.httpStatus ?? '—'}
        {platform === 'meta' && r.eventsReceived != null && <> · events_received: {r.eventsReceived}</>}
        {platform === 'meta' && r.fbtraceId && <> · fbtrace_id: {r.fbtraceId}</>}
        {platform === 'tiktok' && r.code != null && <> · code: {r.code}</>}
        {platform === 'tiktok' && r.requestId && <> · request_id: {r.requestId}</>}
        {r.error && <div>{r.error}</div>}
        {(r.messages ?? []).map((m, i) => <div key={i}>{m}</div>)}
      </div>
      {r.ok && <div style={{ color: 'var(--text-muted)', marginTop: 4 }}>{t.testWhere}</div>}
    </div>
  )
}

function Chip({ children, tone }: { children: React.ReactNode; tone?: 'on' | 'off' | 'warn' }) {
  const color = tone === 'on' ? 'var(--brand)' : tone === 'warn' ? '#b45309' : 'var(--text-muted)'
  return (
    <span style={{ fontSize: 11.5, fontWeight: 600, padding: '2px 8px', borderRadius: 999, border: `1px solid ${tone === 'on' ? 'var(--brand)' : 'var(--border)'}`,
      background: tone === 'on' ? 'var(--brand-tint-soft)' : 'transparent', color }}>{children}</span>
  )
}

const ghostBtn: React.CSSProperties = {
  height: 32, padding: '0 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text)', fontSize: 12.5, fontWeight: 600,
  display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer',
}
const primaryBtn: React.CSSProperties = {
  height: 34, padding: '0 16px', borderRadius: 8, border: 'none', background: 'var(--brand)', color: 'var(--brand-foreground)', fontSize: 13, fontWeight: 600,
  display: 'inline-flex', alignItems: 'center', gap: 6,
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
