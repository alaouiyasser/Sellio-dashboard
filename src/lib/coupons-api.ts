// Codes promo API: /api/coupons (sellio/apps/api/src/routes/coupons.routes.ts). Types and rules: lib/coupons.ts.
import { tx } from './i18n'
import { authFetch } from './api-fetch'
import { API_BASE } from './auth-client'
import type { Coupon, CouponList, CouponOrder, OrderCoupon } from './coupons'

export class CouponsApiError extends Error {
  constructor(public status: number, message: string, public field?: string) { super(message) }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await authFetch(`${API_BASE}/api/coupons${path}`, {
    credentials: 'include', ...init,
    headers: init?.body == null ? init?.headers : { 'Content-Type': 'application/json', ...init.headers },
  })
  const data = await res.json().catch(() => ({})) as { success?: boolean; error?: string; field?: string }
  if (res.status === 429) throw new CouponsApiError(429, tx('Trop de demandes : réessayez dans une minute'))
  if (!res.ok || data?.success === false) {
    throw new CouponsApiError(res.status, (typeof data?.error === 'string' && data.error) || tx('Erreur ({0})', [res.status]), typeof data?.field === 'string' ? data.field : undefined)
  }
  return data as unknown as T
}

const id = (s: string) => encodeURIComponent(s)

export const couponsApi = {
  list: () => call<CouponList>(''),
  create: (body: Record<string, unknown>) => call<{ coupon: Omit<Coupon, 'state' | 'stats'> }>('', { method: 'POST', body: JSON.stringify(body) }),
  update: (couponId: string, body: Record<string, unknown>) => call<{ coupon: Omit<Coupon, 'state' | 'stats'> }>(`/${id(couponId)}`, { method: 'PUT', body: JSON.stringify(body) }),
  remove: (couponId: string) => call<{ deleted: boolean; paused: boolean }>(`/${id(couponId)}`, { method: 'DELETE' }),
  orders: (couponId: string) => call<{ orders: CouponOrder[] }>(`/${id(couponId)}/orders`),
  ofOrder: (orderId: string) => call<{ coupon: OrderCoupon | null }>(`/order/${id(orderId)}`),
}
