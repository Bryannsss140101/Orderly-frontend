export type EstadoMesa = 'LIBRE' | 'OCUPADA' | 'RESERVADA' | 'INACTIVA'

export interface MesaRequest {
  numero: number
  capacidad: number
  zona: string
}

export interface MesaResponse {
  id: number
  numero: number
  capacidad: number
  zona: string
  estado: EstadoMesa
}

export interface CambiarEstadoMesaRequest {
  estado: EstadoMesa
}

