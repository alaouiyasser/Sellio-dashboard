'use client'

// « Équipe → Utilisateurs »: the merchant's users. Add one (name, phone, role, permissions, share of the orders to
// call), send her the invite link on WhatsApp, change her role and permissions, reset her password or remove her.
// Each user takes a place whatever her role: the free ones, then places bought in Facturation (never from a
// balance). Her results are in « Performance ».
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Copy, KeyRound, Loader2, MessageCircle, Smartphone, Trash2, UserPlus, X, RefreshCw, Power, ShoppingCart, Pencil, BarChart3 } from 'lucide-react'
import { toast } from 'sonner'
import PageHeader from '@/components/layout/PageHeader'
import Badge from '@/components/confirm/Badge'
import { tx } from '@/lib/i18n'
import { teamApi, inviteLink, ApiError, type Member, type TeamOverview, type MemberInput } from '@/lib/confirm-api'
import {
  BUY_SEAT_HREF, MEMBER_STATUS, PERMISSION_KEYS, PERMISSION_LABEL, ROLE_DEFAULTS, ROLE_KEYS, ROLE_LABEL, credentialsText, inviteText, newPassword, roleKey, seatSummary, sortPerms,
  visibleMembers, waHref, type PermissionKey, type RoleKey,
} from '@/lib/confirm'
import EquipeTabs from '@/components/team/EquipeTabs'
import { fmtDate } from '@/lib/tz'
import LiveBoard from '@/components/confirm/LiveBoard'

type Invite = { member: Member; token: string }
type Creds = { member: Member; password: string }

export default function TeamPage() {
  const [data, setData] = useState<TeamOverview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [invite, setInvite] = useState<Invite | null>(null)
  const [editing, setEditing] = useState<Member | null>(null)
  const [creds, setCreds] = useState<Creds | null>(null)
  const [pwdFor, setPwdFor] = useState<Member | null>(null)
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
      <PageHeader title={tx('Équipe')} subtitle={tx('Créez le compte de chaque utilisateur (son numéro et un mot de passe) : il se connecte à l’app Confirmation et voit seulement ce que son rôle permet.')} />
      <EquipeTabs />
      <div className="mx-auto max-w-4xl space-y-4 px-4 pt-3 md:px-6">
        {error && <p className="rounded-xl border border-border bg-card p-4 text-sm">{error} <button type="button" onClick={load} className="font-semibold text-brand underline">{tx('Réessayer')}</button></p>}
        {!data && !error && <div className="flex justify-center py-16"><Loader2 className="animate-spin text-muted-foreground" /></div>}

        {data && (
          <>
            <LiveBoard />
            <section className="grid gap-3 md:grid-cols-2">
              <div className="rounded-2xl border border-border bg-card p-4">
                <p className="flex items-center gap-2 font-semibold"><Smartphone size={18} className="text-brand" />{tx('App Confirmation')}</p>
                <p className="mt-1 text-sm text-muted-foreground">{tx('Elle s’ouvre aussi depuis « Confirmation » dans le menu, et s’installe sur le téléphone comme une app à part, avec sa propre connexion. Chaque utilisateur voit seulement ses onglets (appels, emballage, suivi, retours).')}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a href="/confirm" className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-brand-foreground">{tx('Ouvrir la confirmation')}</a>
                  <button type="button" onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}/confirm`); toast.success(tx('Lien copié')) }}
                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold"><Copy size={15} />{tx('Copier le lien')}</button>
                </div>
              </div>
              <div className="rounded-2xl border border-border bg-card p-4">
                <p className="font-semibold">{tx('Prix')}</p>
                {seat?.price == null
                  ? <p className="mt-1 text-sm">{tx('Les utilisateurs sont gratuits.')}</p>
                  : <p className="mt-1 text-sm">{tx('{0} utilisateur(s) gratuit(s), puis {1} DH par place et par mois pour chaque utilisateur en plus, quel que soit son rôle. Les places se paient dans Facturation, avec vos autres options.', [seat.free, seat.price])}</p>}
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
                <p className="font-semibold">{tx('Utilisateurs')} ({members.length})</p>
                <button type="button" onClick={() => setAdding(true)} className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-brand-foreground"><UserPlus size={16} />{tx('Ajouter')}</button>
              </div>
              {members.length === 0
                ? <p className="p-6 text-center text-sm text-muted-foreground">{tx('Aucun utilisateur. Ajoutez le premier : vous lui donnez son numéro et son mot de passe.')}</p>
                : <ul className="divide-y divide-border">{members.map((m) => <MemberRow key={m.id} m={m} onChanged={load} onInvite={setInvite} onEdit={setEditing} onPassword={setPwdFor} />)}</ul>}
              <ShareNote members={members} />
            </section>
          </>
        )}
      </div>

      {adding && data && <AddDialog data={data} onClose={() => setAdding(false)} onAdded={(r) => { setAdding(false); if (r.password) setCreds({ member: r.member, password: r.password }); else setInvite(r); load() }} />}
      {pwdFor && <PasswordDialog m={pwdFor} onClose={() => setPwdFor(null)} onDone={(c) => { setPwdFor(null); setCreds(c); load() }} />}
      {creds && <CredsDialog creds={creds} shop={shop} onClose={() => setCreds(null)} />}
      {invite && <InviteDialog invite={invite} shop={shop} onClose={() => setInvite(null)} />}
      {editing && <EditDialog m={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load() }} />}
    </div>
  )
}

function MemberRow({ m, onChanged, onInvite, onEdit, onPassword }: { m: Member; onChanged: () => void; onInvite: (i: Invite) => void; onEdit: (m: Member) => void; onPassword: (m: Member) => void }) {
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
        <p className="mt-2 flex flex-wrap items-center gap-1.5 text-sm">
          <Badge tone="brand">{tx(ROLE_LABEL[roleKey(m.role)])}</Badge>
          {m.order_share != null && m.order_share > 0 && <Badge tone="muted">{tx('{0} % des commandes', [m.order_share])}</Badge>}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{permsOf(m).map((p) => tx(PERMISSION_LABEL[p])).join(' · ')}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Action icon={<Pencil size={15} />} label={tx('Modifier')} onClick={() => onEdit(m)} />
        <Link href={`/equipe/performance/${m.id}`} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium"><BarChart3 size={15} />{tx('Performance')}</Link>
        {m.status === 'invited' && <Action icon={<RefreshCw size={15} />} label={tx('Nouveau lien')} busy={busy === 'invite'} onClick={async () => { const r = await run('invite', () => teamApi.reinvite(m.id)); if (r) onInvite(r as Invite) }} />}
        {m.status !== 'disabled' && <Action icon={<KeyRound size={15} />} label={m.status === 'invited' ? tx('Donner un mot de passe') : tx('Nouveau mot de passe')} onClick={() => onPassword(m)} />}
        {m.status === 'suspended' && <Action icon={<Power size={15} />} label={tx('Réactiver')} busy={busy === 'react'} onClick={() => run('react', () => teamApi.reactivate(m.id), 'Compte réactivé')} />}
        {confirmDelete
          ? <span className="inline-flex items-center gap-2 rounded-lg bg-destructive/10 px-2 py-1 text-sm">
              {tx('Supprimer {0} ?', [m.display_name])}
              <button type="button" disabled={busy === 'del'} onClick={() => run('del', async () => { const r = await teamApi.remove(m.id); if (r.seatKept) toast.message(tx('Sa place reste à vous jusqu’à sa date de fin : vous pouvez la donner à un autre utilisateur.')); return r }, 'Utilisateur supprimé')} className="h-8 rounded-md bg-destructive px-3 font-semibold text-white">{tx('Oui, supprimer')}</button>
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

function AddDialog({ data, onClose, onAdded }: { data: TeamOverview; onClose: () => void; onAdded: (r: Invite & { password?: string }) => void }) {
  const [name, setName] = useState('')
  const [password, setPassword] = useState(() => newPassword())
  const [phone, setPhone] = useState('')
  const [access, setAccess] = useState<Access>({ role: 'confirmation', perms: [...ROLE_DEFAULTS.confirmation], share: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const free = !data.pricing.billed || (data.seats.freeLeft ?? 0) > 0
  // The paid place she will take (the one paid the longest), when no free place is left.
  const place = free ? null : [...data.seats.paid].filter((p) => p.active && !p.member).sort((a, b) => b.paid_until.localeCompare(a.paid_until))[0] ?? null
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true); setError(null)
    const body = accessBody(access)
    if (!body.permissions?.length) { setError(tx('Choisissez au moins une permission.')); setBusy(false); return }
    try { onAdded(await teamApi.add({ name, phone, password: password.trim(), ...body })) }
    catch (err) { setError(err instanceof ApiError ? tx(err.message) : tx('Ajout impossible, réessayez.')); setBusy(false) }
  }
  if (!data.seats.canAdd) return (
    <Modal title={tx('Ajouter un utilisateur')} onClose={onClose}>
      <p className="text-sm">{tx('Aucune place disponible. Achetez une place dans Facturation : elle se paie avec vos autres options, dans le même virement. Une fois votre virement vérifié par l’équipe Sellio, ajoutez votre utilisateur ici.')}</p>
      <p className="mt-2 text-sm text-muted-foreground">{tx('{0} DH par place et par mois, de 1 à 12 mois.', [data.pricing.seatPriceDh])}</p>
      {data.seats.pending.length > 0 && <p className="mt-3 rounded-lg bg-warning/15 p-3 text-sm">{tx('Un paiement de places est déjà en attente de vérification.')}</p>}
      <Link href={BUY_SEAT_HREF} className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand font-semibold text-brand-foreground"><ShoppingCart size={16} />{tx('Acheter une place')}</Link>
    </Modal>
  )
  return (
    <Modal title={tx('Ajouter un utilisateur')} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <label className="block text-sm font-medium">{tx('Nom')}
          <input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3" />
        </label>
        <label className="block text-sm font-medium">{tx('Numéro de téléphone (son identifiant de connexion)')}
          <input required type="tel" inputMode="tel" dir="ltr" placeholder="06 12 34 56 78" value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3" />
        </label>
        <PasswordField value={password} onChange={setPassword} />
        <AccessFields value={access} onChange={setAccess} />
        {free
          ? <p className="rounded-lg bg-success/10 p-3 text-sm">{tx('Cet utilisateur est gratuit.')}</p>
          : <p className="rounded-lg bg-muted p-3 text-sm">{place ? tx('Il prend une de vos places payées (jusqu’au {0}). Rien n’est prélevé.', [fmtDate(place.paid_until)]) : tx('Il prend une de vos places payées. Rien n’est prélevé.')}</p>}
        {error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
        <button type="submit" disabled={busy} className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand font-semibold text-brand-foreground disabled:opacity-60">
          {busy && <Loader2 size={16} className="animate-spin" />}{tx('Ajouter')}
        </button>
      </form>
    </Modal>
  )
}

/** Her password, chosen by the merchant or made for him (8 easy characters). */
function PasswordField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="block text-sm font-medium">{tx('Mot de passe')}
      <span className="mt-1 flex gap-2">
        <input required minLength={6} maxLength={72} autoComplete="new-password" dir="ltr" value={value} onChange={(e) => onChange(e.target.value)}
          className="h-11 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 font-mono" />
        <button type="button" onClick={() => onChange(newPassword())} aria-label={tx('Générer un autre mot de passe')}
          className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-semibold"><RefreshCw size={15} />{tx('Générer')}</button>
      </span>
      <span className="mt-1 block text-xs font-normal text-muted-foreground">{tx('6 caractères au moins. Vous le voyez une seule fois, à la fin.')}</span>
    </label>
  )
}

function PasswordDialog({ m, onClose, onDone }: { m: Member; onClose: () => void; onDone: (c: Creds) => void }) {
  const [password, setPassword] = useState(() => newPassword())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true); setError(null)
    try { onDone(await teamApi.setPassword(m.id, password.trim())) }
    catch (err) { setError(err instanceof ApiError ? tx(err.message) : tx('Enregistrement impossible, réessayez.')); setBusy(false) }
  }
  return (
    <Modal title={tx('Mot de passe de {0}', [m.display_name])} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm text-muted-foreground">{m.status === 'invited'
          ? tx('Son compte s’ouvre tout de suite avec ce mot de passe : plus besoin du lien.')
          : tx('L’ancien mot de passe ne marche plus, et ses téléphones connectés sont déconnectés.')}</p>
        <PasswordField value={password} onChange={setPassword} />
        {error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
        <button type="submit" disabled={busy} className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand font-semibold text-brand-foreground disabled:opacity-60">
          {busy && <Loader2 size={16} className="animate-spin" />}{tx('Enregistrer')}
        </button>
      </form>
    </Modal>
  )
}

/** Her login to give her: the app link, her number, her password, shown once. */
function CredsDialog({ creds, shop, onClose }: { creds: Creds; shop: string; onClose: () => void }) {
  const link = `${typeof window !== 'undefined' ? window.location.origin : 'https://app.sellioagency.com'}/confirm/login`
  const text = credentialsText(creds.member.display_name, shop, link, creds.member.phone, creds.password)
  const wa = waHref(creds.member.phone, text)
  const row = 'flex items-center justify-between gap-3 border-t border-border py-2 text-sm first:border-t-0'
  return (
    <Modal title={tx('Compte de {0}', [creds.member.display_name])} onClose={onClose}>
      <p className="text-sm text-muted-foreground">{tx('Donnez-lui ces informations : elle se connecte à l’app Confirmation avec son numéro et ce mot de passe.')}</p>
      <div className="mt-3 rounded-lg bg-muted px-3 py-1">
        <p className={row}><span className="text-muted-foreground">{tx('Lien')}</span><span className="truncate font-mono text-xs" dir="ltr">{link}</span></p>
        <p className={row}><span className="text-muted-foreground">{tx('Identifiant')}</span><b dir="ltr">{creds.member.phone}</b></p>
        <p className={row}><span className="text-muted-foreground">{tx('Mot de passe')}</span><b className="font-mono text-base" dir="ltr">{creds.password}</b></p>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="flex h-11 items-center justify-center gap-2 rounded-lg bg-[#25D366] font-semibold text-white"><MessageCircle size={18} />{tx('Envoyer sur WhatsApp')}</a>}
        <button type="button" onClick={() => { navigator.clipboard?.writeText(text); toast.success(tx('Message copié')) }} className="flex h-11 items-center justify-center gap-2 rounded-lg border border-border font-semibold"><Copy size={16} />{tx('Copier')}</button>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">{tx('Ce mot de passe ne s’affiche qu’une fois. Oublié ? « Nouveau mot de passe » en donne un autre.')}</p>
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

// ─── Role, permissions, share of the orders to call ──────────────────────────────────────────────────────────────

type Access = { role: RoleKey; perms: PermissionKey[]; share: string }
const permsOf = (m: Member): PermissionKey[] => (m.permissions?.length ? sortPerms(m.permissions) : m.can_ship ? ['confirm', 'edit_order', 'ship'] : ['confirm', 'edit_order'])
const accessOf = (m: Member): Access => ({ role: roleKey(m.role), perms: permsOf(m), share: m.order_share != null ? String(m.order_share) : '' })
function accessBody(a: Access): MemberInput {
  const share = a.perms.includes('confirm') && a.share.trim() !== '' ? Number(a.share) : null
  return { role: a.role, permissions: sortPerms(a.perms), share: share != null && Number.isFinite(share) ? Math.round(share) : null }
}

/** Role (sets its default permissions), each permission, and the share of the orders to call. */
function AccessFields({ value, onChange }: { value: Access; onChange: (a: Access) => void }) {
  const toggle = (p: PermissionKey) => onChange({ ...value, perms: value.perms.includes(p) ? value.perms.filter((x) => x !== p) : sortPerms([...value.perms, p]) })
  return (
    <div className="space-y-3">
      <label className="block text-sm font-medium">{tx('Rôle')}
        <select value={value.role} onChange={(e) => { const role = e.target.value as RoleKey; onChange({ ...value, role, perms: [...ROLE_DEFAULTS[role]] }) }}
          className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3">
          {ROLE_KEYS.map((r) => <option key={r} value={r}>{tx(ROLE_LABEL[r])}</option>)}
        </select>
      </label>
      <fieldset className="space-y-2 rounded-lg border border-border p-3">
        <legend className="px-1 text-sm font-medium">{tx('Permissions')}</legend>
        {PERMISSION_KEYS.map((p) => (
          <label key={p} className="flex cursor-pointer items-start gap-2 text-sm">
            <input type="checkbox" checked={value.perms.includes(p)} onChange={() => toggle(p)} className="mt-0.5 h-4 w-4 accent-[var(--brand)]" />
            {tx(PERMISSION_LABEL[p])}
          </label>
        ))}
      </fieldset>
      {value.perms.includes('confirm') && (
        <label className="block text-sm font-medium">{tx('Part des commandes à appeler (%)')}
          <input inputMode="numeric" value={value.share} onChange={(e) => onChange({ ...value, share: e.target.value.replace(/[^0-9]/g, '').slice(0, 3) })} placeholder={tx('Vide : file partagée')}
            className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3" />
          <span className="mt-1 block text-xs font-normal text-muted-foreground">{tx('Les commandes sont réparties entre les utilisateurs qui ont une part. Une commande non ouverte en 30 minutes revient à tout le monde.')}</span>
        </label>
      )}
    </div>
  )
}

function EditDialog({ m, onClose, onSaved }: { m: Member; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(m.display_name)
  const [access, setAccess] = useState<Access>(() => accessOf(m))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    const body = accessBody(access)
    if (!body.permissions?.length) { setError(tx('Choisissez au moins une permission.')); return }
    setBusy(true); setError(null)
    try { await teamApi.update(m.id, { name, ...body }); toast.success(tx('Enregistré')); onSaved() }
    catch (err) { setError(err instanceof ApiError ? tx(err.message) : tx('Action impossible, réessayez.')); setBusy(false) }
  }
  return (
    <Modal title={tx('Modifier {0}', [m.display_name])} onClose={onClose}>
      <form onSubmit={submit} className="max-h-[75dvh] space-y-3 overflow-y-auto">
        <label className="block text-sm font-medium">{tx('Nom')}
          <input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3" />
        </label>
        <AccessFields value={access} onChange={setAccess} />
        {error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
        <button type="submit" disabled={busy} className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand font-semibold text-brand-foreground disabled:opacity-60">
          {busy && <Loader2 size={16} className="animate-spin" />}{tx('Enregistrer')}
        </button>
      </form>
    </Modal>
  )
}

/** The shares as they add up today (a hint when they do not make 100 %). */
function ShareNote({ members }: { members: Member[] }) {
  const withShare = members.filter((m) => m.status !== 'disabled' && (m.order_share ?? 0) > 0)
  if (!withShare.length) return null
  const sum = withShare.reduce((s, m) => s + (m.order_share ?? 0), 0)
  return (
    <p className="border-t border-border p-4 text-xs text-muted-foreground">
      {tx('Répartition des commandes à appeler')} : {withShare.map((m) => `${m.display_name} ${Math.round(((m.order_share ?? 0) / sum) * 100)} %`).join(' · ')}
      {sum !== 100 && <> · {tx('Les parts sont ramenées à 100 %.')}</>}
    </p>
  )
}
