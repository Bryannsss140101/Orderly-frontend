import { useEffect, useMemo, useState } from 'react'
import { Download, FileBarChart, RefreshCw } from 'lucide-react'
import { listarJornadas } from '../../api/cajaApi'
import { listarPedidos } from '../../api/pedidoApi'
import { extractList, parseApiError } from '../../api/client'
import type { JornadaCajaResponse } from '../../types/caja'
import type { PedidoResponse } from '../../types/pedido'

const money = (amount: number) => new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(amount)
const currentDate = new Date()
const MONTHS = Array.from({ length: 12 }, (_, index) => new Intl.DateTimeFormat('es-PE', { month: 'long' }).format(new Date(2024, index, 1)))

interface DaySummary {
  day: number
  date: string
  openings: number
  sold: number
  real: number
  digital: number
  cash: number
  cashExpenses: number
  expenses: number
  cashCounted: number | null
  variance: number | null
  hasJourney: boolean
}

function dateKey(value: string) {
  return value.slice(0, 10)
}

function emptyDays(year: number, month: number): DaySummary[] {
  const count = new Date(year, month + 1, 0).getDate()
  return Array.from({ length: count }, (_, index) => ({
    day: index + 1,
    date: `${year}-${String(month + 1).padStart(2, '0')}-${String(index + 1).padStart(2, '0')}`,
    openings: 0, sold: 0, real: 0, digital: 0, cash: 0, cashExpenses: 0, expenses: 0,
    cashCounted: null, variance: null, hasJourney: false,
  }))
}

function shortAmount(amount: number) {
  if (amount >= 10000) return `${(amount / 1000).toFixed(0)}k`
  if (amount >= 1000) return `${(amount / 1000).toFixed(1)}k`
  return amount.toFixed(0)
}

export default function ReportesPage() {
  const [month, setMonth] = useState(currentDate.getMonth())
  const [year, setYear] = useState(currentDate.getFullYear())
  const [jornadas, setJornadas] = useState<JornadaCajaResponse[]>([])
  const [orders, setOrders] = useState<PedidoResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function loadReport() {
    setLoading(true)
    setError('')
    try {
      const [cashHistory, allOrders] = await Promise.all([listarJornadas(), listarPedidos()])
      setJornadas(extractList(cashHistory).filter((item) => item.estado === 'CERRADA'))
      setOrders(extractList(allOrders).filter((item) => item.estado === 'PAGADO'))
    } catch (cause) {
      setError(parseApiError(cause))
    } finally {
      setLoading(false)
    }
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect -- Loads the report when the page opens.
  useEffect(() => { void loadReport() }, [])

  const days = useMemo(() => {
    const result = emptyDays(year, month)
    const byDate = new Map(result.map((item) => [item.date, item]))
    const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`
    const matchingShifts = jornadas.filter((shift) => shift.fecha.startsWith(monthPrefix)
      || (shift.fechaHoraCierre && dateKey(shift.fechaHoraCierre).startsWith(monthPrefix)))
    for (const shift of matchingShifts) {
      const opened = byDate.get(shift.fecha)
      if (opened) {
        opened.openings += shift.montoApertura
        opened.hasJourney = true
      }
      const closedDate = shift.fechaHoraCierre ? dateKey(shift.fechaHoraCierre) : shift.fecha
      const closed = byDate.get(closedDate)
      if (closed) {
        closed.hasJourney = true
        if (shift.montoContado === null || shift.descuadre === null) {
          closed.cashCounted = null
          closed.variance = null
        } else if (closed.cashCounted !== null || !matchingShifts.some((candidate) => (candidate.fechaHoraCierre ? dateKey(candidate.fechaHoraCierre) : candidate.fecha) === closedDate && (candidate.montoContado === null || candidate.descuadre === null))) {
          closed.cashCounted = (closed.cashCounted || 0) + shift.montoContado
          closed.variance = (closed.variance || 0) + shift.descuadre
        }
      }

      const payments = Array.isArray(shift.pagos) ? shift.pagos : []
      const shiftOrders = orders.filter((order) => {
        const paidAt = new Date(order.actualizadoEn).getTime()
        const openedAt = new Date(shift.fechaHoraApertura).getTime()
        const closedAt = shift.fechaHoraCierre ? new Date(shift.fechaHoraCierre).getTime() : Number.POSITIVE_INFINITY
        return Number.isFinite(paidAt) && Number.isFinite(openedAt) && paidAt >= openedAt && paidAt <= closedAt
      })

      if (payments.length > 0) {
        for (const payment of payments) {
          const day = byDate.get(dateKey(payment.fechaHora))
          if (!day) continue
          day.real += payment.monto
          day.sold += payment.monto
          if (payment.metodoPago === 'EFECTIVO') day.cash += payment.monto
          else day.digital += payment.monto
        }
      } else {
        // Historial de caja de algunas versiones del API solo incluye el total agregado.
        // Usa pedidos pagados cuando estén disponibles y el resumen de la jornada como respaldo.
        const listedOrderTotal = shiftOrders.reduce((total, order) => total + order.total, 0)
        const cashSalesFromCount = shift.montoContado !== null && shift.descuadre !== null
          ? Math.max(0, shift.montoContado - shift.montoApertura - shift.descuadre + shift.gastos
            .filter((expense) => expense.metodoPago === 'EFECTIVO')
            .reduce((total, expense) => total + expense.monto, 0))
          : 0
        const salesTotal = shift.totalPagos > 0
          ? shift.totalPagos
          : listedOrderTotal || cashSalesFromCount
        const salesDay = byDate.get(closedDate)
        if (salesDay) {
          salesDay.real += salesTotal
          salesDay.sold += salesTotal
          const listedCashSales = shiftOrders
            .filter((order) => order.metodoPago === 'EFECTIVO')
            .reduce((total, order) => total + order.total, 0)
          salesDay.cash += listedCashSales || cashSalesFromCount
          salesDay.digital += Math.max(0, salesTotal - (listedCashSales || cashSalesFromCount))
        }
      }
      for (const expense of shift.gastos) {
        const day = byDate.get(dateKey(expense.fechaHora))
        if (day) {
          day.expenses += expense.monto
          if (expense.metodoPago === 'EFECTIVO') day.cashExpenses += expense.monto
        }
      }
      if (shift.gastos.length === 0 && shift.totalGastos > 0) {
        const expensesDay = byDate.get(closedDate)
        if (expensesDay) expensesDay.expenses += shift.totalGastos
      }
    }
    return result
  }, [jornadas, month, orders, year])

  const totals = useMemo(() => {
    const varianceEntries = days.filter((day) => day.variance !== null)
    return {
      real: days.reduce((sum, day) => sum + day.real, 0),
      digital: days.reduce((sum, day) => sum + day.digital, 0),
      netCash: days.reduce((sum, day) => sum + day.cash - day.cashExpenses, 0),
      expenses: days.reduce((sum, day) => sum + day.expenses, 0),
      variance: varianceEntries.length ? varianceEntries.reduce((sum, day) => sum + (day.variance || 0), 0) : null,
      varianceIncomplete: jornadas.some((shift) => (shift.fecha.startsWith(`${year}-${String(month + 1).padStart(2, '0')}`)
        || (shift.fechaHoraCierre && dateKey(shift.fechaHoraCierre).startsWith(`${year}-${String(month + 1).padStart(2, '0')}`))) && shift.descuadre === null),
    }
  }, [days, jornadas, month, year])

  const years = Array.from({ length: Math.max(5, currentDate.getFullYear() - Math.min(...jornadas.map((item) => Number(item.fecha.slice(0, 4))), currentDate.getFullYear()) + 1) }, (_, index) => currentDate.getFullYear() - index)
  const chartMax = Math.max(1, ...days.map((day) => day.real))
  const chartWidth = days.length * 34 + 28
  const chartHeight = 230
  const baseline = 184

  function exportCsv() {
    const rows = [
      ['Día / Fecha', 'Apertura', 'Total vendido', 'Efectivo contado', 'Pagos digitales', 'Gastos', 'Descuadre', 'Total real'],
      ...days.map((day) => [
        `${String(day.day).padStart(2, '0')} - ${new Intl.DateTimeFormat('es-PE', { weekday: 'long' }).format(new Date(year, month, day.day))}`,
        day.hasJourney ? day.openings.toFixed(2) : '', day.sold.toFixed(2), day.cashCounted?.toFixed(2) ?? '', day.digital.toFixed(2), day.expenses.toFixed(2), day.variance?.toFixed(2) ?? '', day.real.toFixed(2),
      ]),
    ]
    const csv = `\uFEFF${rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(';')).join('\r\n')}`
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `ordearly-reporte-${year}-${String(month + 1).padStart(2, '0')}.csv`
    anchor.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  return <section className="reports-page">
    <header className="page-header reports-heading"><div className="page-heading-copy"><h1 className="page-title">Reportes</h1><p className="page-subtitle">Resumen mensual de ventas y egresos</p></div><div className="reports-tools"><label>Mes<select value={month} onChange={(event) => setMonth(Number(event.target.value))} className="field-input">{MONTHS.map((name, index) => <option key={name} value={index} disabled={year === currentDate.getFullYear() && index > currentDate.getMonth()}>{name}</option>)}</select></label><label>Año<select value={year} onChange={(event) => { const nextYear = Number(event.target.value); setYear(nextYear); if (nextYear === currentDate.getFullYear() && month > currentDate.getMonth()) setMonth(currentDate.getMonth()) }} className="field-input">{years.map((value) => <option key={value} value={value}>{value}</option>)}</select></label><button className="reports-refresh" onClick={() => void loadReport()} disabled={loading} aria-label="Actualizar reporte"><RefreshCw size={15}/></button></div></header>
    {error && <div className="module-alert" role="alert">{error}</div>}
    {loading ? <div className="module-loading">Cargando…</div> : <>
      <div className="reports-kpis">
        <article className="surface-card report-kpi primary"><span>Ventas</span><strong>{money(totals.real)}</strong></article>
        <article className="surface-card report-kpi digital"><span>Pagos digitales</span><strong>{money(totals.digital)}</strong></article>
        <article className="surface-card report-kpi cash"><span>Efectivo</span><strong>{money(totals.netCash)}</strong></article>
        <article className="surface-card report-kpi"><span>Egresos</span><strong>{money(totals.expenses)}</strong></article>
        <article className={`report-kpi ${totals.variance === null ? 'variance-unknown' : totals.variance >= 0 ? 'variance-ok' : 'variance-loss'}`}><span>Descuadre</span><strong>{totals.variance === null ? 'Sin arqueos' : `${totals.variance >= 0 ? '+' : '−'} ${money(Math.abs(totals.variance))}`}</strong></article>
      </div>

      <section className="surface-card report-panel daily-chart-panel"><header className="report-panel-heading"><div><h2>Recaudación diaria</h2></div><strong>{new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric' }).format(new Date(year, month, 1))}</strong></header><div className="daily-chart-scroll"><svg className="daily-chart" width={chartWidth} height={chartHeight} viewBox={`0 0 ${chartWidth} ${chartHeight}`} role="img" aria-label="Gráfico de recaudación diaria del mes"><line x1="14" y1={baseline} x2={chartWidth - 8} y2={baseline} className="chart-axis"/>{days.map((day, index) => { const x = 18 + index * 34; const barHeight = day.real ? Math.max(3, (day.real / chartMax) * 126) : 0; const y = baseline - barHeight; return <g key={day.date}><title>{day.date}: {money(day.real)}</title>{day.real > 0 && <><rect x={x + 7} y={y} width="18" height={barHeight} rx="3" className="daily-bar"/><text x={x + 16} y={Math.max(13, y - 5)} textAnchor="middle" className="chart-value">{shortAmount(day.real)}</text></>}<text x={x + 16} y={baseline + 17} textAnchor="middle" className="chart-day">{day.day}</text></g> })}</svg></div></section>

      <section className="surface-card report-panel report-table-panel"><header className="report-panel-heading"><div><h2>Detalle por día</h2></div><button className="reports-export" onClick={exportCsv}><Download size={14}/> Exportar</button></header><div className="report-table-scroll"><table className="data-table report-table"><thead><tr><th>Día / Fecha</th><th>Apertura</th><th>Total vendido</th><th>Efectivo contado</th><th title="Yape, Plin y tarjeta">Pagos digitales</th><th>Gastos</th><th>Descuadre</th><th>Total real</th></tr></thead><tbody>{days.map((day) => { const weekday = new Intl.DateTimeFormat('es-PE', { weekday: 'long' }).format(new Date(year, month, day.day)); return <tr key={day.date}><td><strong>{String(day.day).padStart(2, '0')} - {weekday}</strong></td><td>{day.hasJourney ? money(day.openings) : '—'}</td><td>{money(day.sold)}</td><td>{day.cashCounted === null ? 'Sin arqueo' : money(day.cashCounted)}</td><td>{money(day.digital)}</td><td>{money(day.expenses)}</td><td className="variance-cell">{day.variance === null ? <span className="variance-pill unknown">—</span> : <span className={`variance-pill ${day.variance > 0 ? 'surplus' : day.variance < 0 ? 'shortage' : 'balanced'}`}><span>{day.variance > 0 ? 'Sobrante' : day.variance < 0 ? 'Faltante' : 'Cuadrado'}</span>{day.variance !== 0 && <strong>{money(Math.abs(day.variance))}</strong>}</span>}</td><td><strong>{money(day.real)}</strong></td></tr> })}</tbody></table></div></section>
    </>}
    {!loading && !error && jornadas.length === 0 && <div className="reports-empty"><FileBarChart size={23}/><strong>Sin cierres</strong></div>}
  </section>
}
