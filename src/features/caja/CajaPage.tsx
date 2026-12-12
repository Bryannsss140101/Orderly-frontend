import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Plus, Wallet, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { abrirJornada, cerrarJornada, listarJornadas, registrarGasto } from '../../api/cajaApi'
import { listarPedidos } from '../../api/pedidoApi'
import { extractList, parseApiError } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { useCaja } from '../../context/CajaContext'
import type { JornadaCajaResponse, MetodoGastoCaja, MetodoPagoCaja, PagoResponse } from '../../types/caja'
import type { PedidoResponse } from '../../types/pedido'

const money = (amount: number) => new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(amount)
const dateTime = (value: string | null) => value ? new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '—'
const shortTime = (value: string) => new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit' }).format(new Date(value))
const weekday = (value: string) => new Intl.DateTimeFormat('es-PE', { weekday: 'long' }).format(new Date(value)).toLocaleUpperCase('es-PE')
const paymentNames: Record<MetodoPagoCaja, string> = { EFECTIVO: 'Efectivo', YAPE: 'Yape', PLIN: 'Plin', TARJETA: 'Tarjeta' }
const expenseMethods: MetodoGastoCaja[] = ['EFECTIVO', 'YAPE', 'PLIN']

type SaleRecord = { pedido: PedidoResponse | undefined; payments: PagoResponse[]; total: number; at: string; paymentLabel?: string }

function getBalance(jornada: JornadaCajaResponse, supplementalSales = 0, supplementalCash = 0) {
  const payments = Array.isArray(jornada?.pagos) ? jornada.pagos : []
  const expensesList = Array.isArray(jornada?.gastos) ? jornada.gastos : []
  const salesByMethod = payments.reduce<Record<MetodoPagoCaja, number>>((totals, payment) => {
    totals[payment.metodoPago] += payment.monto
    return totals
  }, { EFECTIVO: 0, YAPE: 0, PLIN: 0, TARJETA: 0 })
  const expensesByMethod = expensesList.reduce<Record<MetodoGastoCaja, number>>((totals, expense) => {
    totals[expense.metodoPago] += expense.monto
    return totals
  }, { EFECTIVO: 0, YAPE: 0, PLIN: 0 })
  const expenses = Object.values(expensesByMethod).reduce((sum, amount) => sum + amount, 0)
  return {
    salesByMethod,
    salesTotal: Object.values(salesByMethod).reduce((sum, amount) => sum + amount, 0) + supplementalSales,
    expenses,
    net: Object.values(salesByMethod).reduce((sum, amount) => sum + amount, 0) + supplementalSales - expenses,
    expectedCash: jornada.montoApertura + salesByMethod.EFECTIVO + supplementalCash - expensesByMethod.EFECTIVO,
    cashExpenses: expensesByMethod.EFECTIVO,
  }
}

export default function CajaPage() {
  const { user } = useAuth()
  const { cajaActual: current, cajaError, isLoadingCaja, refreshCaja } = useCaja()
  const isAdmin = user?.rol === 'ADMIN'
  const canManageCash = isAdmin || user?.rol === 'MOZO'
  const [history, setHistory] = useState<JornadaCajaResponse[]>([])
  const [ordersById, setOrdersById] = useState<Record<number, PedidoResponse>>({})
  const [loadingHistory, setLoadingHistory] = useState(true)
  const [error, setError] = useState('')
  const [openingAmount, setOpeningAmount] = useState('')
  const [expenseOpen, setExpenseOpen] = useState(false)
  const [closeOpen, setCloseOpen] = useState(false)
  const [concept, setConcept] = useState('')
  const [amount, setAmount] = useState('')
  const [cashCounted, setCashCounted] = useState('')
  const [method, setMethod] = useState<MetodoGastoCaja>('EFECTIVO')
  const [saving, setSaving] = useState(false)
  const [openedNotice, setOpenedNotice] = useState(false)
  const savingRef = useRef(false)

  const refreshHistory = useCallback(async () => {
    if (!isAdmin) { setLoadingHistory(false); return }
    setLoadingHistory(true)
    try { setHistory(extractList(await listarJornadas())) }
    catch (cause) { setError((previous) => previous || parseApiError(cause)) }
    finally { setLoadingHistory(false) }
  }, [isAdmin])

  useEffect(() => {
    if (!isLoadingCaja) void refreshHistory()
  }, [isLoadingCaja, refreshHistory])

  useEffect(() => {
    if (!current) { setOrdersById({}); return }
    let active = true
    const openedAt = new Date(current.fechaHoraApertura).getTime()
    listarPedidos('PAGADO')
      .then((orders) => {
        if (!active) return
        const shiftOrders = (Array.isArray(orders) ? orders : []).filter((order) => {
          const paidAt = new Date(order.actualizadoEn).getTime()
          return Number.isFinite(paidAt) && Number.isFinite(openedAt) && paidAt >= openedAt
        })
        setOrdersById(Object.fromEntries(shiftOrders.map((order) => [order.id, order])))
      })
      .catch((cause: unknown) => { if (active) setError((previous) => previous || parseApiError(cause)) })
    return () => { active = false }
  }, [current])

  const sales = useMemo<SaleRecord[]>(() => {
    if (!current) return []
    const payments = Array.isArray(current.pagos) ? current.pagos : []
    const byOrder = payments.reduce<Record<number, PagoResponse[]>>((result, payment) => {
      ;(result[payment.pedidoId] ||= []).push(payment)
      return result
    }, {})
    const paymentSales = Object.entries(byOrder).map(([id, payments]) => ({
      pedido: ordersById[Number(id)],
      payments,
      total: payments.reduce((sum, payment) => sum + payment.monto, 0),
      at: payments.map((payment) => payment.fechaHora).sort().at(-1) || '',
    }))
    const paidOrderIds = new Set(paymentSales.map((sale) => sale.pedido?.id ?? sale.payments[0]?.pedidoId))
    const fallbackSales = Object.values(ordersById)
      .filter((order) => !paidOrderIds.has(order.id))
      .map((order) => ({
        pedido: order,
        payments: [] as PagoResponse[],
        total: order.total,
        at: order.actualizadoEn,
        paymentLabel: order.metodoPago === 'YAPE_PLIN' ? 'Yape / Plin' : order.metodoPago ? paymentNames[order.metodoPago] : 'Pago registrado',
      }))
    return [...paymentSales, ...fallbackSales].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
  }, [current, ordersById])
  const closedHistory = (Array.isArray(history) ? history : []).filter((jornada) => jornada?.estado === 'CERRADA')
  const fallbackSales = sales.filter((sale) => sale.payments.length === 0)
  const supplementalSales = fallbackSales.reduce((sum, sale) => sum + sale.total, 0)
  const supplementalCash = fallbackSales.filter((sale) => sale.pedido?.metodoPago === 'EFECTIVO').reduce((sum, sale) => sum + sale.total, 0)

  async function handleOpen(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (savingRef.current) return; savingRef.current = true; setError(''); setSaving(true)
    try { await abrirJornada({ montoApertura: Number(openingAmount) }); setOpeningAmount(''); setOpenedNotice(true); await refreshCaja() }
    catch (cause) { setError(parseApiError(cause)) }
    finally { savingRef.current = false; setSaving(false) }
  }

  async function handleExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (savingRef.current) return; savingRef.current = true; setError(''); setSaving(true)
    try { await registrarGasto({ concepto: concept.trim(), monto: Number(amount), metodoPago: method }); setConcept(''); setAmount(''); setExpenseOpen(false); await refreshCaja() }
    catch (cause) { setError(parseApiError(cause)) }
    finally { savingRef.current = false; setSaving(false) }
  }

  async function handleClose() {
    if (!current || cashCounted === '' || Number(cashCounted) < 0 || savingRef.current) return
    savingRef.current = true; setError(''); setSaving(true)
    try { await cerrarJornada({ montoContado: Number(cashCounted) }); setCloseOpen(false); setOpenedNotice(false); setCashCounted(''); await refreshCaja(); await refreshHistory() }
    catch (cause) { setError(parseApiError(cause)) }
    finally { savingRef.current = false; setSaving(false) }
  }

  if (isLoadingCaja || loadingHistory) return <div className="page-loading" role="status">Consultando estado de caja…</div>

  return <section className="cash-page">
    <div className="page-header cash-heading"><div className="page-heading-copy"><h1 className="page-title">Caja</h1><p className="page-subtitle">Control de turno, movimientos y cierre</p></div>{cajaError ? <span className="cash-open-pill is-unavailable"><i/>Sin verificar</span> : current && <span className="cash-open-pill"><i/>Abierta</span>}</div>
    {error && <div className="cash-alert" role="alert">{error}<button aria-label="Cerrar alerta" onClick={() => setError('')}><X size={15}/></button></div>}
    {cajaError && <div className="cash-alert" role="alert">No se pudo consultar el estado de caja: {cajaError}<button className="btn-secondary" onClick={() => void refreshCaja()}>Reintentar</button></div>}
    {openedNotice && current && <div className="cash-confirmation" role="status"><Link to="/mesas">Ir a mesas →</Link></div>}

    {cajaError ? null : !current ? <section className="open-cash-card surface-card" aria-labelledby="cash-closed-title"><div className="cash-closed-heading"><div className="cash-icon large"><Wallet size={20}/></div><div><h2 id="cash-closed-title">Caja cerrada</h2><p>Ingresa el monto inicial para abrir el turno</p></div></div>{canManageCash ? <form className="cash-open-form" onSubmit={handleOpen}><label htmlFor="cash-opening-amount">Monto inicial</label><div className="cash-money-input"><span>S/</span><input id="cash-opening-amount" type="number" min="0" step="0.01" required value={openingAmount} onChange={(event) => setOpeningAmount(event.target.value)} placeholder="0.00" className="field-input"/></div><button className="cash-primary btn-primary" disabled={saving}>{saving ? 'Abriendo…' : 'Abrir caja'}</button></form> : <div className="cash-readonly">Sin permiso</div>}</section> : <>
      <section className="surface-card cash-today-summary"><div className="cash-today-heading"><div><h2>Resumen de caja</h2></div></div><div className="cash-kpi-row"><article className="surface-card cash-simple-kpi yape"><span>Yape</span><strong>{money(getBalance(current).salesByMethod.YAPE)}</strong></article><article className="surface-card cash-simple-kpi cash"><span>Efectivo</span><strong>{money(getBalance(current, supplementalSales, supplementalCash).expectedCash)}</strong></article><article className="surface-card cash-simple-kpi expenses"><span>Ventas</span><strong>{money(getBalance(current, supplementalSales).salesTotal)}</strong></article></div><div className={`cash-net-result ${getBalance(current, supplementalSales).net >= 0 ? 'positive' : 'negative'}`}><div><span>{getBalance(current, supplementalSales).net >= 0 ? 'Ganancia neta' : 'Pérdida neta'}</span></div><strong>{getBalance(current, supplementalSales).net >= 0 ? '+' : '−'} {money(Math.abs(getBalance(current, supplementalSales).net))}</strong></div></section>
      <div className="cash-actions"><div className="cash-shift-label"><strong>{weekday(current.fechaHoraApertura)} <i>•</i> Apertura: {money(current.montoApertura)}</strong></div>{canManageCash && <div><button className="btn-secondary cash-secondary" onClick={() => setExpenseOpen(true)}><Plus size={16}/> Nuevo egreso</button>{isAdmin && <button className="btn-danger cash-danger" onClick={() => { setCashCounted(''); setCloseOpen(true) }}>Cerrar caja</button>}</div>}</div>
      {!canManageCash && <div className="cash-readonly inline">Solo lectura</div>}
      <section className="surface-card movement-card sales-ledger"><div className="cash-section-title"><div><h2>Registro de ventas del turno</h2></div><span>{sales.length} ventas</span></div>{sales.length ? <div className="sales-notebook">{sales.map((sale) => { const paymentsByMethod = (Array.isArray(sale.payments) ? sale.payments : []).reduce<Partial<Record<MetodoPagoCaja, number>>>((result, payment) => { result[payment.metodoPago] = (result[payment.metodoPago] || 0) + payment.monto; return result }, {}); const paymentEntries = Object.entries(paymentsByMethod).filter(([, total]) => (total || 0) > 0); const cashAmount = paymentsByMethod.EFECTIVO || 0; const yapeAmount = paymentsByMethod.YAPE || 0; const hasOtherMethod = (paymentsByMethod.PLIN || 0) > 0 || (paymentsByMethod.TARJETA || 0) > 0; const isYapeCash = cashAmount > 0 && yapeAmount > 0 && !hasOtherMethod && paymentEntries.length === 2; const paymentLabel = sale.paymentLabel || (isYapeCash ? 'Yape / Efectivo' : paymentEntries.map(([paymentMethod]) => paymentNames[paymentMethod as MetodoPagoCaja]).join(' / ')); const onlyMethod = paymentEntries[0]?.[0]; const fallbackMethod = sale.pedido?.metodoPago; const paymentStyle = onlyMethod === 'EFECTIVO' || fallbackMethod === 'EFECTIVO' ? 'cash' : onlyMethod === 'YAPE' || fallbackMethod === 'YAPE_PLIN' ? 'yape' : paymentEntries.length > 1 || fallbackMethod === 'TARJETA' ? 'mixed' : 'other'; const origin = sale.pedido ? sale.pedido.tipo === 'SALON' ? `Mesa ${sale.pedido.mesaNumero ?? '—'}` : 'Para llevar' : `Pedido #${sale.payments[0]?.pedidoId}`; const orderItems = Array.isArray(sale.pedido?.items) ? sale.pedido.items : []; return <article className="sales-notebook-row" key={sale.pedido?.id ?? sale.payments[0]?.pedidoId}><div className="sales-notebook-detail"><header><strong>{origin}:</strong><time>{shortTime(sale.at)}</time></header>{orderItems.length ? <ul>{orderItems.map((item) => <li key={item.id}><span><b>{item.cantidad}x</b> {item.productoNombre}{item.paraLlevar && <em className="notebook-takeaway">Para llevar</em>}{item.nota && <small>{item.nota}</small>}</span><span className="notebook-item-price">{money(item.subtotal + item.cargoEnvaseTotal)}</span></li>)}</ul> : <p className="notebook-missing-order">Sin detalle · pedido #{sale.pedido?.id ?? sale.payments[0]?.pedidoId}</p>}</div><div className="sales-notebook-total"><strong>{money(sale.total)}</strong><span className={`notebook-payment-code ${paymentStyle}`}>{paymentLabel || 'Sin método'}</span></div></article> })}</div> : <div className="cash-empty">Sin ventas</div>}</section>
    </>}

    {isAdmin && <details className="cash-disclosure"><summary>Historial de jornadas <span>{closedHistory.length}</span></summary><section className="surface-card movement-card history-card"><div className="cash-section-title"><div><h2>Jornadas anteriores</h2></div><span>{(Array.isArray(history) ? history : []).length} jornadas</span></div>{closedHistory.length ? <div className="cash-table-wrap"><table className="data-table cash-table"><thead><tr><th>Fecha</th><th>Hora de apertura</th><th>Hora de cierre</th><th>Monto de apertura</th><th>Balance del turno</th><th>Estado</th></tr></thead><tbody>{closedHistory.map((j) => { const balance = getBalance(j); return <tr key={j.id}><td>{j.fecha}</td><td>{dateTime(j.fechaHoraApertura)}</td><td>{dateTime(j.fechaHoraCierre)}</td><td>{money(j.montoApertura)}</td><td><div className="history-balance"><strong className={balance.net >= 0 ? 'positive-text' : 'negative-text'}>{balance.net >= 0 ? 'Ganancia +' : 'Pérdida −'} {money(Math.abs(balance.net))}</strong></div></td><td><span className="history-closed">Cerrada</span></td></tr> })}</tbody></table></div> : <div className="cash-empty">Sin cierres</div>}</section></details>}

    {expenseOpen && canManageCash && <div className="cash-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setExpenseOpen(false) }}><section className="surface-card cash-modal" role="dialog" aria-modal="true" aria-labelledby="expense-title"><button className="modal-close" onClick={() => setExpenseOpen(false)} aria-label="Cerrar"><X size={18}/></button><h2 id="expense-title">Nuevo egreso</h2><form onSubmit={handleExpense}><label>Concepto<input required maxLength={200} value={concept} onChange={(event) => setConcept(event.target.value)} placeholder="Concepto" className="field-input"/></label><label>Monto<input type="number" min="0.01" step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" className="field-input"/></label><label>Método de pago<select value={method} onChange={(event) => setMethod(event.target.value as MetodoGastoCaja)} className="field-input">{expenseMethods.map((item) => <option key={item} value={item}>{paymentNames[item]}</option>)}</select></label><button className="cash-primary" disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</button></form></section></div>}
    {closeOpen && current && <div className="cash-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setCloseOpen(false) }}><section className="surface-card cash-modal cash-close-modal" role="dialog" aria-modal="true" aria-labelledby="close-title"><button className="modal-close" onClick={() => setCloseOpen(false)} disabled={saving} aria-label="Cerrar"><X size={18}/></button><h2 id="close-title">¿Cerrar esta caja?</h2><div className="close-summary"><article className="close-cash-expected"><span>Efectivo esperado</span><strong>{money(getBalance(current, supplementalSales, supplementalCash).expectedCash)}</strong></article><label className="cash-count-input">Efectivo contado<div><span>S/</span><input type="number" min="0" step="0.01" value={cashCounted} onChange={(event) => setCashCounted(event.target.value)} placeholder="0.00" autoFocus className="field-input"/></div></label>{cashCounted !== '' && Number(cashCounted) >= 0 && <div className={`close-net-result ${(Number(cashCounted) - getBalance(current, supplementalSales, supplementalCash).expectedCash) >= 0 ? 'positive' : 'negative'}`}><div><span>{Number(cashCounted) === getBalance(current, supplementalSales, supplementalCash).expectedCash ? 'Caja cuadrada' : Number(cashCounted) > getBalance(current, supplementalSales, supplementalCash).expectedCash ? 'Sobrante' : 'Faltante'}</span></div><strong>{Number(cashCounted) - getBalance(current, supplementalSales, supplementalCash).expectedCash >= 0 ? '+' : '−'} {money(Math.abs(Number(cashCounted) - getBalance(current, supplementalSales, supplementalCash).expectedCash))}</strong></div>}<div className={`close-net-result ${getBalance(current, supplementalSales).net >= 0 ? 'positive' : 'negative'}`}><div><span>{getBalance(current, supplementalSales).net >= 0 ? 'Ganancia del turno' : 'Pérdida del turno'}</span></div><strong>{getBalance(current, supplementalSales).net >= 0 ? '+' : '−'} {money(Math.abs(getBalance(current, supplementalSales).net))}</strong></div></div><div className="modal-actions"><button className="btn-secondary cash-secondary" onClick={() => setCloseOpen(false)} disabled={saving}>Cancelar</button><button className="btn-danger cash-danger" disabled={saving || cashCounted === '' || !Number.isFinite(Number(cashCounted)) || Number(cashCounted) < 0} onClick={() => void handleClose()}>{saving ? 'Cerrando…' : 'Cerrar caja'}</button></div></section></div>}
  </section>
}
