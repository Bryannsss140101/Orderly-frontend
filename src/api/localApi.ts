import { apiClient } from './client'

export interface LocalResponse {
  id: number
  nombre: string
  activo: boolean
}

export async function listarLocales(): Promise<LocalResponse[]> {
  const response = await apiClient.get<LocalResponse[]>('/api/v1/locales')
  return Array.isArray(response.data) ? response.data : []
}

export async function crearLocal(nombre: string): Promise<LocalResponse> {
  const response = await apiClient.post<LocalResponse>('/api/v1/locales', { nombre })
  return response.data
}

export async function actualizarLocal(localId: number, data: { nombre: string; activo: boolean }): Promise<LocalResponse> {
  const response = await apiClient.put<LocalResponse>(`/api/v1/locales/${localId}`, data)
  return response.data
}
