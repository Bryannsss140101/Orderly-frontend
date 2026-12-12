import { apiClient, fetchAllPages, type PagedList } from './client'
import type { AreaProducto, CambiarEstadoProductoRequest, ProductoRequest, ProductoResponse } from '../types/catalogo'

export async function listarProductos(area?: AreaProducto): Promise<ProductoResponse[]> {
  return fetchAllPages(async (page) => {
    const response = await apiClient.get<ProductoResponse[] | PagedList<ProductoResponse>>('/api/v1/productos', { params: { ...(area ? { area } : {}), page } })
    return response.data
  })
}

export async function listarTodosProductos(): Promise<ProductoResponse[]> {
  return fetchAllPages(async (page) => {
    const response = await apiClient.get<ProductoResponse[] | PagedList<ProductoResponse>>('/api/v1/productos/admin', { params: { page } })
    return response.data
  })
}

export async function crearProducto(data: ProductoRequest): Promise<ProductoResponse> {
  const response = await apiClient.post<ProductoResponse>('/api/v1/productos', data)
  return response.data
}

export async function actualizarProducto(id: number, data: ProductoRequest): Promise<ProductoResponse> {
  const response = await apiClient.put<ProductoResponse>(`/api/v1/productos/${id}`, data)
  return response.data
}

export async function cambiarEstadoProducto(id: number, data: CambiarEstadoProductoRequest): Promise<ProductoResponse> {
  const response = await apiClient.patch<ProductoResponse>(`/api/v1/productos/${id}/estado`, data)
  return response.data
}
