'use client'
// Paramètres → Mon compte: who is signed in (login, how he logs in, since when), his contact details (name,
// WhatsApp, contact email, city) and his password (change it, or create one for a Google account).
//
// Writes: name, city and WhatsApp go straight to his own tenant row (RLS « update own »; the database trigger
// tenants_guard_client_update protects the other columns and un-verifies a changed number). The contact email
// goes through the API (POST /api/onboarding/profile: format + not used by another account).
// The password is changed on a SEPARATE session (detachedClient) opened by his current password or by a code
// sent to his email: the session of the dashboard is never touched, and Supabase's « secure password change »
// is satisfied because that session is brand new.
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Loader2, Mail, Phone, KeyRound, ShieldCheck, Check, MessageCircle, UserRound, MapPin, AtSign } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { sessionUser } from '@/lib/session-user'
import { tx, intlLocale } from '@/lib/i18n'
import { gateApi } from '@/lib/onboarding-gate-api'
import { accountKind, accountLabel, displayIdentifier, safeAvatar, type AccountKind } from '@/lib/accounts'
import { formatPhone, isEmail, normalizePhone, passwordErrorMessage, passwordProblem, passwordStrength } from '@/lib/account-profile'
import { detachedClient, rememberActiveAccount } from '@/lib/account-switch'
import { supportWhatsapp } from '@/lib/support-whatsapp'
import { Avatar } from '@/components/layout/AccountMenu'

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '10px 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)',
  color: 'var(--text)', fontSize: 13, outline: 'none', boxSizing: 'border-box',
}
const labelStyle: React.CSSProperties = { fontSize: 12, color: 'var(--text-muted)', marginBottom: 6, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 6 }
const hintStyle: React.CSSProperties = { fontSize: 11.5, color: 'var(--text-tertiary)', marginTop: 5, lineHeight: 1.5 }
const sectionTitle: React.CSSProperties = { fontSize: 14, fontWeight: 700, color: 'var(--text)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }
const primary = (disabled: boolean): React.CSSProperties => ({
  padding: '10px 20px', borderRadius: 10, background: 'var(--brand)', color: '#fff', border: 'none', fontSize: 13.5, fontWeight: 600,
  cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.6 : 1, display: 'inline-flex', alignItems: 'center', gap: 8,
})
const ghost: React.CSSProperties = { padding: 0, border: 'none', background: 'transparent', color: 'var(--brand)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }

type Profile = { owner_name: string; owner_phone: string; email: string; city: string }
type Me = { id: string; email: string; kind: AccountKind; label: string; shop: string; avatarUrl: string | null; createdAt: string | null; lastSignInAt: string | null; google: boolean }

export default function AccountTab() {
  const supabase = createClient()
  const [me, setMe] = useState<Me | null>(null)
  const [saved, setSaved] = useState<Profile>({ owner_name: '', owner_phone: '', email: '', city: '' })
  const [form, setForm] = useState<Profile>(saved)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let alive = true
    ;(async () => {
      // getUser (network): fresh providers after a password was just created.
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || !alive) { setLoading(false); return }
      const { data: t } = await supabase.from('tenants').select('owner_name, owner_phone, email, city, company_name, name, created_at').eq('id', user.id).maybeSingle()
      if (!alive) return
      const providers = Array.isArray(user.app_metadata?.providers) ? (user.app_metadata.providers as string[]) : []
      const shop = String(t?.company_name || t?.name || '').trim()
      setMe({
        id: user.id, email: String(user.email ?? ''), kind: accountKind(user), label: accountLabel(user, shop, t?.owner_name), shop,
        avatarUrl: safeAvatar(user.user_metadata?.avatar_url ?? user.user_metadata?.picture),
        createdAt: t?.created_at ?? user.created_at ?? null, lastSignInAt: user.last_sign_in_at ?? null,
        google: providers.includes('google'),
      })
      const p = { owner_name: String(t?.owner_name ?? ''), owner_phone: formatPhone(t?.owner_phone), email: String(t?.email ?? ''), city: String(t?.city ?? '') }
      setSaved(p); setForm(p)
      setLoading(false)
    })().catch(() => setLoading(false))
    return () => { alive = false }
  }, [])

  const dirty = (Object.keys(form) as (keyof Profile)[]).some((k) => form[k].trim() !== saved[k].trim())

  async function save() {
    if (!me || saving) return
    const name = form.owner_name.trim().replace(/\s+/g, ' ')
    const city = form.city.trim().replace(/\s+/g, ' ')
    const phoneChanged = form.owner_phone.trim() !== saved.owner_phone.trim()
    const emailChanged = form.email.trim().toLowerCase() !== saved.email.trim().toLowerCase()
    const phone = phoneChanged ? normalizePhone(form.owner_phone) : null
    if (name.length > 80) { toast.error(tx('Nom : 80 caractères maximum')); return }
    if (phoneChanged && !phone) { toast.error(tx('Numéro WhatsApp invalide : 06 ou 07 suivi de 8 chiffres')); return }
    if (emailChanged && !isEmail(form.email)) { toast.error(tx('Email invalide')); return }
    setSaving(true)
    try {
      const patch: Record<string, string | null> = {}
      if (name !== saved.owner_name.trim()) patch.owner_name = name || null
      if (city !== saved.city.trim()) patch.city = city || null
      if (phone) patch.owner_phone = phone
      if (Object.keys(patch).length) {
        const { error } = await supabase.from('tenants').update(patch).eq('id', me.id)
        if (error) throw new Error(tx('Erreur de sauvegarde'))
      }
      if (emailChanged) {
        try { await gateApi.saveProfile({ email: form.email.trim() }) }
        catch (e) { throw new Error(tx((e as Error).message || 'Erreur de sauvegarde')) }
      }
      const next = { owner_name: name, city, owner_phone: phone ? formatPhone(phone) : saved.owner_phone, email: emailChanged ? form.email.trim().toLowerCase() : saved.email }
      setSaved(next); setForm(next)
      setMe((m) => (m ? { ...m, label: m.shop || name || m.label } : m))
      // The account menu shows the new name.
      try { const { data: { user } } = await sessionUser(supabase); if (user) rememberActiveAccount(user, me.shop, name) } catch { /* ignore */ }
      toast.success(tx('Coordonnées enregistrées'))
    } catch (e) {
      toast.error((e as Error).message || tx('Erreur de sauvegarde'))
    } finally {
      setSaving(false)
    }
  }

  if (loading) return (
    <div style={{ color: 'var(--text-muted)', fontSize: 13, padding: 8, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <Loader2 size={15} className="animate-spin" /> {tx('Chargement...')}
    </div>
  )
  if (!me) return <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>{tx('Non authentifié')}</div>

  const since = me.createdAt ? new Date(me.createdAt).toLocaleDateString(intlLocale(), { day: 'numeric', month: 'long', year: 'numeric' }) : null
  const methods: string[] = []
  if (me.kind === 'phone') methods.push(tx('Téléphone et mot de passe'))
  else {
    if (me.google) methods.push(tx('Google'))
    if (me.kind === 'password') methods.push(tx('Email et mot de passe'))
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
      {/* Who is signed in */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <Avatar label={me.label} url={me.avatarUrl} size={60} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{me.label}</div>
          <div dir="ltr" style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2, textAlign: 'start' }}>{displayIdentifier(me.email)}</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
            {methods.map((m) => (
              <span key={m} style={{ fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 'var(--radius-pill)', background: 'var(--brand-tint)', color: 'var(--brand)' }}>{m}</span>
            ))}
            {since && <span style={{ fontSize: 11, padding: '3px 9px', borderRadius: 'var(--radius-pill)', background: 'var(--separator)', color: 'var(--text-muted)' }}>{tx('Membre depuis le {0}', [since])}</span>}
          </div>
        </div>
      </div>

      {/* Contact details */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <h3 style={sectionTitle}><UserRound size={16} strokeWidth={2} color="var(--brand)" /> {tx('Coordonnées')}</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
          <div>
            <label style={labelStyle} htmlFor="acc-name"><UserRound size={13} /> {tx('Nom complet')}</label>
            <input id="acc-name" style={inputStyle} value={form.owner_name} maxLength={80} autoComplete="name"
              placeholder={tx('Ex : Yassine El Amrani')} onChange={(e) => setForm((f) => ({ ...f, owner_name: e.target.value }))} />
          </div>
          <div>
            <label style={labelStyle} htmlFor="acc-city"><MapPin size={13} /> {tx('Ville')}</label>
            <input id="acc-city" style={inputStyle} value={form.city} maxLength={60} autoComplete="address-level2"
              placeholder={tx('Ex : Casablanca')} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
          </div>
          <div>
            <label style={labelStyle} htmlFor="acc-phone"><Phone size={13} /> {tx('Numéro WhatsApp')}</label>
            <input id="acc-phone" dir="ltr" style={{ ...inputStyle, textAlign: 'start' }} value={form.owner_phone} inputMode="tel" autoComplete="tel"
              placeholder="06 12 34 56 78" onChange={(e) => setForm((f) => ({ ...f, owner_phone: e.target.value }))} />
            <div style={hintStyle}>{tx('Sellio vous joint et vous alerte sur ce numéro.')}</div>
          </div>
          <div>
            <label style={labelStyle} htmlFor="acc-email"><AtSign size={13} /> {tx('Email de contact')}</label>
            <input id="acc-email" dir="ltr" type="email" style={{ ...inputStyle, textAlign: 'start' }} value={form.email} autoComplete="email"
              placeholder="vous@exemple.com" onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
            <div style={hintStyle}>{tx('Factures et messages de Sellio. Votre identifiant de connexion ne change pas.')}</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button onClick={save} disabled={!dirty || saving} style={primary(!dirty || saving)}>
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} strokeWidth={2.4} />} {tx('Enregistrer')}
          </button>
          {dirty && !saving && <button type="button" style={{ ...ghost, color: 'var(--text-muted)' }} onClick={() => setForm(saved)}>{tx('Annuler')}</button>}
        </div>
      </section>

      <div style={{ height: 1, background: 'var(--separator)' }} />

      <PasswordSection me={me} />
    </div>
  )
}

// ─── Password ────────────────────────────────────────────────────────────────

function Strength({ pw }: { pw: string }) {
  if (!pw) return null
  const s = passwordStrength(pw)
  const labels = [tx('Trop court'), tx('Faible'), tx('Correct'), tx('Solide')]
  const colors = ['var(--destructive)', 'var(--status-pending-fg, #d97706)', 'var(--brand)', 'var(--success)']
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }} aria-live="polite">
      <div style={{ display: 'flex', gap: 4, flex: 1 }}>
        {[1, 2, 3].map((i) => <span key={i} style={{ height: 4, flex: 1, borderRadius: 4, background: s >= i ? colors[s] : 'var(--separator)', transition: 'background var(--ease)' }} />)}
      </div>
      <span style={{ fontSize: 11, color: colors[s], fontWeight: 600, minWidth: 60, textAlign: 'end' }}>{labels[s]}</span>
    </div>
  )
}

function PwInput({ id, value, onChange, placeholder, autoComplete }: { id: string; value: string; onChange: (v: string) => void; placeholder: string; autoComplete: string }) {
  const [show, setShow] = useState(false)
  return (
    <div style={{ position: 'relative' }}>
      <input id={id} type={show ? 'text' : 'password'} dir="ltr" value={value} autoComplete={autoComplete} placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)} style={{ ...inputStyle, paddingInlineEnd: 70, textAlign: 'start' }} />
      <button type="button" onClick={() => setShow((s) => !s)} style={{ ...ghost, position: 'absolute', insetInlineEnd: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 11.5, color: 'var(--text-muted)' }}>
        {show ? tx('Masquer') : tx('Afficher')}
      </button>
    </div>
  )
}

function PasswordSection({ me }: { me: Me }) {
  const hasPw = me.kind !== 'google'
  const canMail = me.kind !== 'phone'   // phone accounts log in with an internal address that receives no mail
  // current = « mot de passe actuel »; code = a code sent to the login email (Google accounts, or forgotten password).
  const [mode, setMode] = useState<'idle' | 'current' | 'code'>('idle')
  const [current, setCurrent] = useState('')
  const [code, setCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [others, setOthers] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [support, setSupport] = useState<string | null>(null)

  useEffect(() => { if (!canMail) supportWhatsapp().then(setSupport).catch(() => {}) }, [canMail])
  useEffect(() => {
    if (cooldown <= 0) return
    const t = setInterval(() => setCooldown((c) => (c <= 1 ? 0 : c - 1)), 1000)
    return () => clearInterval(t)
  }, [cooldown])

  function reset(m: typeof mode) { setMode(m); setCurrent(''); setCode(''); setCodeSent(false); setNext(''); setConfirm(''); setOthers(false) }

  async function sendCode() {
    if (busy || cooldown > 0) return
    setBusy(true)
    try {
      const { error } = await detachedClient().auth.signInWithOtp({ email: me.email, options: { shouldCreateUser: false } })
      if (error) { toast.error(tx(passwordErrorMessage(error))); return }
      setCodeSent(true); setCooldown(60)
      toast.success(tx('Code envoyé à {0}', [me.email]))
    } catch { toast.error(tx('Erreur, réessayez')) } finally { setBusy(false) }
  }

  async function submit() {
    if (busy) return
    const problem = passwordProblem(next, confirm, mode === 'current' ? current : undefined)
    if (mode === 'current' && !current) { toast.error(tx('Entrez votre mot de passe actuel')); return }
    if (mode === 'code' && !/^\d{6,10}$/.test(code.trim())) { toast.error(tx('Entrez le code reçu par email')); return }
    if (problem) { toast.error(tx(problem)); return }
    setBusy(true)
    const c = detachedClient()
    try {
      // A separate, brand-new session proves it is him: by his current password, or by the code sent to his email.
      const { error: authErr } = mode === 'current'
        ? await c.auth.signInWithPassword({ email: me.email, password: current })
        : await c.auth.verifyOtp({ email: me.email, token: code.trim(), type: 'email' })
      if (authErr) { toast.error(tx(mode === 'current' ? 'Mot de passe actuel incorrect' : 'Code incorrect ou expiré')); return }
      const { error } = await c.auth.updateUser({ password: next })
      if (error) { toast.error(tx(passwordErrorMessage(error))); return }
      // Other phones and computers of this account (never this one): only when he asks.
      if (others) await createClient().auth.signOut({ scope: 'others' }).catch(() => null)
      toast.success(hasPw ? tx('Mot de passe modifié') : tx('Mot de passe créé'))
      setDone(true); reset('idle')
    } catch { toast.error(tx('Erreur, réessayez')) } finally {
      await c.auth.signOut({ scope: 'local' }).catch(() => null)   // the separate session ends here
      setBusy(false)
    }
  }

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h3 style={sectionTitle}><KeyRound size={16} strokeWidth={2} color="var(--brand)" /> {tx('Mot de passe')}</h3>

      {mode === 'idle' && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', padding: 14, borderRadius: 12, border: '1px solid var(--border)' }}>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.55, flex: 1, minWidth: 220 }}>
            {hasPw || done
              ? <>{done && <Check size={14} color="var(--success)" strokeWidth={2.6} style={{ verticalAlign: '-2px', marginInlineEnd: 6 }} />}{tx('Vous pouvez vous connecter avec votre {0} et votre mot de passe.', [me.kind === 'phone' ? tx('numéro') : tx('email')])}</>
              : tx('Vous vous connectez avec Google. Créez un mot de passe pour pouvoir aussi vous connecter avec votre email.')}
          </div>
          <button onClick={() => reset(hasPw || done ? 'current' : 'code')} style={primary(false)}>
            <KeyRound size={15} /> {hasPw || done ? tx('Changer le mot de passe') : tx('Créer un mot de passe')}
          </button>
        </div>
      )}

      {mode !== 'idle' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: 16, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)' }}>
          {mode === 'current' ? (
            <div>
              <label style={labelStyle} htmlFor="pw-current">{tx('Mot de passe actuel')}</label>
              <PwInput id="pw-current" value={current} onChange={setCurrent} placeholder="••••••••" autoComplete="current-password" />
              <div style={{ ...hintStyle, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                {canMail
                  ? <button type="button" style={ghost} onClick={() => reset('code')}>{tx('Mot de passe actuel oublié ? Recevoir un code par email')}</button>
                  : <>{tx('Mot de passe oublié ?')}{' '}{support
                      ? <a href={`https://wa.me/${support}`} target="_blank" rel="noopener noreferrer" style={{ ...ghost, display: 'inline-flex', alignItems: 'center', gap: 4, textDecoration: 'none' }}><MessageCircle size={13} /> {tx('Écrivez au support sur WhatsApp')}</a>
                      : tx('Écrivez au support Sellio sur WhatsApp.')}</>}
              </div>
            </div>
          ) : (
            <div>
              <label style={labelStyle} htmlFor="pw-code"><Mail size={13} /> {tx('Code reçu par email')}</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input id="pw-code" dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={10} value={code} disabled={!codeSent}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder={codeSent ? '123456' : '—'}
                  style={{ ...inputStyle, letterSpacing: '.2em', textAlign: 'start', opacity: codeSent ? 1 : 0.6 }} />
                <button type="button" onClick={sendCode} disabled={busy || cooldown > 0}
                  style={{ ...primary(busy || cooldown > 0), whiteSpace: 'nowrap', padding: '10px 14px', background: codeSent ? 'var(--card)' : 'var(--brand)', color: codeSent ? 'var(--text)' : '#fff', border: codeSent ? '1px solid var(--border)' : 'none' }}>
                  {cooldown > 0 ? tx('Renvoyer ({0} s)', [cooldown]) : codeSent ? tx('Renvoyer') : tx('Recevoir le code')}
                </button>
              </div>
              <div style={hintStyle}>{tx('Le code est envoyé à {0}.', [me.email])}</div>
            </div>
          )}

          <div>
            <label style={labelStyle} htmlFor="pw-new">{tx('Nouveau mot de passe')}</label>
            <PwInput id="pw-new" value={next} onChange={setNext} placeholder={tx('8 caractères minimum')} autoComplete="new-password" />
            <Strength pw={next} />
            <div style={hintStyle}>{tx('Au moins 8 caractères, avec des lettres et au moins un chiffre.')}</div>
          </div>
          <div>
            <label style={labelStyle} htmlFor="pw-confirm">{tx('Confirmer le nouveau mot de passe')}</label>
            <PwInput id="pw-confirm" value={confirm} onChange={setConfirm} placeholder="••••••••" autoComplete="new-password" />
            {confirm && confirm !== next && <div style={{ ...hintStyle, color: 'var(--destructive)' }}>{tx('Les mots de passe ne correspondent pas')}</div>}
          </div>
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12.5, color: 'var(--text)', cursor: 'pointer', lineHeight: 1.5 }}>
            <input type="checkbox" checked={others} onChange={(e) => setOthers(e.target.checked)} style={{ marginTop: 3 }} />
            <span>{tx('Déconnecter mes autres appareils')}<span style={{ display: 'block', fontSize: 11.5, color: 'var(--text-tertiary)' }}>{tx('Cet appareil reste connecté.')}</span></span>
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button onClick={submit} disabled={busy || (mode === 'code' && !codeSent)} style={primary(busy || (mode === 'code' && !codeSent))}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={15} />} {hasPw || done ? tx('Modifier le mot de passe') : tx('Créer le mot de passe')}
            </button>
            <button type="button" style={{ ...ghost, color: 'var(--text-muted)' }} onClick={() => reset('idle')}>{tx('Annuler')}</button>
          </div>
        </div>
      )}
    </section>
  )
}
