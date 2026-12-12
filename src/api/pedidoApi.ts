import { apiClient, extractList, fetchAllPages, type PagedList } from './client'
import type { AgregarItemsRequest, CambiarEstadoPedidoRequest, CerrarPedidoRequest, CrearPedidoRequest, EstadoPedido, PedidoResponse } from '../types/pedido'

function normalizePedido(value: PedidoResponse): PedidoResponse {
  return { ...value, items: Array.isArray(value?.items) ? value.items : [] }
}

export async function crearPedido(data: CrearPedidoRequest): Promise<PedidoResponse> {
  const response = await apiClient.post<PedidoResponse>('/api/v1/pedidos', data)
  return normalizePedido(response.data)
}

export async function listarPedidos(estado?: EstadoPedido): Promise<PedidoResponse[]> {
  const pedidos = await fetchAllPages(async (page) => {
    const response = await apiClient.get<PedidoResponse[] | PagedList<PedidoResponse>>('/api/v1/pedidos', { params: { ...(estado ? { estado } : {}), page } })
    return response.data
  })
  return pedidos.filter((pedido): pedido is PedidoResponse => Boolean(pedido && typeof pedido === 'object')).map(normalizePedido)
}

export async function listarPedidosCocina(): Promise<PedidoResponse[]> {
  const response = await apiClient.get<PedidoResponse[] | PagedList<PedidoResponse>>('/api/v1/pedidos/cocina')
  return extractList(response.data)
    .filter((pedido): pedido is PedidoResponse => Boolean(pedido && typeof pedido === 'object'))
    .map(normalizePedido)
}

export async function obtenerPedidoActivoPorMesa(mesaId: number): Promise<PedidoResponse> {
  const response = await apiClient.get<PedidoResponse>(`/api/v1/pedidos/mesa/${mesaId}/activo`)
  return normalizePedido(response.data)
}

export async function agregarItemsPedido(id: number, data: AgregarItemsRequest): Promise<PedidoResponse> {
  const response = await apiClient.post<PedidoResponse>(`/api/v1/pedidos/${id}/items`, data)
  return normalizePedido(response.data)
}

export async function cambiarEstadoPedido(id: number, data: CambiarEstadoPedidoRequest): Promise<PedidoResponse> {
  const response = await apiClient.patch<PedidoResponse>(`/api/v1/pedidos/${id}/estado`, data)
  return normalizePedido(response.data)
}

export async function pagarPedido(id: number, data: CerrarPedidoRequest): Promise<PedidoResponse> {
  const response = await apiClient.post<PedidoResponse>(`/api/v1/pedidos/${id}/pagar`, data)
  return normalizePedido(response.data)
}
