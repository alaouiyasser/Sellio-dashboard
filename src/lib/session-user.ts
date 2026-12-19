// The signed-in merchant in a client component, without a network round trip on every page.
// supabase.auth.getUser() asks Supabase Auth over the network each time (≈ 100–400 ms from Morocco), and the
// shell plus each page called it before loading anything: two serial round trips per page change. The
// session in the browser already holds the user; data stays protected by RLS on every query, and the
// proxy (src/proxy.ts) still checks the user with getUser() on every navigation. No session → getUser().
// Never use this on the server: there, getUser() is the check.
type AuthLike = {
  auth: {
    getSession: () => Promise<{ data: { session: { user: unknown } | null } }>
    getUser: () => Promise<{ data: { user: unknown } }>
  }
}

export async function sessionUser<C extends AuthLike>(client: C): Promise<Awaited<ReturnType<C['auth']['getUser']>>> {
  type R = Awaited<ReturnType<C['auth']['getUser']>>
  try {
    const { data } = await client.auth.getSession()
    if (data.session?.user) return { data: { user: data.session.user }, error: null } as unknown as R
  } catch { /* fall back to the network check */ }
  return client.auth.getUser() as Promise<R>
}
