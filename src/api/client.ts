import axios from 'axios'
import type { ErrorResponse } from '../types/api'

export const TOKEN_KEY = 'orderly_token'
export const LOCAL_ID_KEY = 'orderly_local_id'

export interface PagedList<T> {
  content?: T[] | null
  totalPages?: number
  page?: { totalPages?: number }
  _embedded?: Record<string, unknown>
}

export function extractList<T>(data: T[] | PagedList<T> | null | undefined): T[] {
  const embedded = data && !Array.isArray(data) && data._embedded
    ? Object.values(data._embedded).find(Array.isArray) as T[] | undefined
    : undefined
  const list = Array.isArray(data) ? data : data?.content ?? embedded ?? []
  return Array.isArray(list) ? list.filter((item): item is T => item != null) : []
}

/** Loads every page returned by a Spring Page response; plain array endpoints remain a single request. */
export async function fetchAllPages<T>(fetchPage: (page: number) => Promise<T[] | PagedList<T>>): Promise<T[]> {
  const firstPage = await fetchPage(0)
  const results = extractList(firstPage)
  if (Array.isArray(firstPage)) return results

  const totalPages = firstPage.totalPages ?? firstPage.page?.totalPages ?? 1
  if (!Number.isInteger(totalPages) || totalPages <= 1) return results

  for (let page = 1; page < totalPages; page += 1) {
    results.push(...extractList(await fetchPage(page)))
  }
  return results
}

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '',
  timeout: 10_000,
  headers: { 'Content-Type': 'application/json' },
})

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) config.headers.Authorization = `Bearer ${token}`
  const localId = localStorage.getItem(LOCAL_ID_KEY)
  if (localId) config.headers['X-Local-Id'] = localId
  return config
})

apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      const requestUrl = error.config?.url || ''
      if (!/\/auth\/login(?:\?|$)/.test(requestUrl)) {
        localStorage.removeItem(TOKEN_KEY)
        localStorage.removeItem(LOCAL_ID_KEY)
        window.dispatchEvent(new Event('auth:expired'))
      }
    }
    return Promise.reject(error)
  },
)

export function parseApiError(error: unknown): string {
  if (axios.isAxiosError(error) && (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT')) {
    return 'La solicitud tardó demasiado. Inténtalo de nuevo.'
  }
  if (axios.isAxiosError<ErrorResponse | { error?: string; message?: string; validationErrors?: Record<string, string> }>(error)) {
    const body = error.response?.data
    if (body && typeof body === 'object') {
      const payload = body as Partial<ErrorResponse> & { error?: string; message?: string; validationErrors?: Record<string, string> }
      const messages = payload.validationErrors
      const details = messages && Object.entries(messages).map(([field, message]) => `${field}: ${message}`).join('; ')
      const message = payload.message || payload.error
      if (message && details) return `${message}: ${details}`
      if (message) return message
      if (details) return details
    }
    if (!error.response) return 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.'
    return error.message || 'No se pudo completar la solicitud.'
  }
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
}
