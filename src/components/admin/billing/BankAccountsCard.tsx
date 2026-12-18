'use client'
// Sellio's bank accounts for the merchants' recharges (setting bank_accounts): at most 2, each with its bank,
// its holder and its 24-digit RIB. Shown in the merchant's recharge dialog with a « Copier » button; with
// none, the dialog keeps « Demander le RIB sur WhatsApp ». Checked again by the API and in SQL.
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { CreditCard, Loader2, Plus, Save, Trash2 } from 'lucide-react'
import { Card, btn, inputStyle } from '@/components/admin/ui'
import { adminBillingApi } from '@/lib/admin-billing-api'
import { bankAccountsError, fmtRib, ribDigits, type BankAccount } from '@/lib/billing'
import { tx } from '@/lib/i18n'

const blank = (): BankAccount => ({ bank: '', holder: '', rib: '' })
const asList = (v: unknown): BankAccount[] => (Array.isArray(v) ? v : []).map((a: any) => ({
  bank: String(a?.bank ?? ''), holder: String(a?.holder ?? ''), rib: fmtRib(String(a?.rib ?? '')),
}))

export default function BankAccountsCard({ stored, onSaved }: { stored: { value: unknown } | undefined; onSaved: () => void }) {
  const [list, setList] = useState<BankAccount[]>(() => asList(stored?.value))
  const [busy, setBusy] = useState(false)
  useEffect(() => { setList(asList(stored?.value)) }, [stored?.value])

  const put = (i: number, k: keyof BankAccount, v: string) => setList((l) => l.map((a, j) => (j === i ? { ...a, [k]: v } : a)))

  async function save() {
    const clean = list.map((a) => ({ bank: a.bank.trim(), holder: a.holder.trim(), rib: ribDigits(a.rib) }))
    const err = bankAccountsError(clean)
    if (err) { toast.error(tx(err.msg, err.vars)); return }
    const what = clean.length ? clean.map((a) => `${a.bank} : ${fmtRib(a.rib)}`).join('\n') : 'aucun compte (le lien WhatsApp revient)'
    if (!confirm(`Les marchands verront ces comptes pour leurs virements :\n${what}\n\nVérifiez chaque chiffre : un RIB faux envoie l’argent ailleurs.`)) return
    setBusy(true)
    try { await adminBillingApi.setSetting('bank_accounts', clean); toast.success('Comptes bancaires enregistrés'); onSaved() }
    catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <Card title="Comptes bancaires (RIB) pour les recharges" icon={CreditCard}>
      <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '0 0 12px', lineHeight: 1.6 }}>
        Deux comptes au plus. Ils s’affichent dans « Recharger » avec un bouton « Copier ». Sans compte, le marchand demande le RIB sur WhatsApp.
      </p>
      {!stored && <div style={{ fontSize: 12, color: 'var(--warning)', marginBottom: 10 }}>Pas encore dans la base : lancez le SQL de la facturation.</div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {list.map((a, i) => (
          <div key={i} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input value={a.bank} onChange={(e) => put(i, 'bank', e.target.value)} placeholder="Banque" aria-label={`Banque du compte ${i + 1}`} maxLength={60} style={{ ...inputStyle, width: 160 }} />
            <input value={a.holder} onChange={(e) => put(i, 'holder', e.target.value)} placeholder="Titulaire" aria-label={`Titulaire du compte ${i + 1}`} maxLength={80} style={{ ...inputStyle, width: 200 }} />
            <input value={a.rib} onChange={(e) => put(i, 'rib', e.target.value)} onBlur={() => put(i, 'rib', fmtRib(a.rib))} placeholder="RIB (24 chiffres)" aria-label={`RIB du compte ${i + 1}`}
              inputMode="numeric" dir="ltr" style={{ ...inputStyle, width: 260, fontFamily: 'ui-monospace, monospace' }} />
            <span style={{ fontSize: 12, color: ribDigits(a.rib).length === 24 ? 'var(--success)' : 'var(--text-muted)' }}>{ribDigits(a.rib).length}/24</span>
            <button type="button" onClick={() => setList((l) => l.filter((_, j) => j !== i))} aria-label={`Retirer le compte ${i + 1}`} style={btn('ghost')}><Trash2 size={14} /></button>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
        {list.length < 2 && <button type="button" onClick={() => setList((l) => [...l, blank()])} style={btn('ghost')}><Plus size={14} /> Ajouter un compte</button>}
        <button type="button" onClick={save} disabled={busy || !stored} style={btn('primary')}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Enregistrer
        </button>
      </div>
    </Card>
  )
}
