import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Check, Pencil, Plus, Store, X } from 'lucide-react'
import { actualizarLocal, crearLocal, listarLocales, type LocalResponse } from '../../api/localApi'
import { LOCAL_ID_KEY, parseApiError } from '../../api/client'

export default function LocalesPage() {
  const [locales, setLocales] = useState<LocalResponse[]>([])
  const [nombre, setNombre] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editingName, setEditingName] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true)
    try { setLocales(await listarLocales()) }
    catch (cause) { setError(parseApiError(cause)) }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { void refresh() }, [refresh])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await crearLocal(nombre.trim())
      setNombre('')
      await refresh()
    } catch (cause) { setError(parseApiError(cause)) }
    finally { setSaving(false) }
  }

  async function toggle(local: LocalResponse) {
    setError('')
    try {
      const updated = await actualizarLocal(local.id, { nombre: local.nombre, activo: !local.activo })
      setLocales((items) => items.map((item) => item.id === updated.id ? updated : item))
      if (!updated.activo && localStorage.getItem(LOCAL_ID_KEY) === String(updated.id)) {
        const next = locales.find((item) => item.id !== updated.id && item.activo)
        if (next) localStorage.setItem(LOCAL_ID_KEY, String(next.id))
        window.location.reload()
      }
    } catch (cause) { setError(parseApiError(cause)) }
  }

  async function saveName(local: LocalResponse) {
    setError('')
    try {
      const updated = await actualizarLocal(local.id, { nombre: editingName.trim(), activo: local.activo })
      setLocales((items) => items.map((item) => item.id === updated.id ? updated : item))
      setEditingId(null)
    } catch (cause) { setError(parseApiError(cause)) }
  }

  return <section className="locations-page">
    <header className="page-header"><div className="page-heading-copy"><h1 className="page-title">Locales</h1></div></header>
    {error && <div className="module-alert" role="alert">{error}</div>}
    <form className="location-form surface-card" onSubmit={handleSubmit}>
      <div className="location-form-title"><span><Store size={18}/></span><h2>Nuevo local</h2></div>
      <div className="location-form-controls"><input className="field-input" aria-label="Nombre del local" placeholder="Nombre del local" value={nombre} onChange={(event) => setNombre(event.target.value)} required maxLength={120}/><button className="btn-primary" type="submit" disabled={saving}><Plus size={16}/>{saving ? 'Guardando…' : 'Agregar'}</button></div>
    </form>
    <section className="surface-card locations-list" aria-label="Locales">
      {loading ? <div className="module-loading">Cargando…</div> : locales.length ? locales.map((local) => <article className="location-row" key={local.id}><div className="location-icon"><Store size={17}/></div>{editingId === local.id ? <input className="field-input location-edit-input" value={editingName} onChange={(event) => setEditingName(event.target.value)} maxLength={120} aria-label="Nombre del local"/> : <strong>{local.nombre}</strong>}<span className={`location-status ${local.activo ? 'active' : 'inactive'}`}>{local.activo ? 'Activo' : 'Inactivo'}</span><div className="location-row-actions">{editingId === local.id ? <><button className="staff-toggle" onClick={() => void saveName(local)} aria-label="Guardar nombre"><Check size={15}/></button><button className="staff-toggle" onClick={() => setEditingId(null)} aria-label="Cancelar"><X size={15}/></button></> : <><button className="staff-toggle" onClick={() => { setEditingId(local.id); setEditingName(local.nombre) }} aria-label="Editar local"><Pencil size={14}/></button><button className="staff-toggle" onClick={() => void toggle(local)}>{local.activo ? 'Desactivar' : 'Activar'}</button></>}</div></article>) : <div className="module-empty">Sin locales</div>}
    </section>
  </section>
}
