import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import axios from 'axios'
import { Link } from 'react-router-dom'
import { Armchair, BellRing, Edit3, Plus, Search, ShoppingBag, UsersRound, Utensils, Wallet, X } from 'lucide-react'
import { actualizarMesa, cambiarEstadoMesa, crearMesa, listarMesas, listarTodasMesas } from '../../api/mesaApi'
import { listarProductos } from '../../api/catalogoApi'
import { agregarItemsPedido, crearPedido, listarPedidos, obtenerPedidoActivoPorMesa } from '../../api/pedidoApi'
import { parseApiError } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { useCaja } from '../../context/CajaContext'
import type { AreaProducto, ProductoResponse } from '../../types/catalogo'
import type { EstadoMesa, MesaRequest, MesaResponse } from '../../types/mesa'
import type { PedidoResponse } from '../../types/pedido'
import { useSmartPolling } from '../../hooks/useSmartPolling'
import CobrarMesaModal from './CobrarMesaModal'

interface MesaView { mesa: MesaResponse; pedido: PedidoResponse | null }
interface CartLine { lineId: string; product: ProductoResponse; quantity: number; note: string; paraLlevar: boolean }
const money = (amount: number) => new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(amount)
type MesaFormState = Pick<MesaRequest, 'numero' | 'capacidad'>
const blankMesa: MesaFormState = { numero: 1, capacidad: 4 }
const areaLabel: Record<AreaProducto, string> = { COCINA: 'Cocina', ESTANTE: 'Estante', ADICIONAL: 'Adicional' }

function newLineId() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`
}

function playReadyBell() {
  try {
    const audio = new window.AudioContext()
    const ring = () => {
      const oscillator = audio.createOscillator()
      const volume = audio.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(880, audio.currentTime)
      oscillator.frequency.setValueAtTime(1175, audio.currentTime + 0.12)
      volume.gain.setValueAtTime(0.0001, audio.currentTime)
      volume.gain.exponentialRampToValueAtTime(0.08, audio.currentTime + 0.025)
      volume.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.42)
      oscillator.connect(volume)
      volume.connect(audio.destination)
      oscillator.start()
      oscillator.stop(audio.currentTime + 0.43)
      oscillator.onended = () => { void audio.close() }
    }
    if (audio.state === 'suspended') void audio.resume().then(ring).catch(() => { void audio.close() })
    else ring()
  } catch {
    // El aviso visual sigue disponible si el navegador bloquea el sonido.
  }
}

function ServiceModeToggle({ value, onChange, lockToTakeaway = false }: { value: boolean; onChange: (value: boolean) => void; lockToTakeaway?: boolean }) {
  return <div className="cart-service-mode"><div className="cart-service-options"><button type="button" disabled={lockToTakeaway} title={lockToTakeaway ? 'Los pedidos sin mesa se registran para llevar' : undefined} className={!value ? 'selected' : ''} onClick={() => onChange(false)}>🍽️ En Mesa</button><button type="button" className={value ? 'selected takeaway' : ''} onClick={() => onChange(true)}>🥡 Para llevar</button></div></div>
}

export default function MesasPage() {
  const { user } = useAuth()
  const { cajaAbierta, cajaError, isLoadingCaja, refreshCaja } = useCaja()
  const isAdmin = user?.rol === 'ADMIN'
  const isMozo = user?.rol === 'MOZO'
  const canCharge = isAdmin || user?.rol === 'MOZO'
  const [mesaViews, setMesaViews] = useState<MesaView[]>([])
  const [products, setProducts] = useState<ProductoResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [selectedMesaId, setSelectedMesaId] = useState<number | null>(null)
  const [walkIn, setWalkIn] = useState(false)
  const [showProductPicker, setShowProductPicker] = useState(false)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('Todas')
  const [cart, setCart] = useState<CartLine[]>([])
  const [customerName, setCustomerName] = useState('')
  const [observations, setObservations] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const submittingRef = useRef(false)
  const [payingOrder, setPayingOrder] = useState<PedidoResponse | null>(null)
  const [tableModal, setTableModal] = useState(false)
  const [editingTable, setEditingTable] = useState<MesaResponse | null>(null)
  const [tableForm, setTableForm] = useState<MesaFormState>(blankMesa)
  const [savingTable, setSavingTable] = useState(false)
  const savingTableRef = useRef(false)
  const [changingMesaId, setChangingMesaId] = useState<number | null>(null)
  const [readyNotices, setReadyNotices] = useState<string[]>([])
  const previousOrderStates = useRef<Map<number, string> | null>(null)
  const readyNoticeTimer = useRef<number | null>(null)

  const refresh = useCallback(async (initial = false) => {
    if (initial) setLoading(true)
    setError('')
    try {
      const [mesas, availableProducts, allOrders] = await Promise.all([isAdmin ? listarTodasMesas() : listarMesas(), listarProductos(), listarPedidos()])
      const previousStates = previousOrderStates.current
      if (previousStates) {
        const newlyReady = allOrders.filter((order) => order.estado === 'LISTO' && previousStates.get(order.id) !== 'LISTO')
        if (newlyReady.length && (isAdmin || isMozo)) {
          setReadyNotices(newlyReady.map((order) => order.tipo === 'SALON'
            ? `🔔 Mesa ${order.mesaNumero ?? '—'} tiene su pedido listo en cocina`
            : `🔔 Pedido para llevar #${order.id} está listo en cocina`))
          if (readyNoticeTimer.current !== null) window.clearTimeout(readyNoticeTimer.current)
          readyNoticeTimer.current = window.setTimeout(() => setReadyNotices([]), 10000)
          playReadyBell()
        }
      }
      previousOrderStates.current = new Map(allOrders.map((order) => [order.id, order.estado]))
      const visibleTables = mesas.filter((mesa) => mesa.estado !== 'INACTIVA')
      const occupied = visibleTables.filter((mesa) => mesa.estado === 'OCUPADA')
      const pairs = await Promise.all(occupied.map(async ({ id }) => {
        try { return [id, await obtenerPedidoActivoPorMesa(id)] as const }
        catch (cause) { if (axios.isAxiosError(cause) && cause.response?.status === 404) return [id, null] as const; throw cause }
      }))
      const byMesa = new Map(pairs)
      setMesaViews(visibleTables.map((mesa) => ({ mesa, pedido: byMesa.get(mesa.id) ?? null })))
      setProducts(availableProducts.filter((product) => product.disponible && (product.area !== 'ESTANTE' || (product.stock ?? 0) > 0)))
    } catch (cause) { setError(parseApiError(cause)) }
    finally { setLoading(false) }
  }, [isAdmin, isMozo])

  const refreshNow = useSmartPolling(refresh, 5000, !isLoadingCaja && cajaAbierta)
  useEffect(() => () => {
    if (readyNoticeTimer.current !== null) window.clearTimeout(readyNoticeTimer.current)
  }, [])

  const selectedView = mesaViews.find((view) => view.mesa.id === selectedMesaId) ?? null
  const activeOrder = selectedView?.pedido ?? null
  const categories = useMemo(() => ['Todas', ...new Set(products.map((product) => product.categoria))], [products])
  const shownProducts = useMemo(() => products.filter((product) => (category === 'Todas' || product.categoria === category) && product.nombre.toLocaleLowerCase('es').includes(search.trim().toLocaleLowerCase('es'))), [products, category, search])
  const cartSubtotal = useMemo(() => cart.reduce((sum, line) => sum + (line.product.precioVenta + (line.paraLlevar ? line.product.cargoEnvase : 0)) * line.quantity, 0), [cart])
  const freeCount = useMemo(() => mesaViews.filter(({ mesa }) => mesa.estado === 'LIBRE').length, [mesaViews])
  const occupiedCount = useMemo(() => mesaViews.filter(({ mesa }) => mesa.estado === 'OCUPADA').length, [mesaViews])
  const reservedCount = useMemo(() => mesaViews.filter(({ mesa }) => mesa.estado === 'RESERVADA').length, [mesaViews])

  if (isLoadingCaja) return <div className="page-loading" role="status">Verificando que la caja del turno esté abierta…</div>
  if (cajaError) return <section className="salon-page"><header className="page-header salon-heading"><div className="page-heading-copy"><h1 className="page-title">Salón y Mesas</h1><p className="page-subtitle">Estado de mesas y atención en tiempo real</p></div></header><div className="cash-alert" role="alert">No se pudo verificar la caja: {cajaError}<button className="btn-secondary" onClick={() => void refreshCaja()}>Reintentar</button></div></section>
  if (!cajaAbierta) return <section className="salon-page">
    <header className="page-header salon-heading">
      <div className="page-heading-copy">
        <h1 className="page-title">Salón y Mesas</h1>
        <p className="page-subtitle">Estado de mesas y atención en tiempo real</p>
      </div>
    </header>
    <section className="surface-card cash-closed-notice" role="status" aria-labelledby="cash-closed-title">
      <div className="cash-closed-icon"><Wallet size={20}/></div>
      <div className="cash-closed-copy">
        <h2 id="cash-closed-title">Caja cerrada</h2>
        <p>Abre la caja para comenzar a atender.</p>
      </div>
      {user?.rol === 'ADMIN'
        ? <Link className="btn-primary module-primary" to="/caja">Abrir caja</Link>
        : <button className="btn-secondary module-secondary" onClick={() => void refreshCaja()}>Verificar</button>}
    </section>
  </section>

  function openMesa(mesaId: number) {
    setSelectedMesaId(mesaId); setWalkIn(false); setCart([]); setCustomerName(''); setObservations(''); setError(''); setSuccess(''); setShowProductPicker(false)
  }
  function openWalkIn() {
    setSelectedMesaId(null); setWalkIn(true); setCart([]); setCustomerName(''); setObservations(''); setError(''); setSuccess(''); setShowProductPicker(true)
  }
  function closeDrawer() { setSelectedMesaId(null); setWalkIn(false); setCart([]); setError('') }

  function canIncrease(line: CartLine) {
    if (line.product.area !== 'ESTANTE') return true
    const totalQuantity = cart.filter((item) => item.product.id === line.product.id).reduce((sum, item) => sum + item.quantity, 0)
    return totalQuantity < (line.product.stock ?? 0)
  }

  function addProduct(product: ProductoResponse) {
    setCart((current) => {
      const matchingLines = current.filter((line) => line.product.id === product.id)
      const totalQuantity = matchingLines.reduce((sum, line) => sum + line.quantity, 0)
      if (product.area === 'ESTANTE' && totalQuantity >= (product.stock ?? 0)) return current
      const mode = walkIn
      const existing = matchingLines.find((line) => line.paraLlevar === mode && line.note === '')
      if (existing) {
        return current.map((line) => line.lineId === existing.lineId ? { ...line, quantity: line.quantity + 1 } : line)
      }
      return [...current, { lineId: newLineId(), product, quantity: 1, note: '', paraLlevar: mode }]
    })
  }

  function changeQuantity(lineId: string, delta: number) {
    setCart((current) => {
      const line = current.find((item) => item.lineId === lineId)
      if (!line) return current
      const quantity = line.quantity + delta
      if (quantity < 1) return current.filter((item) => item.lineId !== lineId)
      const otherQuantity = current.filter((item) => item.product.id === line.product.id && item.lineId !== lineId).reduce((sum, item) => sum + item.quantity, 0)
      if (line.product.area === 'ESTANTE' && otherQuantity + quantity > (line.product.stock ?? 0)) return current
      return current.map((item) => item.lineId === lineId ? { ...item, quantity } : item)
    })
  }

  function setLineMode(lineId: string, paraLlevar: boolean) {
    setCart((current) => current.map((line) => line.lineId === lineId ? { ...line, paraLlevar } : line))
  }

  function updateCartLine(lineId: string, changes: Partial<Pick<CartLine, 'note' | 'paraLlevar'>>) {
    setCart((current) => current.map((line) => line.lineId === lineId ? { ...line, ...changes } : line))
  }

  async function sendToKitchen() {
    if (!cart.length || submittingRef.current) return
    submittingRef.current = true
    setSubmitting(true); setError('')
    const items = cart.map(({ product, quantity, note, paraLlevar }) => ({ productoId: product.id, cantidad: quantity, paraLlevar, ...(note.trim() ? { nota: note.trim() } : {}) }))
    try {
      if (activeOrder) {
        await agregarItemsPedido(activeOrder.id, { items })
        setSuccess(`Platos agregados al pedido #${activeOrder.id} y enviados a cocina.`)
        setError('')
        setCart([]); setShowProductPicker(false)
      } else {
        const created = await crearPedido({ tipo: walkIn ? 'PARA_LLEVAR' : 'SALON', ...(selectedMesaId !== null ? { mesaId: selectedMesaId } : {}), ...(customerName.trim() ? { clienteNombre: customerName.trim() } : {}), ...(observations.trim() ? { observaciones: observations.trim() } : {}), items })
        setSuccess(`Pedido #${created.id} enviado a cocina.`)
        closeDrawer()
      }
      await refreshNow()
    } catch (cause) { setError(parseApiError(cause)) }
    finally { submittingRef.current = false; setSubmitting(false) }
  }

  function openNewTable() { setEditingTable(null); setTableForm(blankMesa); setTableModal(true); setError('') }
  function editTable(mesa: MesaResponse) { setEditingTable(mesa); setTableForm({ numero: mesa.numero, capacidad: mesa.capacidad }); setTableModal(true); setError('') }
  async function saveTable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (savingTableRef.current) return; savingTableRef.current = true; setSavingTable(true); setError('')
    const payload: MesaRequest = { ...tableForm, zona: 'SALON' }
    try { if (editingTable) await actualizarMesa(editingTable.id, payload); else await crearMesa(payload); setTableModal(false); await refreshNow() }
    catch (cause) { setError(parseApiError(cause)) }
    finally { savingTableRef.current = false; setSavingTable(false) }
  }

  async function retireMesa(mesa: MesaResponse) {
    if (!isAdmin || mesa.estado !== 'LIBRE' || changingMesaId !== null) return
    if (!window.confirm(`¿Retirar la Mesa ${mesa.numero} del salón?`)) return
    setChangingMesaId(mesa.id)
    setError('')
    try {
      await cambiarEstadoMesa(mesa.id, { estado: 'INACTIVA' })
      setSuccess(`Mesa ${mesa.numero} retirada del salón.`)
      await refreshNow()
    } catch (cause) { setError(`No se pudo retirar la mesa. ${parseApiError(cause)}`) }
    finally { setChangingMesaId(null) }
  }

  async function changeMesaState(mesa: MesaResponse, estado: Extract<EstadoMesa, 'LIBRE' | 'RESERVADA'>) {
    if (!canCharge || changingMesaId !== null) return
    setChangingMesaId(mesa.id)
    setError('')
    try {
      await cambiarEstadoMesa(mesa.id, { estado })
      setSuccess(estado === 'RESERVADA' ? `Mesa ${mesa.numero} reservada.` : `Reserva de Mesa ${mesa.numero} quitada.`)
      await refreshNow()
    } catch (cause) { setError(parseApiError(cause)) }
    finally { setChangingMesaId(null) }
  }

  return <section className="salon-page">
    <header className="page-header salon-heading"><div className="page-heading-copy"><h1 className="page-title">Salón y Mesas</h1><p className="page-subtitle">Estado de mesas y atención en tiempo real</p></div><div className="salon-header-actions"><div className="salon-quick-stats"><span><i className="salon-free-dot"/>{freeCount} libres</span><span><i className="salon-busy-dot"/>{occupiedCount} ocupadas</span>{reservedCount > 0 && <span><i className="salon-reserved-dot"/>{reservedCount} reservadas</span>}</div><button className="takeaway-button" onClick={openWalkIn}><ShoppingBag size={16}/>Para llevar</button>{isAdmin && <button className="btn-primary module-primary" onClick={openNewTable}><Plus size={16}/> Nueva mesa</button>}</div></header>
    {error && !selectedMesaId && <div className="module-alert" role="alert">{error}<button onClick={() => setError('')} aria-label="Cerrar"><X size={15}/></button></div>}{success && <div className="salon-success" role="status">{success}<button onClick={() => setSuccess('')} aria-label="Cerrar"><X size={14}/></button></div>}
    {readyNotices.length > 0 && <div className="ready-order-toast" role="status" aria-live="polite">{readyNotices.map((notice) => <p key={notice}><BellRing size={17}/>{notice}</p>)}<button onClick={() => setReadyNotices([])} aria-label="Cerrar aviso"><X size={15}/></button></div>}
    {loading ? <div className="module-loading">Cargando salón…</div> : <div className="salon-grid">{mesaViews.map(({ mesa, pedido }) => <article className={`surface-card salon-table-card ${mesa.estado.toLowerCase()}`} key={mesa.id}>
      <button type="button" className="salon-table-open" onClick={() => openMesa(mesa.id)}><div className="salon-card-top"><div className="salon-chair-icon"><Armchair size={21}/></div><span className={`salon-state-badge ${mesa.estado.toLowerCase()}`}><i/>{mesa.estado === 'LIBRE' ? 'Libre' : mesa.estado === 'OCUPADA' ? 'Ocupada' : 'Reservada'}</span></div><strong className="salon-table-number">Mesa {mesa.numero}</strong><div className="salon-table-meta"><span><UsersRound size={13}/>{mesa.capacidad} personas</span></div>{pedido ? <div className="salon-order-summary"><span>Pedido #{pedido.id}</span><strong>{money(pedido.total)}</strong>{pedido.estado === 'LISTO' && <em className="salon-ready-badge"><BellRing size={13}/>Pedido listo</em>}</div> : mesa.estado === 'OCUPADA' ? <div className="salon-order-summary missing">Cargando cuenta…</div> : null}</button>
      {(isAdmin || isMozo) && (mesa.estado === 'LIBRE' || mesa.estado === 'RESERVADA') && <div className="salon-table-actions">{isAdmin && mesa.estado === 'LIBRE' && <><button type="button" onClick={() => editTable(mesa)}><Edit3 size={13}/>Editar</button><button type="button" disabled={changingMesaId !== null} onClick={() => void retireMesa(mesa)}>{changingMesaId === mesa.id ? 'Retirando…' : 'Retirar'}</button></>}{mesa.estado === 'LIBRE' && <button type="button" disabled={changingMesaId !== null} onClick={() => void changeMesaState(mesa, 'RESERVADA')}>{changingMesaId === mesa.id ? 'Guardando…' : 'Reservar'}</button>}{mesa.estado === 'RESERVADA' && <><button type="button" onClick={() => openMesa(mesa.id)}>Atender</button><button type="button" disabled={changingMesaId !== null} onClick={() => void changeMesaState(mesa, 'LIBRE')}>{changingMesaId === mesa.id ? 'Guardando…' : 'Liberar'}</button></>}</div>}
    </article>)}</div>}

    {(selectedMesaId !== null || walkIn) && <div className="salon-drawer-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDrawer() }}><section className="salon-drawer" role="dialog" aria-modal="true" aria-labelledby="salon-drawer-title"><header className="salon-drawer-heading"><div><h2 id="salon-drawer-title">{walkIn ? 'Pedido Para Llevar' : selectedView ? `Mesa ${selectedView.mesa.numero}` : 'Mesa'}</h2></div><button aria-label="Cerrar panel" onClick={closeDrawer}><X size={19}/></button></header>
      {error && <div className="module-alert drawer-alert" role="alert">{error}<button onClick={() => setError('')} aria-label="Cerrar"><X size={15}/></button></div>}
      <div className="salon-drawer-body"><section className={`drawer-catalog ${showProductPicker || !activeOrder ? '' : 'collapsed'}`}><div className="drawer-catalog-heading"><h3>{activeOrder ? 'Agregar platos' : 'Productos'}</h3>{activeOrder && <button className="btn-secondary drawer-secondary" onClick={() => setShowProductPicker(false)}>Ver cuenta</button>}</div>{(showProductPicker || !activeOrder) && <><div className="drawer-search"><Search size={15}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar producto" className="field-input"/></div><div className="drawer-categories">{categories.map((item) => <button className={category === item ? 'active' : ''} key={item} onClick={() => setCategory(item)}>{item}</button>)}</div><div className="drawer-product-grid">{shownProducts.map((product) => <button className="drawer-product" key={product.id} onClick={() => addProduct(product)}><span>{areaLabel[product.area]}</span><strong>{product.nombre}</strong><small>{money(product.precioVenta)}</small>{product.area === 'ESTANTE' && <em>{product.stock} disp.</em>}</button>)}{shownProducts.length === 0 && <div className="drawer-no-products">Sin productos</div>}</div></>}</section>
      <aside className="drawer-account"><div className="drawer-account-content">{activeOrder ? <><div className="drawer-account-title"><div><h3>Cuenta activa</h3><span>Abierta {new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit' }).format(new Date(activeOrder.creadoEn))}</span></div><span className={`order-status ${activeOrder.estado.toLowerCase()}`}>{activeOrder.estado === 'PENDIENTE' ? 'Pendiente' : activeOrder.estado === 'LISTO' ? 'Listo' : activeOrder.estado === 'ENTREGADO' ? 'Entregado' : activeOrder.estado === 'PAGADO' ? 'Pagado' : activeOrder.estado === 'CANCELADO' ? 'Cancelado' : activeOrder.estado}</span></div><div className="drawer-existing-items">{(Array.isArray(activeOrder.items) ? activeOrder.items : []).map((item) => <div className="drawer-existing-line" key={item.id}><span><b>{item.cantidad}×</b> {item.productoNombre}</span><em className={`drawer-area-badge ${item.area.toLowerCase()}`}>{item.area === 'COCINA' ? 'Cocina' : item.area === 'ESTANTE' ? 'Estante' : 'Adicional'}</em>{item.paraLlevar && <em className="takeaway-item-badge">🥡 PARA LLEVAR</em>}<strong>{money(item.subtotal + item.cargoEnvaseTotal)}</strong>{item.nota && <small>Nota: {item.nota}</small>}</div>)}</div><div className="drawer-total-line"><span>Total actual</span><strong>{money(activeOrder.total)}</strong></div>{showProductPicker && <div className="drawer-cart-pending"><h4>Nuevos platos</h4>{cart.map((line) => <div className="drawer-cart-line" key={line.lineId}><div><b>{line.quantity}× {line.product.nombre}</b><small>{money((line.product.precioVenta + (line.paraLlevar ? line.product.cargoEnvase : 0)) * line.quantity)}</small></div><div className="quantity-control"><button onClick={() => changeQuantity(line.lineId, -1)} aria-label="Disminuir"><span>−</span></button><span>{line.quantity}</span><button disabled={!canIncrease(line)} onClick={() => changeQuantity(line.lineId, 1)} aria-label="Aumentar"><span>+</span></button></div><ServiceModeToggle value={line.paraLlevar} onChange={(value) => setLineMode(line.lineId, value)}/><input maxLength={200} placeholder="Nota" value={line.note} onChange={(event) => updateCartLine(line.lineId, { note: event.target.value })} className="field-input"/></div>)}{cart.length > 0 && <div className="drawer-total-line pending"><span>Adición</span><strong>{money(cartSubtotal)}</strong></div>}</div>}</> : <><div className="drawer-account-title"><div><h3>{walkIn ? 'Pedido Para Llevar' : 'Nueva cuenta'}</h3></div><Utensils size={19}/></div>{walkIn && <label className="drawer-field">Nombre del cliente <input maxLength={120} value={customerName} onChange={(event) => setCustomerName(event.target.value)} className="field-input"/></label>}<div className="drawer-cart-lines">{cart.map((line) => <div className="drawer-cart-line" key={line.lineId}><div><b>{line.quantity}× {line.product.nombre}</b><small>{money((line.product.precioVenta + (line.paraLlevar ? line.product.cargoEnvase : 0)) * line.quantity)}</small></div><div className="quantity-control"><button onClick={() => changeQuantity(line.lineId, -1)} aria-label="Disminuir"><span>−</span></button><span>{line.quantity}</span><button disabled={!canIncrease(line)} onClick={() => changeQuantity(line.lineId, 1)} aria-label="Aumentar"><span>+</span></button></div><ServiceModeToggle lockToTakeaway={walkIn} value={line.paraLlevar} onChange={(value) => setLineMode(line.lineId, value)}/><input maxLength={200} placeholder="Nota" value={line.note} onChange={(event) => updateCartLine(line.lineId, { note: event.target.value })} className="field-input"/></div>)}{cart.length === 0 && <div className="drawer-cart-empty">Sin productos</div>}</div>{!walkIn && <label className="drawer-field">Observaciones <textarea maxLength={300} rows={2} value={observations} onChange={(event) => setObservations(event.target.value)} placeholder="Observaciones" className="field-input"/></label>}</>}</div>
        <div className="drawer-footer">{activeOrder && canCharge && <button className="btn-primary drawer-charge" onClick={() => setPayingOrder(activeOrder)}>Cobrar</button>}{!activeOrder && <div className="drawer-total-line"><span>Total</span><strong>{money(cartSubtotal)}</strong></div>}{activeOrder && !showProductPicker && <button className="btn-primary drawer-primary" onClick={() => setShowProductPicker(true)}><Plus size={15}/> Agregar</button>}{(!activeOrder || showProductPicker) && <button className="btn-primary drawer-primary" disabled={!cart.length || submitting} onClick={() => void sendToKitchen()}>{submitting ? 'Enviando…' : 'Enviar'}</button>}</div>
      </aside></div></section></div>}

    {tableModal && <div className="module-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setTableModal(false) }}><section className="surface-card module-modal compact" role="dialog" aria-modal="true" aria-labelledby="salon-table-modal-title"><button className="module-modal-close" onClick={() => setTableModal(false)} aria-label="Cerrar"><X size={18}/></button><h2 id="salon-table-modal-title">{editingTable ? 'Editar mesa' : 'Nueva mesa'}</h2><form className="module-form" onSubmit={saveTable}><div className="form-columns"><label>Número<input type="number" min="1" required value={tableForm.numero} onChange={(event) => setTableForm({ ...tableForm, numero: Number(event.target.value) })} className="field-input"/></label><label>Capacidad<input type="number" min="1" required value={tableForm.capacidad} onChange={(event) => setTableForm({ ...tableForm, capacidad: Number(event.target.value) })} className="field-input"/></label></div>{error && <div className="module-alert" role="alert">{error}</div>}<div className="module-form-actions"><button type="button" className="btn-secondary module-secondary" onClick={() => setTableModal(false)}>Cancelar</button><button className="btn-primary module-primary" disabled={savingTable}>{savingTable ? 'Guardando…' : editingTable ? 'Guardar' : 'Crear'}</button></div></form></section></div>}
    {payingOrder && <CobrarMesaModal pedido={payingOrder} onClose={() => setPayingOrder(null)} onPaid={() => { setPayingOrder(null); closeDrawer(); void refreshNow() }}/ >}
  </section>
}
