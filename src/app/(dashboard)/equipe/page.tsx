'use client'

// « Équipe »: the merchant's confirmatrices. Add one (name + phone), send her the invite link on WhatsApp, follow
// her work (calls, confirmations, and what became of the orders she confirmed), pause her right to send parcels,
// reset her password or remove her. The seat price comes from the API (founder admin), never from this page.
// An extra confirmatrice needs a paid place, bought in Facturation with the other options (never from a balance).
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Copy, KeyRound, Loader2, MessageCircle, Smartphone, Trash2, UserPlus, X, RefreshCw, Power, ShoppingCart } from 'lucide-react'
import { toast } from 'sonner'
import PageHeader from '@/components/layout/PageHeader'
import Badge from '@/components/confirm/Badge'
import { tx } from '@/lib/i18n'
import { teamApi, inviteLink, ApiError, type Member, type TeamOverview, type PersonStats } from '@/lib/confirm-api'
import { BUY_SEAT_HREF, MEMBER_STATUS, inviteText, seatSummary, visibleMembers, waHref } from '@/lib/confirm'
import { fmtDate } from '@/lib/tz'

type Invite = { member: Member; token: string }
const PERIODS = [{ days: 7, label: '7 jours' }, { days: 30, label: '30 jours' }, { days: 90, label: '90 jours' }] as const

export default function TeamPage() {
  const [data, setData] = useState<TeamOverview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [invite, setInvite] = useState<Invite | null>(null)
  const [shop, setShop] = useState('')

  const load = useCallback(async () => {
    try { setData(await teamApi.overview()); setError(null) }
    catch (e) { setError(e instanceof ApiError ? tx(e.message) : tx('Pas de connexion. Réessayez.')) }
  }, [])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    import('@/lib/supabase').then(async ({ createClient }) => {
      const db = createClient()
      const { data: { user } } = await db.auth.getUser()
      if (!user) return
      const { data: t } = await db.from('tenants').select('company_name, name').eq('id', user.id).maybeSingle()
      setShop(String(t?.company_name || t?.name || ''))
    }).catch(() => {})
  }, [])

  const members = data ? visibleMembers(data.members) : []
  const seat = data ? seatSummary(data.pricing) : null

  return (
    <div className="pb-16">
      <PageHeader title={tx('Équipe')} subtitle={tx('Vos confirmatrices confirment les commandes depuis leur téléphone avec Sellio Confirm.')} />
      <div className="mx-auto max-w-4xl space-y-4 px-4 pt-3 md:px-6">
        {error && <p className="rounded-xl border border-border bg-card p-4 text-sm">{error} <button type="button" onClick={load} className="font-semibold text-brand underline">{tx('Réessayer')}</button></p>}
        {!data && !error && <div className="flex justify-center py-16"><Loader2 className="animate-spin text-muted-foreground" /></div>}

        {data && (
          <>
            <section className="grid gap-3 md:grid-cols-2">
              <div className="rounded-2xl border border-border bg-card p-4">
                <p className="flex items-center gap-2 font-semibold"><Smartphone size={18} className="text-brand" />Sellio Confirm</p>
                <p className="mt-1 text-sm text-muted-foreground">{tx('L’app de confirmation sur téléphone : la file des commandes à appeler, Appeler et WhatsApp en un geste, Confirmer en un geste. Vous pouvez l’utiliser vous aussi.')}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a href="/confirm" className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-brand-foreground">{tx('Ouvrir Sellio Confirm')}</a>
                  <button type="button" onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}/confirm`); toast.success(tx('Lien copié')) }}
                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold"><Copy size={15} />{tx('Copier le lien')}</button>
                </div>
              </div>
              <div className="rounded-2xl border border-border bg-card p-4">
                <p className="font-semibold">{tx('Prix')}</p>
                {seat?.price == null
                  ? <p className="mt-1 text-sm">{tx('Les confirmatrices sont gratuites.')}</p>
                  : <p className="mt-1 text-sm">{tx('{0} confirmatrice(s) gratuite(s), puis {1} DH par place et par mois pour chaque confirmatrice en plus. Les places se paient dans Facturation, avec vos autres options.', [seat.free, seat.price])}</p>}
                {data.pricing.billed && (
                  <>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {tx('Places gratuites restantes')} : <b>{data.seats.freeLeft ?? 0}</b> · {tx('Places payées libres')} : <b>{data.seats.openPaid}</b>
                    </p>
                    {data.seats.pending.map((t) => (
                      <p key={t.id} className="mt-2 rounded-lg bg-warning/15 p-2 text-sm">{tx('Paiement de {0} place(s) en attente de vérification par l’équipe Sellio.', [t.newSeats + t.renewSeats])}</p>
                    ))}
                    <Link href={BUY_SEAT_HREF} className="mt-3 inline-flex h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold"><ShoppingCart size={15} />{tx('Acheter une place')}</Link>
                  </>
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-border bg-card">
              <div className="flex items-center justify-between gap-2 border-b border-border p-4">
                <p className="font-semibold">{tx('Confirmatrices')} ({members.length})</p>
                <button type="button" onClick={() => setAdding(true)} className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-brand-foreground"><UserPlus size={16} />{tx('Ajouter')}</button>
              </div>
              {members.length === 0
                ? <p className="p-6 text-center text-sm text-muted-foreground">{tx('Aucune confirmatrice. Ajoutez la première : elle reçoit un lien pour installer l’app.')}</p>
                : <ul className="divide-y divide-border">{members.map((m) => <MemberRow key={m.id} m={m} onChanged={load} onInvite={setInvite} />)}</ul>}
            </section>

            <Stats members={data.members} />
          </>
        )}
      </div>

      {adding && data && <AddDialog data={data} onClose={() => setAdding(false)} onAdded={(r) => { setAdding(false); setInvite(r); load() }} />}
      {invite && <InviteDialog invite={invite} shop={shop} onClose={() => setInvite(null)} />}
    </div>
  )
}

function MemberRow({ m, onChanged, onInvite }: { m: Member; onChanged: () => void; onInvite: (i: Invite) => void }) {
  const [busy, setBusy] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const st = MEMBER_STATUS[m.status] ?? MEMBER_STATUS.active!
  async function run(key: string, fn: () => Promise<unknown>, done?: string) {
    if (busy) return
    setBusy(key)
    try { const r = await fn(); if (done) toast.success(tx(done)); onChanged(); return r }
    catch (e) { toast.error(e instanceof ApiError ? tx(e.message) : tx('Action impossible, réessayez.')) }
    finally { setBusy(null) }
  }
  return (
    <li className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 font-semibold">{m.display_name}<Badge tone={st.tone}>{tx(st.label)}</Badge>
          {m.seat_free ? <Badge tone="muted">{tx('Gratuite')}</Badge> : m.paid_until && <Badge tone="muted">{tx('Place jusqu’au {0}', [fmtDate(m.paid_until)])}</Badge>}
        </p>
        {m.status === 'suspended' && (
          <p className="mt-1 text-sm text-destructive">{tx('Sa place n’est plus payée.')} <Link href={BUY_SEAT_HREF} className="font-semibold underline">{tx('Renouveler dans Facturation')}</Link></p>
        )}
        <p className="mt-0.5 text-sm text-muted-foreground" dir="ltr">{m.phone}</p>
        {m.last_seen_at && <p className="text-xs text-muted-foreground">{tx('Vue le {0}', [new Date(m.last_seen_at).toLocaleString(undefined, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })])}</p>}
        <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={m.can_ship} disabled={busy === 'ship'} onChange={(e) => run('ship', () => teamApi.update(m.id, { canShip: e.target.checked }), 'Enregistré')} className="h-4 w-4 accent-[var(--brand)]" />
          {tx('Peut envoyer les commandes au livreur (1 action par colis)')}
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        {m.status === 'invited' && <Action icon={<RefreshCw size={15} />} label={tx('Nouveau lien')} busy={busy === 'invite'} onClick={async () => { const r = await run('invite', () => teamApi.reinvite(m.id)); if (r) onInvite(r as Invite) }} />}
        {m.status === 'active' && <Action icon={<KeyRound size={15} />} label={tx('Nouveau mot de passe')} busy={busy === 'pwd'} onClick={async () => { const r = await run('pwd', () => teamApi.resetPassword(m.id)); if (r) onInvite(r as Invite) }} />}
        {m.status === 'suspended' && <Action icon={<Power size={15} />} label={tx('Réactiver')} busy={busy === 'react'} onClick={() => run('react', () => teamApi.reactivate(m.id), 'Compte réactivé')} />}
        {confirmDelete
          ? <span className="inline-flex items-center gap-2 rounded-lg bg-destructive/10 px-2 py-1 text-sm">
              {tx('Supprimer {0} ?', [m.display_name])}
              <button type="button" disabled={busy === 'del'} onClick={() => run('del', async () => { const r = await teamApi.remove(m.id); if (r.seatKept) toast.message(tx('Sa place reste à vous jusqu’à sa date de fin : vous pouvez la donner à une autre confirmatrice.')); return r }, 'Confirmatrice supprimée')} className="h-8 rounded-md bg-destructive px-3 font-semibold text-white">{tx('Oui, supprimer')}</button>
              <button type="button" onClick={() => setConfirmDelete(false)} className="h-8 rounded-md border border-border px-3">{tx('Non')}</button>
            </span>
          : <Action icon={<Trash2 size={15} />} label={tx('Supprimer')} danger onClick={() => setConfirmDelete(true)} />}
      </div>
    </li>
  )
}

function Action({ icon, label, onClick, busy, danger }: { icon: React.ReactNode; label: string; onClick: () => void; busy?: boolean; danger?: boolean }) {
  return (
    <button type="button" disabled={busy} onClick={onClick} className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium disabled:opacity-60 ${danger ? 'border-destructive/40 text-destructive' : 'border-border'}`}>
      {busy ? <Loader2 size={15} className="animate-spin" /> : icon}{label}
    </button>
  )
}

function AddDialog({ data, onClose, onAdded }: { data: TeamOverview; onClose: () => void; onAdded: (r: Invite) => void }) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [canShip, setCanShip] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const free = !data.pricing.billed || (data.seats.freeLeft ?? 0) > 0
  // The paid place she will take (the one paid the longest), when no free place is left.
  const place = free ? null : [...data.seats.paid].filter((p) => p.active && !p.member).sort((a, b) => b.paid_until.localeCompare(a.paid_until))[0] ?? null
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true); setError(null)
    try { onAdded(await teamApi.add({ name, phone, canShip })) }
    catch (err) { setError(err instanceof ApiError ? tx(err.message) : tx('Ajout impossible, réessayez.')); setBusy(false) }
  }
  if (!data.seats.canAdd) return (
    <Modal title={tx('Ajouter une confirmatrice')} onClose={onClose}>
      <p className="text-sm">{tx('Aucune place disponible. Achetez une place dans Facturation : elle se paie avec vos autres options, dans le même virement. Une fois votre virement vérifié par l’équipe Sellio, ajoutez votre confirmatrice ici.')}</p>
      <p className="mt-2 text-sm text-muted-foreground">{tx('{0} DH par place et par mois, de 1 à 12 mois.', [data.pricing.seatPriceDh])}</p>
      {data.seats.pending.length > 0 && <p className="mt-3 rounded-lg bg-warning/15 p-3 text-sm">{tx('Un paiement de places est déjà en attente de vérification.')}</p>}
      <Link href={BUY_SEAT_HREF} className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand font-semibold text-brand-foreground"><ShoppingCart size={16} />{tx('Acheter une place')}</Link>
    </Modal>
  )
  return (
    <Modal title={tx('Ajouter une confirmatrice')} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <label className="block text-sm font-medium">{tx('Nom')}
          <input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3" />
        </label>
        <label className="block text-sm font-medium">{tx('Numéro de téléphone (son identifiant de connexion)')}
          <input required type="tel" inputMode="tel" dir="ltr" placeholder="06 12 34 56 78" value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3" />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={canShip} onChange={(e) => setCanShip(e.target.checked)} className="h-4 w-4 accent-[var(--brand)]" />
          {tx('Peut envoyer les commandes au livreur (1 action par colis)')}
        </label>
        {free
          ? <p className="rounded-lg bg-success/10 p-3 text-sm">{tx('Cette confirmatrice est gratuite.')}</p>
          : <p className="rounded-lg bg-muted p-3 text-sm">{place ? tx('Elle prend une de vos places payées (jusqu’au {0}). Rien n’est prélevé.', [fmtDate(place.paid_until)]) : tx('Elle prend une de vos places payées. Rien n’est prélevé.')}</p>}
        {error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
        <button type="submit" disabled={busy} className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand font-semibold text-brand-foreground disabled:opacity-60">
          {busy && <Loader2 size={16} className="animate-spin" />}{tx('Ajouter')}
        </button>
      </form>
    </Modal>
  )
}

function InviteDialog({ invite, shop, onClose }: { invite: Invite; shop: string; onClose: () => void }) {
  const link = inviteLink(invite.token)
  const wa = waHref(invite.member.phone, inviteText(invite.member.display_name, shop, link))
  return (
    <Modal title={tx('Lien pour {0}', [invite.member.display_name])} onClose={onClose}>
      <p className="text-sm text-muted-foreground">{tx('Envoyez-lui ce lien : elle choisit son mot de passe, puis se connecte avec son numéro. Le lien marche 7 jours, une seule fois.')}</p>
      <p className="mt-3 break-all rounded-lg bg-muted p-3 font-mono text-xs" dir="ltr">{link}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="flex h-11 items-center justify-center gap-2 rounded-lg bg-[#25D366] font-semibold text-white"><MessageCircle size={18} />{tx('Envoyer sur WhatsApp')}</a>}
        <button type="button" onClick={() => { navigator.clipboard?.writeText(link); toast.success(tx('Lien copié')) }} className="flex h-11 items-center justify-center gap-2 rounded-lg border border-border font-semibold"><Copy size={16} />{tx('Copier le lien')}</button>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">{tx('Ce lien ne s’affiche qu’une fois. Perdu ? « Nouveau lien » en donne un autre.')}</p>
    </Modal>
  )
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-md rounded-t-2xl bg-card p-5 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-lg font-bold">{title}</p>
          <button type="button" onClick={onClose} aria-label={tx('Fermer')} className="flex h-9 w-9 items-center justify-center rounded-full bg-muted"><X size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

function Stats({ members }: { members: Member[] }) {
  const [days, setDays] = useState<number>(30)
  const [stats, setStats] = useState<Record<string, PersonStats> | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    const to = new Date(), from = new Date(to.getTime() - days * 86_400_000)
    setStats(null); setFailed(false)
    teamApi.stats(from.toISOString(), to.toISOString()).then((s) => { if (alive) setStats(s) }).catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [days])
  const rows: { key: string; name: string }[] = [{ key: 'owner', name: tx('Vous') }, ...members.map((m) => ({ key: m.id, name: m.display_name }))]
  const pct = (v: number | null) => (v == null ? '—' : `${v} %`)
  return (
    <section className="rounded-2xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-4">
        <p className="font-semibold">{tx('Résultats par personne')}</p>
        <div className="flex gap-1 rounded-lg bg-muted p-1">
          {PERIODS.map((p) => (
            <button key={p.days} type="button" onClick={() => setDays(p.days)} className={`h-8 rounded-md px-3 text-sm font-medium ${days === p.days ? 'bg-card shadow-sm' : 'text-muted-foreground'}`}>{tx(p.label)}</button>
          ))}
        </div>
      </div>
      {failed && <p className="p-4 text-sm text-muted-foreground">{tx('Résultats indisponibles pour le moment.')}</p>}
      {!stats && !failed && <div className="flex justify-center p-8"><Loader2 className="animate-spin text-muted-foreground" /></div>}
      {stats && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead><tr className="text-muted-foreground">
              {['Personne', 'Appels', 'Confirmées', 'Annulées', 'Taux de confirmation', 'Livrées', 'Retournées', 'Taux de livraison'].map((h) => <th key={h} className="px-4 py-2 text-start font-medium">{tx(h)}</th>)}
            </tr></thead>
            <tbody>
              {rows.filter((r) => stats[r.key] || r.key !== 'owner').map((r) => {
                const s = stats[r.key]
                return (
                  <tr key={r.key} className="border-t border-border">
                    <td className="px-4 py-2 font-medium">{r.name}</td>
                    <td className="px-4 py-2">{s?.calls ?? 0}</td>
                    <td className="px-4 py-2">{s?.confirmed ?? 0}</td>
                    <td className="px-4 py-2">{s?.canceled ?? 0}</td>
                    <td className="px-4 py-2">{pct(s?.confirmRate ?? null)}</td>
                    <td className="px-4 py-2">{s?.delivered ?? 0}</td>
                    <td className="px-4 py-2">{s?.returned ?? 0}</td>
                    <td className="px-4 py-2">{pct(s?.deliveryRate ?? null)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="px-4 pb-4 pt-2 text-xs text-muted-foreground">{tx('Taux de livraison : parmi les commandes qu’elle a confirmées, celles livrées (hors commandes encore en route).')}</p>
        </div>
      )}
    </section>
  )
}
