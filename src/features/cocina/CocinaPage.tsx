import { useCallback, useRef, useState } from 'react'
import { BellRing, ChefHat, Clock3, RefreshCw } from 'lucide-react'
import { cambiarEstadoPedido, listarPedidos, listarPedidosCocina } from '../../api/pedidoApi'
import { parseApiError } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import type { PedidoResponse } from '../../types/pedido'
import { useSmartPolling } from '../../hooks/useSmartPolling'

const elapsedMinutes = (date: string, now: number) => Math.max(0, Math.floor((now - new Date(date).getTime()) / 60000))

export default function CocinaPage() {
  const { user } = useAuth()
  const [orders, setOrders] = useState<PedidoResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [updating, setUpdating] = useState<number | null>(null)
  const [currentTime, setCurrentTime] = useState(0)
  const [checkedDishes, setCheckedDishes] = useState<Set<string>>(() => new Set())
  const [error, setError] = useState('')
  const updatingRef = useRef<number | null>(null)

  const refresh = useCallback(async () => {
    try {
      // /cocina solo permite ADMIN y CHEF; MOZO consulta el mismo estado desde el endpoint paginado.
      const all = user?.rol === 'MOZO' ? await listarPedidos('PENDIENTE') : await listarPedidosCocina()
      setCurrentTime(Date.now())
      setOrders((Array.isArray(all) ? all : []).filter((order) => order.estado === 'PENDIENTE'
        && (Array.isArray(order.items) ? order.items : []).some((item) => item.area === 'COCINA' || item.area === 'ADICIONAL'))
        .sort((left, right) => new Date(left.creadoEn).getTime() - new Date(right.creadoEn).getTime()))
      setError('')
    } catch (cause) { setError(parseApiError(cause)) }
    finally { setLoading(false) }
  }, [user])

  const refreshNow = useSmartPolling(refresh, 5000)

  async function markReady(order: PedidoResponse) {
    if (updatingRef.current !== null) return
    updatingRef.current = order.id
    setUpdating(order.id)
    setError('')
    try {
      const updatedOrder = await cambiarEstadoPedido(order.id, { estado: 'LISTO' })
      if (updatedOrder.estado !== 'LISTO') throw new Error('El servidor no confirmó que la comanda esté lista.')
      setOrders((current) => current.filter((currentOrder) => currentOrder.id !== order.id))
      setCheckedDishes((current) => {
        const remaining = new Set(current)
        order.items.forEach((item) => remaining.delete(`${order.id}:${item.id}`))
        return remaining
      })
    } catch (cause) { setError(parseApiError(cause)); await refreshNow() }
    finally { updatingRef.current = null; setUpdating(null) }
  }

  function toggleDish(orderId: number, itemId: number) {
    const key = `${orderId}:${itemId}`
    setCheckedDishes((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  return <section className="kitchen-page kitchen-monitor">
    <header className="page-header kitchen-heading"><div className="page-heading-copy"><h1 className="page-title">Cocina</h1><p className="page-subtitle">Comandas pendientes de preparación</p></div><button className="refresh-orders" disabled={refreshing} onClick={() => { setRefreshing(true); void refreshNow().finally(() => setRefreshing(false)) }}><RefreshCw size={15} className={refreshing ? 'refresh-spinning' : ''}/>{refreshing ? 'Actualizando…' : 'Actualizar'}</button></header>
    {error && <div className="module-alert" role="alert">{error}</div>}
    {loading ? <div className="orders-loading"><ChefHat size={24}/>Cargando comandas…</div> : orders.length ? <div className="kitchen-ticket-grid">{orders.map((order) => {
      const minutes = elapsedMinutes(order.creadoEn, currentTime)
      const urgency = minutes <= 7 ? 'fresh' : minutes <= 14 ? 'warning' : 'urgent'
      return <article className="surface-card kitchen-card kitchen-ticket" key={order.id}>
      <header className={`kitchen-ticket-head ${urgency}`}><strong>{order.tipo === 'SALON' ? `MESA ${order.mesaNumero ?? '—'}` : 'PARA LLEVAR'}</strong><span className="kitchen-ticket-meta"><b>#{String(order.id).padStart(2, '0')}</b><span><Clock3 size={15}/>{minutes < 1 ? 'Ahora' : `${minutes} min`}</span></span>{order.clienteNombre && <small>{order.clienteNombre}</small>}</header>
      <div className="kitchen-order-items">{(Array.isArray(order.items) ? order.items : []).filter((item) => item.area === 'COCINA' || item.area === 'ADICIONAL').map((item) => {
        const key = `${order.id}:${item.id}`
        const checked = checkedDishes.has(key)
        return <button type="button" className={`kitchen-order-item kitchen-dish${checked ? ' checked' : ''}`} key={item.id} aria-pressed={checked} onClick={() => toggleDish(order.id, item.id)}><span className="kitchen-dish-quantity">{item.cantidad}x</span><span className="kitchen-dish-content"><strong>{item.productoNombre}</strong><span className="kitchen-dish-tags">{item.area === 'ADICIONAL' && <em className="kitchen-additional">Adicional</em>}{item.paraLlevar && <em className="kitchen-takeaway-badge">🥡 PARA LLEVAR</em>}</span>{item.nota && <span className="kitchen-note-large"><b>Nota</b>{item.nota}</span>}</span></button>
      })}</div>
      {order.observaciones && <div className="kitchen-general-note">{order.observaciones}</div>}
      <button className="kitchen-ready-button" disabled={updating !== null} onClick={() => void markReady(order)}><BellRing size={19}/>{updating === order.id ? 'Avisando…' : 'Listo'}</button>
    </article>
    })}</div> : <div className="kitchen-empty-state"><ChefHat size={25}/><strong>Sin comandas pendientes</strong></div>}
  </section>
}
