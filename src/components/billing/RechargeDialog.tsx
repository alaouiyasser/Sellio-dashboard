'use client'
// Recharge one wallet by bank transfer (technical spec « RechargeDialog »): wallet, amount (minimum from the
// settings; for actions, the count it buys at the action price), the transfer reference, then « Envoyer ».
// The founder validates it in the admin; until then it shows « En attente de validation ».
// Sellio's bank details are not in the code: the founder types them in the admin (bank_accounts); with none
// set, the merchant asks for them on the support WhatsApp.
import { useEffect, useState } from 'react'
import { X, CheckCircle2, Copy, Check } from 'lucide-react'
import { actionsFor, confirmationsLeft, fmtDh, fmtRib, rechargeError, ribDigits, WALLET_KINDS, type BankAccount, type Prices, type WalletKind } from '@/lib/billing'
import { billingApi, BillingApiError } from '@/lib/billing-api'
import { supportWhatsapp } from '@/lib/support-whatsapp'
import { waLink } from '@/lib/storefront'
import { tx, intlLocale } from '@/lib/i18n'

export const WALLET_NAME: Record<WalletKind, string> = {
  ai_confirmation: 'Confirmations IA', actions: 'Actions (envois au transporteur)', site_commission: 'Commission boutique Sellio',
}

export default function RechargeDialog({ prices, initialKind, kinds = WALLET_KINDS as WalletKind[], onClose, onSent }: {
  prices: Prices; initialKind?: WalletKind | null; kinds?: WalletKind[]; onClose: () => void; onSent: () => void
}) {
  const [kind, setKind] = useState<WalletKind>(initialKind && kinds.includes(initialKind) ? initialKind : kinds[0]!)
  const [amount, setAmount] = useState(String(prices.minRecharge[kind] ?? ''))
  const [ref, setRef] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [support, setSupport] = useState<string | null | undefined>(undefined)
  useEffect(() => { supportWhatsapp().then(setSupport) }, [])
  // null while loading; [] when the founder has set none (or the API cannot say): the WhatsApp link stays.
  const [accounts, setAccounts] = useState<BankAccount[] | null>(null)
  useEffect(() => { billingApi.bankAccounts().then(setAccounts).catch(() => setAccounts([])) }, [])
  const [copied, setCopied] = useState<string | null>(null)
  async function copy(rib: string) {
    try { await navigator.clipboard.writeText(ribDigits(rib)); setCopied(rib); setTimeout(() => setCopied((c) => (c === rib ? null : c)), 2000) }
    catch { setError(tx('Copie impossible : recopiez le RIB à la main')) }
  }
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onClose])

  const n = Number(String(amount).replace(',', '.'))
  const loc = intlLocale()
  const gives = kind === 'actions' ? tx('{0} actions', [actionsFor(n, prices.actionPriceDh)])
    : kind === 'ai_confirmation' ? tx('{0} confirmations IA', [confirmationsLeft(n, prices.aiConfirmationPriceDh)])
    : null
  const ribLink = support ? waLink(support, tx('Bonjour, je veux le RIB de Sellio pour recharger mon solde')) : null

  async function send() {
    const err = rechargeError({ kind, amount: n, transferRef: ref }, prices)
    if (err) { setError(tx(err.msg, err.vars)); return }
    setBusy(true); setError(null)
    try { await billingApi.recharge(kind, n, ref); setSent(true); onSent() }
    catch (e) { setError(e instanceof BillingApiError ? e.message : tx('Envoi impossible, réessayez')) }
    finally { setBusy(false) }
  }

  const field: React.CSSProperties = { width: '100%', height: 40, padding: '0 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 14 }
  return (
    <div role="dialog" aria-modal="true" aria-label={tx('Recharger')} onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.45)', display: 'grid', placeItems: 'center', padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 440, background: 'var(--card)', borderRadius: 16, border: '1px solid var(--border)', padding: 20, textAlign: 'start' }}>
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ flex: 1, fontSize: 16, fontWeight: 700 }}>{tx('Recharger')}</div>
          <button onClick={onClose} aria-label={tx('Fermer')} style={{ background: 'none', border: 0, cursor: 'pointer', color: 'var(--text-muted)' }}><X size={18} /></button>
        </div>
        {sent ? (
          <div style={{ textAlign: 'center', padding: '12px 0' }}>
            <CheckCircle2 size={36} color="var(--success)" />
            <div style={{ fontWeight: 700, marginTop: 8 }}>{tx('En attente de validation')}</div>
            <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 6 }}>{tx('L’équipe Sellio vérifie votre virement, puis le solde est crédité.')}</div>
            <button onClick={onClose} style={{ marginTop: 16, height: 40, padding: '0 20px', borderRadius: 10, border: 0, background: 'var(--brand)', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>{tx('Fermer')}</button>
          </div>
        ) : (<>
          <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('Solde à recharger')}</label>
          <select value={kind} onChange={(e) => { const k = e.target.value as WalletKind; setKind(k); setAmount(String(prices.minRecharge[k] ?? '')) }} style={{ ...field, marginTop: 4, marginBottom: 12 }}>
            {kinds.map((k) => <option key={k} value={k}>{tx(WALLET_NAME[k])}</option>)}
          </select>
          <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('Montant du virement (DH)')}</label>
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} style={{ ...field, marginTop: 4 }} />
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4, marginBottom: 12 }}>
            {tx('Minimum : {0}', [fmtDh(prices.minRecharge[kind], loc)])}
            {gives && n > 0 && <> · <b style={{ color: 'var(--text)' }}>{gives}</b></>}
            {kind === 'actions' && <> · {tx('{0} par action', [fmtDh(prices.actionPriceDh, loc)])}</>}
          </div>
          {accounts && accounts.length > 0 ? (
            <div style={{ fontSize: 12, padding: 10, borderRadius: 10, background: 'var(--bg)', border: '1px solid var(--border)', marginBottom: 12 }}>
              <div style={{ marginBottom: 8 }}>
                {n > 0 ? tx('Virez {0} à l’un de ces comptes, puis indiquez la référence du virement ci-dessous.', [fmtDh(n, loc)])
                  : tx('Faites un virement à l’un de ces comptes, puis indiquez sa référence ci-dessous.')}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {accounts.map((a) => (
                  <div key={a.rib} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 8, background: 'var(--card)', border: '1px solid var(--border)' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, color: 'var(--text)' }}>{a.bank}</div>
                      <div style={{ color: 'var(--text-muted)' }}>{a.holder}</div>
                      <div dir="ltr" style={{ fontFamily: 'ui-monospace, monospace', fontSize: 13, color: 'var(--text)', marginTop: 2, wordBreak: 'break-all' }}>{fmtRib(a.rib)}</div>
                    </div>
                    <button type="button" onClick={() => copy(a.rib)} aria-label={tx('Copier le RIB')}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4, height: 30, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 12, fontWeight: 600, cursor: 'pointer', flexShrink: 0 }}>
                      {copied === a.rib ? <Check size={13} color="var(--success)" /> : <Copy size={13} />}
                      {copied === a.rib ? tx('Copié') : tx('Copier')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div style={{ fontSize: 12, padding: 10, borderRadius: 10, background: 'var(--bg)', border: '1px solid var(--border)', marginBottom: 12 }}>
              {tx('Faites un virement au compte de Sellio, puis indiquez sa référence ci-dessous.')}{' '}
              {ribLink && <a href={ribLink} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--brand)', fontWeight: 600 }}>{tx('Demander le RIB sur WhatsApp')}</a>}
            </div>
          )}
          <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('Référence du virement')}</label>
          <input value={ref} onChange={(e) => setRef(e.target.value)} maxLength={100} style={{ ...field, marginTop: 4 }} />
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 10 }}>{tx('Les soldes ne sont pas remboursables.')}</div>
          {error && <div role="alert" style={{ fontSize: 13, color: 'var(--destructive)', marginTop: 10 }}>{error}</div>}
          <button onClick={send} disabled={busy} style={{ width: '100%', marginTop: 14, height: 42, borderRadius: 10, border: 0, background: 'var(--brand)', color: '#fff', fontWeight: 700, cursor: busy ? 'wait' : 'pointer', opacity: busy ? 0.7 : 1 }}>
            {busy ? tx('Envoi…') : tx('Envoyer')}
          </button>
        </>)}
      </div>
    </div>
  )
}
