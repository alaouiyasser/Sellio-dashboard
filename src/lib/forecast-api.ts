// Prévisions API: GET /api/forecast (sellio/apps/api/src/routes/forecast.routes.ts). Types and helpers: lib/forecast.ts.
import { tx } from './i18n'
import { authFetch } from './api-fetch'
import { API_BASE } from './auth-client'
import { forecastQuery, type Forecast, type Horizon, type StockSettings } from './forecast'

export class ForecastApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

export async function fetchForecast(horizon: Horizon, settings: StockSettings, signal?: AbortSignal): Promise<Forecast> {
  const res = await authFetch(`${API_BASE}/api/forecast${forecastQuery(horizon, settings)}`, { credentials: 'include', signal })
  const data = await res.json().catch(() => ({})) as { success?: boolean; error?: string }
  if (res.status === 429) throw new ForecastApiError(429, tx('Trop de demandes : réessayez dans une minute'))
  if (!res.ok || data?.success === false) {
    throw new ForecastApiError(res.status, (typeof data?.error === 'string' && data.error) || tx('Erreur ({0})', [res.status]))
  }
  return data as unknown as Forecast
}
