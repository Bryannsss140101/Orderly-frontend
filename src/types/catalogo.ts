export type AreaProducto = 'COCINA' | 'ESTANTE' | 'ADICIONAL'

export interface ProductoRequest {
  nombre: string
  categoria: string
  area: AreaProducto
  precioVenta: number
  cargoEnvase: number
  stock: number | null
}

export interface ProductoResponse {
  id: number
  nombre: string
  categoria: string
  area: AreaProducto
  precioVenta: number
  cargoEnvase: number
  stock: number | null
  disponible: boolean
}

export interface CambiarEstadoProductoRequest {
  disponible: boolean
}

