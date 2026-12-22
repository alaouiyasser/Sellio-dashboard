'use client'
// « Domaine personnalisé » (phase 4): the merchant connects the domain they own, free. Ma boutique → Paramètres
// (storeApi.domain) and the founder's assisted setup in /admin (adminApi.storeDomain) use this same panel.
// Steps shown in order: type the domain → add the records at the registrar (copy buttons, a tick per record Vercel
// already sees) → « Vérifier » (and a check every 30 s while the page is open) → live: SSL is automatic and the old
// <slug>.sellioagency.store address leads to the domain. The API checks pending domains every 10 min on its own and
// sends a WhatsApp message when the domain is live.
import { useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2, CircleDashed, ExternalLink, Globe, Loader2, RefreshCw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { tx } from '@/lib/i18n'
import { POLL_FOR_MS, POLL_MS, cleanDomainInput, looksLikeDomain, recordsDone, type DnsRecord, type DomainApi, type DomainView } from '@/lib/store-domain'
import { CopyButton, btn, card, h2, input, label, muted } from './ui'

const PURPOSE: Record<DnsRecord['purpose'], string> = {
  site: 'Pour ouvrir la boutique',
  www: 'Pour l’adresse avec ou sans www',
  verify: 'Pour prouver que le domaine est à vous',
}

export default function DomainPanel({ api, who = 'merchant' }: { api: DomainApi; who?: 'merchant' | 'founder' }) {
  const [view, setView] = useState<DomainView | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState<'connect' | 'check' | 'remove' | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const pollUntil = useRef(0)

  const load = useCallback(async () => {
    try { setView(await api.get()); setError(null) } catch (e) { setError((e as Error).message) }
  }, [api])
  useEffect(() => { void load() }, [load])

  // While the domain waits: ask again every 30 s (20 min at most, only while the tab is visible).
  useEffect(() => {
    if (view?.state !== 'pending') return
    if (!pollUntil.current) pollUntil.current = Date.now() + POLL_FOR_MS
    const id = window.setInterval(async () => {
      if (document.visibilityState !== 'visible' || Date.now() > pollUntil.current) return
      try {
        const next = await api.check()
        setView(next)
        if (next.state === 'active') toast.success(tx('Votre domaine est en ligne'))
      } catch { /* the next round tries again */ }
    }, POLL_MS)
    return () => window.clearInterval(id)
  }, [view?.state, api])

  async function run(kind: 'connect' | 'check' | 'remove', fn: () => Promise<DomainView>, ok?: (v: DomainView) => string | null) {
    setBusy(kind)
    try {
      const v = await fn()
      setView(v)
      const msg = ok?.(v)
      if (msg) toast.success(msg)
      if (kind === 'connect') { setTyped(''); pollUntil.current = Date.now() + POLL_FOR_MS }
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(null); setConfirmRemove(false) }
  }

  const connect = () => {
    const d = cleanDomainInput(typed)
    if (!looksLikeDomain(d)) { toast.error(tx('Écrivez votre nom de domaine, par exemple maboutique.ma')); return }
    void run('connect', () => api.connect(d), (v) => (v.state === 'active' ? tx('Votre domaine est en ligne') : tx('Domaine ajouté : ajoutez maintenant les enregistrements DNS')))
  }
  const check = () => run('check', () => api.check(), (v) => (v.state === 'active' ? tx('Votre domaine est en ligne') : tx('Pas encore : les changements DNS peuvent prendre jusqu’à quelques heures')))
  const remove = () => run('remove', () => api.remove(), () => tx('Domaine retiré : la boutique reste sur son adresse Sellio'))

  const header = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
      <Globe size={18} />
      <h2 style={{ ...h2, margin: 0 }}>{tx('Domaine personnalisé')}</h2>
      <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: 'color-mix(in srgb, var(--success, #16a34a) 15%, transparent)', color: 'var(--success, #16a34a)' }}>{tx('Gratuit')}</span>
    </div>
  )

  if (error && !view) return <div style={card}>{header}<p style={{ ...muted, color: 'var(--destructive)' }}>{error}</p></div>
  if (!view) return <div style={card}>{header}<p style={muted}><Loader2 size={14} className="animate-spin" /> {tx('Chargement…')}</p></div>

  if (!view.available && !view.domain) return (
    <div style={card}>{header}
      <p style={muted}>{tx('Bientôt : votre boutique sur votre propre nom de domaine (maboutique.ma), gratuitement.')}</p>
    </div>
  )

  // ─── No domain yet ────────────────────────────────────────────────────────
  if (!view.domain) return (
    <div style={card}>{header}
      <p style={{ ...muted, marginBottom: 14 }}>
        {who === 'founder'
          ? tx('Reliez le domaine du marchand à sa boutique {0}. Ensuite, ajoutez avec lui les enregistrements affichés chez son fournisseur de domaine.', [view.storeAddress])
          : tx('Votre boutique sur votre propre nom de domaine, sans frais Sellio. Vous gardez l’adresse {0}, qui mènera vers votre domaine.', [view.storeAddress])}
      </p>
      <label style={label} htmlFor="sf-domain">{tx('Votre nom de domaine')}</label>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <input id="sf-domain" dir="ltr" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder="maboutique.ma"
          value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') connect() }}
          style={{ ...input, flex: '1 1 220px', width: 'auto' }} />
        <button type="button" onClick={connect} disabled={busy !== null || !typed.trim()} style={btn('primary', busy !== null || !typed.trim())}>
          {busy === 'connect' ? <Loader2 size={14} className="animate-spin" /> : <Globe size={14} />} {tx('Connecter')}
        </button>
      </div>
      <p style={{ ...muted, fontSize: 12, marginTop: 10 }}>
        {tx('Vous n’avez pas encore de domaine ? Achetez-le chez un fournisseur (GoDaddy, Namecheap, OVH…), puis revenez ici.')}
      </p>
    </div>
  )

  // ─── Domain connected: pending or live ────────────────────────────────────
  const live = view.state === 'active'
  const { done, total } = recordsDone(view.records)
  return (
    <div style={card}>{header}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', margin: '8px 0 12px' }}>
        <a href={`https://${view.domain}`} target="_blank" rel="noreferrer" dir="ltr" style={{ fontWeight: 700, fontSize: 16, color: 'var(--brand)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          {view.domain} <ExternalLink size={13} />
        </a>
        <span role="status" style={{
          fontSize: 12, fontWeight: 700, padding: '3px 10px', borderRadius: 999,
          color: live ? 'var(--success, #16a34a)' : 'var(--warning, #b45309)', border: `1px solid ${live ? 'var(--success, #16a34a)' : 'var(--warning, #b45309)'}`,
        }}>{live ? tx('En ligne') : tx('En attente des enregistrements DNS')}</span>
      </div>

      {live ? (
        <p style={muted}>
          {tx('La boutique s’ouvre sur https://{0}, avec un cadenas (HTTPS) automatique. L’adresse {1} y mène toute seule.', [view.domain, view.storeAddress])}
          {view.alt && <> {tx('{0} mène aussi vers {1}.', [view.alt, view.domain])}</>}
        </p>
      ) : (
        <>
          <ol style={{ ...muted, paddingInlineStart: 18, margin: '0 0 12px', display: 'grid', gap: 4 }}>
            <li>{who === 'founder' ? tx('Ouvrez avec le marchand la gestion DNS de son domaine, chez son fournisseur.') : tx('Ouvrez la gestion DNS de votre domaine, chez votre fournisseur (GoDaddy, Namecheap, OVH…).')}</li>
            <li>{tx('Ajoutez chaque enregistrement ci-dessous : type, nom et valeur, exactement comme affichés. Supprimez un ancien enregistrement A ou CNAME qui porte le même nom.')}</li>
            <li>{tx('Revenez ici et cliquez sur Vérifier. Cela prend en général quelques minutes, parfois jusqu’à 48 h. Nous vérifions aussi tout seuls et vous prévenons sur WhatsApp.')}</li>
          </ol>
          <div style={{ display: 'grid', gap: 8 }}>
            {view.records.map((r) => <RecordRow key={`${r.type}-${r.host}-${r.value}`} r={r} />)}
          </div>
          {total > 0 && <p style={{ ...muted, fontSize: 12, marginTop: 8 }}>{tx('{0} sur {1} enregistrements vus correctement', [done, total])}{view.checkedAt && ` · ${tx('vérifié à {0}', [new Date(view.checkedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })])}`}</p>}
        </>
      )}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
        {!live && (
          <button type="button" onClick={check} disabled={busy !== null} style={btn('primary', busy !== null)}>
            {busy === 'check' ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} {tx('Vérifier')}
          </button>
        )}
        {!confirmRemove ? (
          <button type="button" onClick={() => setConfirmRemove(true)} disabled={busy !== null} style={btn('ghost', busy !== null)}>
            <Trash2 size={14} /> {tx('Retirer le domaine')}
          </button>
        ) : (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13 }}>{tx('La boutique reviendra sur {0}. Retirer {1} ?', [view.storeAddress, view.domain])}</span>
            <button type="button" onClick={remove} disabled={busy !== null} style={btn('danger', busy !== null)}>
              {busy === 'remove' ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} {tx('Oui, retirer')}
            </button>
            <button type="button" onClick={() => setConfirmRemove(false)} style={btn('ghost')}>{tx('Annuler')}</button>
          </span>
        )}
      </div>
    </div>
  )
}

/** One DNS record: type, name and value as the registrar asks them, each value with its copy button. */
function RecordRow({ r }: { r: DnsRecord }) {
  const cell: React.CSSProperties = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 13, overflowWrap: 'anywhere' }
  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 12, display: 'grid', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx(PURPOSE[r.purpose])}</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 600, color: r.ok ? 'var(--success, #16a34a)' : 'var(--text-muted)' }}>
          {r.ok ? <CheckCircle2 size={14} /> : <CircleDashed size={14} />} {r.ok ? tx('Bon') : tx('Pas encore vu')}
        </span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(60px, auto) 1fr auto', gap: '6px 10px', alignItems: 'center' }} dir="ltr">
        <span style={label}>{tx('Type')}</span><span style={cell}>{r.type}</span><span />
        <span style={label}>{tx('Nom')}</span><span style={cell}>{r.name}</span><CopyButton text={r.name} />
        <span style={label}>{tx('Valeur')}</span><span style={cell}>{r.value}</span><CopyButton text={r.value} />
      </div>
    </div>
  )
}
