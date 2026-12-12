import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Edit3, PackagePlus, Plus, Search, X } from 'lucide-react'
import { actualizarProducto, cambiarEstadoProducto, crearProducto, listarProductos, listarTodosProductos } from '../../api/catalogoApi'
import { parseApiError } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import type { AreaProducto, ProductoRequest, ProductoResponse } from '../../types/catalogo'

const areas: AreaProducto[] = ['COCINA', 'ESTANTE', 'ADICIONAL']
const emptyForm: ProductoRequest = { nombre: '', categoria: '', area: 'COCINA', precioVenta: 0, cargoEnvase: 0, stock: null }
const currency = (amount: number) => new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(amount)
const categoryLabel = (category: string) => {
  const normalized = category.trim().toLocaleUpperCase('es')
  if (normalized === 'COCINA') return 'Cocina'
  if (normalized === 'ESTANTE') return 'Estante'
  if (normalized === 'ADICIONAL') return 'Adicional'
  return category.trim()
}

export default function CatalogoPage() {
  const { user } = useAuth()
  const isAdmin = user?.rol === 'ADMIN'
  const [products, setProducts] = useState<ProductoResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [area, setArea] = useState<AreaProducto | ''>('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<ProductoResponse | null>(null)
  const [customCategory, setCustomCategory] = useState(false)
  const [form, setForm] = useState<ProductoRequest>(emptyForm)
  const [saving, setSaving] = useState(false)

  const refresh = useCallback(async () => {
    setLoading(true); setError('')
    try { setProducts(isAdmin ? await listarTodosProductos() : await listarProductos(area || undefined)) }
    catch (cause) { setError(parseApiError(cause)) }
    finally { setLoading(false) }
  }, [isAdmin, area])
  // eslint-disable-next-line react-hooks/set-state-in-effect -- Loads the catalogue when filters or permissions change.
  useEffect(() => { void refresh() }, [refresh])

  const categories = useMemo(() => [...new Set(products.map((product) => product.categoria))].sort((a, b) => a.localeCompare(b, 'es')), [products])
  const filtered = useMemo(() => products.filter((product) =>
    (!isAdmin || !area || product.area === area) &&
    (!category || product.categoria === category) &&
    product.nombre.toLocaleLowerCase('es').includes(search.trim().toLocaleLowerCase('es')),
  ), [products, isAdmin, area, category, search])

  function openCreate() { setEditing(null); setForm(emptyForm); setCustomCategory(false); setModalOpen(true); setError('') }
  function openEdit(product: ProductoResponse) {
    setEditing(product)
    setCustomCategory(!categories.includes(product.categoria))
    setForm({ nombre: product.nombre, categoria: product.categoria, area: product.area, precioVenta: product.precioVenta, cargoEnvase: product.cargoEnvase, stock: product.stock })
    setModalOpen(true); setError('')
  }

  async function submitProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError('')
    const payload = { ...form, stock: form.area === 'ESTANTE' ? Number(form.stock) : null }
    try {
      if (editing) await actualizarProducto(editing.id, payload)
      else await crearProducto(payload)
      setModalOpen(false); await refresh()
    } catch (cause) { setError(parseApiError(cause)) }
    finally { setSaving(false) }
  }

  async function toggleAvailability(product: ProductoResponse) {
    setError('')
    try { await cambiarEstadoProducto(product.id, { disponible: !product.disponible }); await refresh() }
    catch (cause) { setError(parseApiError(cause)) }
  }

  return <section className="module-page catalog-page">
    <div className="page-header module-heading"><div className="page-heading-copy"><h1 className="page-title">Productos</h1><p className="page-subtitle">Catálogo de platos, bebidas y adicionales</p></div>{isAdmin && <button className="btn-primary module-primary" onClick={openCreate}><Plus size={16}/> Nuevo producto</button>}</div>
    {error && <div className="module-alert" role="alert">{error}<button onClick={() => setError('')} aria-label="Cerrar"><X size={15}/></button></div>}
    <div className="catalog-toolbar"><label className="catalog-search"><Search size={16}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar producto" className="field-input"/></label><select value={category} onChange={(event) => setCategory(event.target.value)} className="field-input"><option value="">Todas las categorías</option>{categories.map((item) => <option key={item} value={item}>{categoryLabel(item)}</option>)}</select><select value={area} onChange={(event) => setArea(event.target.value as AreaProducto | '')} className="field-input"><option value="">Todas las áreas</option>{areas.map((item) => <option key={item} value={item}>{item === 'COCINA' ? 'Cocina' : item === 'ESTANTE' ? 'Estante' : 'Adicional'}</option>)}</select><span className="catalog-count">{filtered.length} productos</span></div>
    {loading ? <div className="module-loading">Cargando…</div> : filtered.length ? <div className="product-grid">{filtered.map((product) => <article className="surface-card product-card" key={product.id}><div className="product-card-top"><div className="product-symbol"><PackagePlus size={19}/></div><span className={`area-badge ${product.area.toLowerCase()}`}>{product.area === 'COCINA' ? 'Cocina' : product.area === 'ESTANTE' ? 'Estante' : 'Adicional'}</span></div><div className="product-card-copy"><span className="product-category">{product.categoria}</span><h2>{product.nombre}</h2></div><div className="product-card-meta"><strong>{currency(product.precioVenta)}</strong>{product.area === 'ESTANTE' && <span className={`stock-indicator ${(product.stock ?? 0) < 5 ? 'low' : ''}`}>Stock: {product.stock ?? 0}</span>}</div><div className="product-card-foot"><span className={`availability ${product.disponible ? 'available' : 'unavailable'}`}><i/>{product.disponible ? 'Activo' : 'Inactivo'}</span>{isAdmin && <div className="product-actions"><button className="edit-product" onClick={() => openEdit(product)} aria-label={`Editar ${product.nombre}`}><Edit3 size={14}/> Editar</button><button className={`availability-toggle ${product.disponible ? 'on' : ''}`} role="switch" aria-checked={product.disponible} aria-label={`${product.disponible ? 'Desactivar' : 'Activar'} ${product.nombre}`} onClick={() => void toggleAvailability(product)}><i/></button></div>}</div></article>)}</div> : <div className="module-empty">Sin productos</div>}

    {modalOpen && <div className="module-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModalOpen(false) }}><section className="surface-card module-modal" role="dialog" aria-modal="true" aria-labelledby="product-modal-title"><button className="module-modal-close" onClick={() => setModalOpen(false)} aria-label="Cerrar"><X size={18}/></button><h2 id="product-modal-title">{editing ? 'Editar producto' : 'Nuevo producto'}</h2><form onSubmit={submitProduct} className="module-form"><label>Nombre<input required value={form.nombre} onChange={(event) => setForm({ ...form, nombre: event.target.value })} placeholder="Nombre" className="field-input"/></label><label>Categoría<select required value={customCategory ? '__custom__' : form.categoria} onChange={(event) => { const value = event.target.value; setCustomCategory(value === '__custom__'); setForm({ ...form, categoria: value === '__custom__' ? '' : value }) }} className="field-input"><option value="" disabled>Seleccionar categoría</option>{categories.map((item) => <option key={item} value={item}>{categoryLabel(item)}</option>)}<option value="__custom__">Nueva categoría…</option></select>{customCategory && <input required autoFocus value={form.categoria} onChange={(event) => setForm({ ...form, categoria: event.target.value })} placeholder="Nombre de categoría" className="field-input"/>}</label><div className="form-columns"><label>Área<select value={form.area} onChange={(event) => setForm({ ...form, area: event.target.value as AreaProducto, stock: event.target.value === 'ESTANTE' ? (form.stock ?? 0) : null })} className="field-input">{areas.map((item) => <option key={item} value={item}>{item === 'COCINA' ? 'Cocina' : item === 'ESTANTE' ? 'Estante' : 'Adicional'}</option>)}</select></label><label>Precio de venta<input type="number" min="0.01" step="0.01" required value={form.precioVenta || ''} onChange={(event) => setForm({ ...form, precioVenta: Number(event.target.value) })} className="field-input"/></label></div><div className="form-columns"><label>Cargo de envase<input type="number" min="0" step="0.01" required value={form.cargoEnvase} onChange={(event) => setForm({ ...form, cargoEnvase: Number(event.target.value) })} className="field-input"/></label>{form.area === 'ESTANTE' && <label>Existencias iniciales<input type="number" min="0" step="1" required value={form.stock ?? 0} onChange={(event) => setForm({ ...form, stock: Number(event.target.value) })} className="field-input"/></label>}</div>{error && <div className="module-alert" role="alert">{error}</div>}<div className="module-form-actions"><button type="button" className="btn-secondary module-secondary" onClick={() => setModalOpen(false)}>Cancelar</button><button className="btn-primary module-primary" disabled={saving}>{saving ? 'Guardando…' : editing ? 'Guardar' : 'Crear'}</button></div></form></section></div>}
  </section>
}
