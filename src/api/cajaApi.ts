import axios from 'axios'
import { apiClient, extractList, fetchAllPages, type PagedList } from './client'
import type { AbrirJornadaRequest, CerrarJornadaRequest, GastoCajaResponse, JornadaCajaResponse, PagoResponse, RegistrarGastoRequest } from '../types/caja'

function extractNestedList<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value.filter((item): item is T => item != null)
  if (value && typeof value === 'object') return extractList(value as PagedList<T>)
  return []
}

function normalizeJornada(value: unknown): JornadaCajaResponse {
  const data = value && typeof value === 'object' && !Array.isArray(value) ? value as Partial<JornadaCajaResponse> & { movimientos?: unknown; content?: unknown } : {}
  const content = extractNestedList<unknown>(data.content)[0]
  if (content && typeof content === 'object') return normalizeJornada(content)
  const movimientos = extractNestedList<unknown>(data.movimientos)
  return {
    ...data,
    pagos: extractNestedList<PagoResponse>(data.pagos),
    gastos: extractNestedList<GastoCajaResponse>(data.gastos),
    movimientos,
  } as JornadaCajaResponse
}

export async function abrirJornada(data: AbrirJornadaRequest): Promise<JornadaCajaResponse> {
  const response = await apiClient.post<JornadaCajaResponse>('/api/v1/caja/abrir', data)
  return normalizeJornada(response.data)
}

export async function obtenerJornadaActual(): Promise<JornadaCajaResponse | null> {
  try {
    const response = await apiClient.get<JornadaCajaResponse | { content?: JornadaCajaResponse[] | null } | null>('/api/v1/caja/actual')
    if (response.data == null) return null
    if (!Array.isArray(response.data) && 'content' in response.data) {
      const content = extractList(response.data)
      return content.length ? normalizeJornada(content[0]) : null
    }
    return normalizeJornada(response.data)
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 404) return null
    throw error
  }
}

export async function listarJornadas(): Promise<JornadaCajaResponse[]> {
  const jornadas = await fetchAllPages(async (page) => {
    const response = await apiClient.get<JornadaCajaResponse[] | PagedList<JornadaCajaResponse>>('/api/v1/caja/historial', { params: { page } })
    return response.data
  })
  return jornadas.filter((jornada): jornada is JornadaCajaResponse => Boolean(jornada && typeof jornada === 'object')).map(normalizeJornada)
}

export async function registrarGasto(data: RegistrarGastoRequest): Promise<JornadaCajaResponse> {
  const response = await apiClient.post<JornadaCajaResponse>('/api/v1/caja/gastos', data)
  return normalizeJornada(response.data)
}

export async function cerrarJornada(data: CerrarJornadaRequest): Promise<JornadaCajaResponse> {
  const response = await apiClient.post<JornadaCajaResponse>('/api/v1/caja/cerrar', data)
  return normalizeJornada(response.data)
}
