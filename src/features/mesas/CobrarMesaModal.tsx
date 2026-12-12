import { useRef, useState } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import { pagarPedido } from '../../api/pedidoApi'
import { parseApiError } from '../../api/client'
import type { MetodoPago, PedidoResponse } from '../../types/pedido'

const methods: { value: MetodoPago; label: string }[] = [
  { value: 'EFECTIVO', label: 'Efectivo' },
  { value: 'YAPE', label: 'Yape' },
  { value: 'PLIN', label: 'Plin' },
  { value: 'TARJETA', label: 'Tarjeta' },
]
const money = (amount: number) => new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(amount)
const cents = (amount: number) => Math.round(amount * 100)
interface PayLine { metodoPago: MetodoPago; monto: string }

export default function CobrarMesaModal({ pedido, onClose, onPaid }: { pedido: PedidoResponse; onClose: () => void; onPaid: (paid: PedidoResponse) => void }) {
  const [lines, setLines] = useState<PayLine[]>([{ metodoPago: 'EFECTIVO', monto: String(pedido.total.toFixed(2)) }])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const totalInCents = cents(pedido.total)
  const paidInCents = lines.reduce((sum, line) => sum + cents(Number(line.monto) || 0), 0)
  const remaining = (totalInCents - paidInCents) / 100
  const valid = lines.length > 0 && lines.every((line) => Number(line.monto) > 0 && Number.isFinite(Number(line.monto)) && Number(Number(line.monto).toFixed(2)) === Number(line.monto)) && paidInCents === totalInCents

  function setLineAmount(index: number, value: string) {
    setLines((current) => {
      const next = current.map((line, lineIndex) => lineIndex === index ? { ...line, monto: value } : line)
      if (index < next.length - 1) {
        const parsed = Number(value) || 0
        const sumOther = next.reduce((sum, line, lineIndex) => lineIndex !== index && lineIndex !== index + 1 ? sum + (Number(line.monto) || 0) : sum, 0)
        next[index + 1] = { ...next[index + 1], monto: Math.max(0, pedido.total - parsed - sumOther).toFixed(2) }
      }
      return next
    })
  }

  function addLine() {
    setLines((current) => [...current, { metodoPago: 'EFECTIVO', monto: Math.max(0, remaining).toFixed(2) }])
  }

  async function submit() {
    if (!valid || savingRef.current) return
    savingRef.current = true
    setSaving(true); setError('')
    try {
      const paid = await pagarPedido(pedido.id, { pagos: lines.map((line) => ({ metodoPago: line.metodoPago, monto: Number(Number(line.monto).toFixed(2)) })) })
      window.dispatchEvent(new Event('caja:refresh'))
      onPaid(paid)
    } catch (cause) { setError(parseApiError(cause)) }
    finally { savingRef.current = false; setSaving(false) }
  }

  return <div className="order-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}><section className="surface-card order-modal split-payment-modal" role="dialog" aria-modal="true" aria-labelledby="pay-table-title"><button className="order-modal-close" onClick={onClose} disabled={saving} aria-label="Cerrar"><X size={18}/></button><h2 id="pay-table-title">Cobrar</h2>
    <div className="payment-items">{(Array.isArray(pedido.items) ? pedido.items : []).map((item) => <div key={item.id}><span>{item.cantidad} × {item.productoNombre}</span><strong>{money(item.subtotal + item.cargoEnvaseTotal)}</strong></div>)}</div><div className="payment-total"><span>Total a pagar</span><strong>{money(pedido.total)}</strong></div>
    <div className="payment-lines-heading"><span>Pagos</span><button onClick={addLine}><Plus size={13}/>Agregar método</button></div>
    <div className="split-payment-lines">{lines.map((line, index) => <div className="split-payment-line" key={index}><select aria-label={`Método de pago ${index + 1}`} value={line.metodoPago} onChange={(event) => setLines((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, metodoPago: event.target.value as MetodoPago } : item))} className="field-input">{methods.map((method) => <option key={method.value} value={method.value}>{method.label}</option>)}</select><div className="split-amount"><span>S/</span><input aria-label={`Monto del pago ${index + 1}`} type="number" min="0.01" step="0.01" value={line.monto} onChange={(event) => setLineAmount(index, event.target.value)} className="field-input"/></div><button className="remove-payment" disabled={lines.length === 1} aria-label="Quitar método" onClick={() => setLines((current) => current.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={14}/></button></div>)}</div>
    <div className={`payment-remaining ${remaining === 0 ? 'balanced' : ''}`}><span>{remaining > 0 ? 'Pendiente' : remaining < 0 ? 'Exceso' : 'Monto cubierto'}</span><strong>{money(Math.abs(remaining))}</strong></div>
    {error && <div className="module-alert" role="alert">{error}</div>}<div className="module-form-actions"><button className="btn-secondary module-secondary" onClick={onClose} disabled={saving}>Cancelar</button><button className="btn-primary module-primary" onClick={() => void submit()} disabled={!valid || saving}>{saving ? 'Cobrando…' : 'Cobrar'}</button></div>
  </section></div>
}
