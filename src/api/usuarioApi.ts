import { apiClient, fetchAllPages, type PagedList } from './client'
import type { CambiarEstadoUsuarioRequest, UsuarioResponse } from '../types/auth'

export async function listarUsuarios(): Promise<UsuarioResponse[]> {
  return fetchAllPages(async (page) => {
    const response = await apiClient.get<UsuarioResponse[] | PagedList<UsuarioResponse>>('/api/v1/usuarios', { params: { page } })
    return response.data
  })
}

export async function cambiarEstadoUsuario(id: number, data: CambiarEstadoUsuarioRequest): Promise<UsuarioResponse> {
  const response = await apiClient.patch<UsuarioResponse>(`/api/v1/usuarios/${id}/estado`, data)
  return response.data
}

export async function eliminarUsuario(id: number): Promise<void> {
  await apiClient.delete(`/api/v1/usuarios/${id}`)
}
