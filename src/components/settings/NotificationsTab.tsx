'use client'

// Paramètres → Notifications: which order events notify the merchant (bell + phone),
// and turning on phone notifications on this device (installed Sellio app).
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Bell, BellRing, FlaskConical, Loader2 } from 'lucide-react'
import { authFetch } from '@/lib/api-fetch'
import { API_BASE } from '@/lib/auth-client'
import { tx } from '@/lib/i18n'
import { useLang } from '@/components/layout/LanguageProvider'
import { pushState, enablePush, disablePush, sendTestPush, type PushState } from '@/lib/merchant-push'

type Event = 'new' | 'confirmed' | 'canceled' | 'shipped' | 'delivered' | 'returned'
type Prefs = Record<Event, boolean>

const EVENTS: { key: Event; label: () => string; hint: () => string }[] = [
  { key: 'new',       label: () => tx('Nouvelle commande'),     hint: () => tx('Dès qu’une commande arrive, quelle que soit la boutique.') },
  { key: 'confirmed', label: () => tx('Commande confirmée'),    hint: () => tx('Le client a confirmé sur WhatsApp.') },
  { key: 'canceled',  label: () => tx('Commande annulée'),      hint: () => tx('Annulée par le client ou automatiquement.') },
  { key: 'shipped',   label: () => tx('Commande expédiée'),     hint: () => tx('Remise au transporteur.') },
  { key: 'delivered', label: () => tx('Commande livrée'),       hint: () => tx('Avec le montant en DH.') },
  { key: 'returned',  label: () => tx('Commande retournée'),    hint: () => tx('Le colis revient chez vous.') },
]

async function api(path: string, init?: RequestInit) {
  const res = await authFetch(`${API_BASE}/api${path}`, { headers: { 'Content-Type': 'application/json' }, ...init })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data?.success === false) throw new Error(data?.error || 'notifications')
  return data
}

function Switch({ on, disabled, onChange, label }: { on: boolean; disabled?: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} style={{
      flexShrink: 0, width: 40, height: 22, borderRadius: 11, border: 'none', padding: 2, cursor: disabled ? 'default' : 'pointer',
      background: on ? 'var(--brand)' : 'var(--border)', opacity: disabled ? 0.6 : 1, transition: 'background var(--ease)',
      display: 'flex', justifyContent: on ? 'flex-end' : 'flex-start',
    }}>
      <span style={{ width: 18, height: 18, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 2px rgba(0,0,0,0.2)' }} />
    </button>
  )
}

export default function NotificationsTab() {
  const { locale } = useLang()
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const [pushReady, setPushReady] = useState(true)
  const [push, setPush] = useState<PushState>('off')
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    api('/notifications/prefs').then((d) => { setPrefs(d.prefs); setPushReady(!!d.push) })
      .catch(() => toast.error(tx('Impossible de charger les notifications')))
    pushState().then(setPush).catch(() => setPush('unsupported'))
  }, [])

  async function toggle(e: Event, v: boolean) {
    if (!prefs) return
    const before = prefs
    setPrefs({ ...prefs, [e]: v })
    try { const d = await api('/notifications/prefs', { method: 'PUT', body: JSON.stringify({ [e]: v }) }); setPrefs(d.prefs) }
    catch { setPrefs(before); toast.error(tx('Erreur de sauvegarde')) }
  }

  async function run(kind: 'on' | 'off' | 'test') {
    setBusy(kind)
    try {
      if (kind === 'on') {
        const s = await enablePush(locale); setPush(s)
        if (s === 'on') toast.success(tx('Notifications activées sur ce téléphone'))
        else if (s === 'denied') toast.error(tx('Notifications bloquées dans les réglages du téléphone'))
      } else if (kind === 'off') {
        await disablePush(); setPush('off'); toast.success(tx('Notifications désactivées sur ce téléphone'))
      } else {
        const r = await sendTestPush()
        if (r.sent > 0) toast.success(tx('Notification de test envoyée'))
        else toast.error(tx('Aucun téléphone n’a reçu la notification'))
      }
    } catch { toast.error(tx('Erreur')) }
    finally { setBusy(null) }
  }

  const status: Record<PushState, string> = {
    'on': tx('Activées sur ce téléphone.'),
    'off': tx('Pas encore activées sur ce téléphone.'),
    'denied': tx('Bloquées : autorisez les notifications de Sellio dans les réglages du téléphone.'),
    'needs-install': tx('Sur iPhone, ajoutez d’abord Sellio à l’écran d’accueil (Partager, puis « Sur l’écran d’accueil »), ouvrez l’app, puis activez ici. iOS 16.4 ou plus récent.'),
    'unsupported': tx('Ce navigateur ne reçoit pas les notifications. Installez l’app Sellio sur votre téléphone.'),
  }

  const btn = (primary: boolean): React.CSSProperties => ({
    display: 'inline-flex', alignItems: 'center', gap: 7, height: 34, padding: '0 14px', borderRadius: 'var(--radius-control)',
    border: primary ? 'none' : '1px solid var(--border)', background: primary ? 'var(--brand)' : 'var(--card)',
    color: primary ? '#fff' : 'var(--text)', fontSize: 13, fontWeight: 600, cursor: 'pointer',
  })

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <section>
        <h3 style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>{tx('Commandes')}</h3>
        <p style={{ margin: '0 0 12px', fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
          {tx('Choisissez les commandes qui vous préviennent, dans la cloche et sur votre téléphone. Jamais sur WhatsApp.')}
        </p>
        {!prefs ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--text-muted)' }}><Loader2 size={14} className="animate-spin" /> {tx('Chargement...')}</div>
        ) : (
          <div style={{ border: '1px solid var(--border)', borderRadius: 12 }}>
            {EVENTS.map((ev, i) => (
              <div key={ev.key} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderTop: i ? '1px solid var(--border)' : 'none' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)' }}>{ev.label()}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{ev.hint()}</div>
                </div>
                <Switch on={prefs[ev.key]} label={ev.label()} onChange={(v) => toggle(ev.key, v)} />
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h3 style={{ margin: '0 0 4px', display: 'flex', alignItems: 'center', gap: 7, fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>
          {push === 'on' ? <BellRing size={15} /> : <Bell size={15} />} {tx('Notifications sur ce téléphone')}
        </h3>
        <p style={{ margin: '0 0 12px', fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>{status[push]}</p>
        {pushReady ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {push === 'off' && <button onClick={() => run('on')} disabled={!!busy} style={btn(true)}>{busy === 'on' ? <Loader2 size={14} className="animate-spin" /> : <Bell size={14} />} {tx('Activer')}</button>}
            {push === 'on' && <>
              <button onClick={() => run('test')} disabled={!!busy} style={btn(false)}><FlaskConical size={14} /> {tx('Tester')}</button>
              <button onClick={() => run('off')} disabled={!!busy} style={btn(false)}>{tx('Désactiver')}</button>
            </>}
          </div>
        ) : (
          <p style={{ margin: 0, fontSize: 12, color: 'var(--text-tertiary)' }}>{tx('Les notifications sur téléphone ne sont pas encore disponibles.')}</p>
        )}
        <p style={{ margin: '12px 0 0', fontSize: 12, color: 'var(--text-tertiary)', lineHeight: 1.5 }}>
          {tx('Le téléphone utilise son son de notification habituel. Quand le tableau de bord est ouvert, une commande livrée joue un son d’encaissement.')}
        </p>
      </section>
    </div>
  )
}
