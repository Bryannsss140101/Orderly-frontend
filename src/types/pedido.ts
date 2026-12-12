import type { AreaProducto } from './catalogo'

export type TipoPedido = 'SALON' | 'PARA_LLEVAR'
export type EstadoPedido = 'PENDIENTE' | 'LISTO' | 'ENTREGADO' | 'PAGADO' | 'CANCELADO'
export type MetodoPago = 'EFECTIVO' | 'YAPE' | 'PLIN' | 'TARJETA'
export type MetodoPagoPedido = 'EFECTIVO' | 'TARJETA' | 'YAPE_PLIN' | null

export interface ItemPedidoRequest {
  productoId: number
  cantidad: number
  paraLlevar: boolean
  nota?: string | null
}

export type DetallePedidoRequest = ItemPedidoRequest

export interface CrearPedidoRequest {
  tipo: TipoPedido
  mesaId?: number | null
  clienteNombre?: string | null
  observaciones?: string | null
  items: ItemPedidoRequest[]
}

export interface DetallePedidoResponse {
  id: number
  productoId: number
  productoNombre: string
  area: AreaProducto
  cantidad: number
  paraLlevar: boolean
  precioUnitario: number
  cargoEnvaseUnitario: number
  subtotal: number
  cargoEnvaseTotal: number
  nota: string | null
}

export interface PedidoResponse {
  id: number
  tipo: TipoPedido
  estado: EstadoPedido
  mesaId: number | null
  mesaNumero: number | null
  mozoUsername: string
  clienteNombre: string | null
  observaciones: string | null
  subtotalProductos: number
  totalEnvases: number
  total: number
  metodoPago: MetodoPagoPedido
  creadoEn: string
  actualizadoEn: string
  items: DetallePedidoResponse[]
}

export interface CambiarEstadoPedidoRequest {
  estado: EstadoPedido
}

export interface CerrarPedidoRequest {
  pagos: PagoParcialRequest[]
}

export interface PagoParcialRequest {
  metodoPago: MetodoPago
  monto: number
}

export interface AgregarItemsRequest {
  items: ItemPedidoRequest[]
}

