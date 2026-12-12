import { apiClient, fetchAllPages, type PagedList } from './client'
import type { CambiarEstadoMesaRequest, EstadoMesa, MesaRequest, MesaResponse } from '../types/mesa'

export async function listarMesas(estado?: EstadoMesa): Promise<MesaResponse[]> {
  return fetchAllPages(async (page) => {
    const response = await apiClient.get<MesaResponse[] | PagedList<MesaResponse>>('/api/v1/mesas', { params: { ...(estado ? { estado } : {}), page } })
    return response.data
  })
}

export async function listarTodasMesas(): Promise<MesaResponse[]> {
  return fetchAllPages(async (page) => {
    const response = await apiClient.get<MesaResponse[] | PagedList<MesaResponse>>('/api/v1/mesas/admin', { params: { page } })
    return response.data
  })
}

export async function crearMesa(data: MesaRequest): Promise<MesaResponse> {
  const response = await apiClient.post<MesaResponse>('/api/v1/mesas', data)
  return response.data
}

export async function actualizarMesa(id: number, data: MesaRequest): Promise<MesaResponse> {
  const response = await apiClient.put<MesaResponse>(`/api/v1/mesas/${id}`, data)
  return response.data
}

export async function cambiarEstadoMesa(id: number, data: CambiarEstadoMesaRequest): Promise<MesaResponse> {
  const response = await apiClient.patch<MesaResponse>(`/api/v1/mesas/${id}/estado`, data)
  return response.data
}
