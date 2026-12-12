export type EstadoJornada = 'ABIERTA' | 'CERRADA'
export type MetodoPagoCaja = 'EFECTIVO' | 'YAPE' | 'PLIN' | 'TARJETA'
export type MetodoGastoCaja = 'EFECTIVO' | 'YAPE' | 'PLIN'

export interface AbrirJornadaRequest {
  montoApertura: number
}

export interface RegistrarGastoRequest {
  concepto: string
  monto: number
  metodoPago: MetodoGastoCaja
}

export interface CerrarJornadaRequest {
  montoContado: number
}

export interface PagoResponse {
  id: number
  pedidoId: number
  metodoPago: MetodoPagoCaja
  monto: number
  fechaHora: string
}

export interface GastoCajaResponse {
  id: number
  concepto: string
  monto: number
  metodoPago: MetodoGastoCaja
  fechaHora: string
}

export interface JornadaCajaResponse {
  id: number
  fecha: string
  montoApertura: number
  fechaHoraApertura: string
  fechaHoraCierre: string | null
  estado: EstadoJornada
  totalPagos: number
  totalGastos: number
  saldoNeto: number
  montoContado: number | null
  descuadre: number | null
  pagos: PagoResponse[]
  gastos: GastoCajaResponse[]
  movimientos?: unknown[]
}
