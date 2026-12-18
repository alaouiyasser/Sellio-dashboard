'use client'
// Every billing price and limit (technical spec « Founder admin » → app/admin/billing/settings/page.tsx),
// saved one by one through billing_setting_set (checked again in SQL), with the change history. The
// modular_enabled switch asks to retype its name: it changes the billing of every merchant at once.
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { History, Loader2, Power, RefreshCw, Save, SlidersHorizontal } from 'lucide-react'
import { Card, PageHead, Skeleton, ErrorBox, Badge, dateFr, th, td, btn, inputStyle } from '@/components/admin/ui'
import BillingTabs from '@/components/admin/billing/BillingTabs'
import BankAccountsCard from '@/components/admin/billing/BankAccountsCard'
import { adminBillingApi, modularEnabled } from '@/lib/admin-billing-api'
import { SETTINGS, settingFromForm, settingMeta, settingText, settingToForm, type SettingHistory, type SettingMeta, type SettingRow } from '@/lib/admin-billing'

export default function AdminBillingSettingsPage() {
  const [rows, setRows] = useState<SettingRow[] | null>(null)
  const [history, setHistory] = useState<SettingHistory[]>([])
  const [error, setError] = useState<string | null>(null)
  const [forms, setForms] = useState<Record<string, Record<string, string>>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [retype, setRetype] = useState('')

  const load = useCallback(() => {
    adminBillingApi.settings().then((r) => {
      setRows(r.settings); setHistory(r.history); setError(null)
      const byKey = new Map(r.settings.map((s) => [s.key, s.value]))
      setForms(Object.fromEntries(SETTINGS.map((m) => [m.key, settingToForm(m, byKey.get(m.key))])))
    }).catch((e) => setError(e.message))
  }, [])
  useEffect(load, [load])

  const stored = (key: string) => rows?.find((r) => r.key === key)
  const set = (key: string, name: string, v: string) => setForms((f) => ({ ...f, [key]: { ...f[key], [name]: v } }))

  async function save(meta: SettingMeta) {
    const parsed = settingFromForm(meta, forms[meta.key] ?? {})
    if ('error' in parsed) { toast.error(`${meta.label} : ${parsed.error}`); return }
    if (!confirm(`${meta.label} : ${settingText(meta, stored(meta.key)?.value)} → ${settingText(meta, parsed.value)} ?`)) return
    setBusy(meta.key)
    try {
      await adminBillingApi.setSetting(meta.key, parsed.value)
      toast.success(`${meta.label} enregistré`)
      load()
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(null) }
  }

  const on = stored('modular_enabled')?.value === true
  const flagMeta = settingMeta('modular_enabled')!
  const unknown = (rows ?? []).filter((r) => !settingMeta(r.key) && r.key !== 'bank_accounts')

  return (
    <div className="admin-page" style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 1100 }}>
      <PageHead title="Prix et réglages" subtitle="Chaque prix est lu par l’API, le dashboard, le site et les textes de l’IA. Un changement vaut pour les débits suivants : chaque débit garde le prix qu’il a utilisé."
        right={<button type="button" onClick={load} style={btn('ghost')}><RefreshCw size={14} /> Actualiser</button>} />
      <BillingTabs />
      {error && <ErrorBox message={error} onRetry={load} />}
      {!rows && !error && <Skeleton h={320} />}

      {rows && (
        <Card title="Bascule de la facturation" icon={Power} right={<Badge tone={on ? 'success' : 'muted'}>{on ? 'Modulaire' : 'Ancienne (crédits)'}</Badge>}>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '0 0 12px', lineHeight: 1.6 }}>
            {on
              ? 'Tous les marchands sont en facturation modulaire. Revenir en arrière remet les crédits pour tous : à faire seulement en cas d’incident.'
              : 'À activer le jour du lancement, après le SQL de lancement et ses vérifications. Tous les marchands passent en facturation modulaire.'}
          </p>
          <form onSubmit={(e) => { e.preventDefault(); if (retype.trim() !== 'modular_enabled') { toast.error('Retapez « modular_enabled » pour confirmer.'); return } void saveFlag(!on) }}
            style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input value={retype} onChange={(e) => setRetype(e.target.value)} placeholder="Retapez modular_enabled" aria-label="Confirmation" style={{ ...inputStyle, width: 240, fontFamily: 'ui-monospace, monospace' }} />
            <button type="submit" disabled={busy !== null || retype.trim() !== 'modular_enabled'} style={btn(on ? 'danger' : 'primary')}>
              {busy === 'modular_enabled' ? <Loader2 size={14} className="animate-spin" /> : <Power size={14} />} {on ? 'Revenir aux crédits' : 'Activer la facturation modulaire'}
            </button>
          </form>
        </Card>
      )}

      {rows && (
        <Card title="Prix et limites" icon={SlidersHorizontal} pad={false}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {SETTINGS.filter((m) => m.type !== 'bool').map((m) => {
              const f = forms[m.key] ?? {}
              const row = stored(m.key)
              return (
                <form key={m.key} onSubmit={(e) => { e.preventDefault(); void save(m) }}
                  style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', padding: '14px 20px', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 650, color: 'var(--text)' }}>{m.label}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{m.help}</div>
                    {!row && <div style={{ fontSize: 12, color: 'var(--warning)', marginTop: 2 }}>Pas encore dans la base : lancez le SQL de la facturation.</div>}
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    {(m.fields ?? [{ name: 'value', label: '' }]).map((fl) => (
                      <label key={fl.name} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-muted)' }}>
                        {fl.label}
                        <input inputMode="decimal" value={f[fl.name] ?? ''} onChange={(e) => set(m.key, fl.name, e.target.value)} style={{ ...inputStyle, width: 100, textAlign: 'end' }} />
                        {m.type === 'rate' && '%'}
                      </label>
                    ))}
                    <button type="submit" disabled={busy !== null || !row} style={btn('ghost')}>
                      {busy === m.key ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Enregistrer
                    </button>
                  </div>
                </form>
              )
            })}
            {unknown.map((r) => (
              <div key={r.key} style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)', fontSize: 12, color: 'var(--text-muted)' }}>
                <code>{r.key}</code> : {settingText(null, r.value)} (lecture seule)
              </div>
            ))}
          </div>
        </Card>
      )}

      {rows && <BankAccountsCard stored={stored('bank_accounts')} onSaved={load} />}

      {rows && (
        <Card title="Historique des changements" icon={History} pad={false}>
          {history.length === 0 ? <div style={{ padding: 20, fontSize: 13, color: 'var(--text-muted)' }}>Aucun changement.</div> : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead><tr><th style={th}>Date</th><th style={th}>Réglage</th><th style={th}>Avant</th><th style={th}>Après</th></tr></thead>
                <tbody>{history.map((h) => {
                  const meta = settingMeta(h.key)
                  return (
                    <tr key={h.id}>
                      <td style={td}>{dateFr(h.changed_at, true)}</td>
                      <td style={td}>{meta?.label ?? h.key}</td>
                      <td style={{ ...td, color: 'var(--text-muted)' }}>{settingText(meta, h.old_value)}</td>
                      <td style={td}>{settingText(meta, h.new_value)}</td>
                    </tr>
                  )
                })}</tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  )

  async function saveFlag(next: boolean) {
    if (!confirm(next
      ? 'Activer la facturation modulaire pour TOUS les marchands maintenant ?'
      : 'Revenir aux crédits pour TOUS les marchands maintenant ?')) return
    setBusy(flagMeta.key)
    try {
      await adminBillingApi.setSetting('modular_enabled', next, 'modular_enabled')
      toast.success(next ? 'Facturation modulaire activée' : 'Retour aux crédits')
      setRetype(''); void modularEnabled(true); load()
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(null) }
  }
}
