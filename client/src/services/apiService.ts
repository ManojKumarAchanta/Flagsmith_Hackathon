const configuredBase = import.meta.env.VITE_API_BASE_URL as string | undefined
export const isApiConfigured = Boolean(configuredBase)

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const base = configuredBase?.replace(/\/$/, '') ?? '/svc/v1'
  const headers = new Headers(init.headers)
  headers.set('Content-Type', 'application/json')
  const token = localStorage.getItem('stage-token')
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const response = await fetch(`${base}${path}`, { ...init, headers })
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: string } | null
    throw new Error(body?.error ?? `API request failed (${response.status})`)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}
