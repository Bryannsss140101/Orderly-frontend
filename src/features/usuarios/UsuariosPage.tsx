import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Eye, EyeOff, UserPlus } from 'lucide-react'
import { registerUser } from '../../api/authApi'
import { cambiarEstadoUsuario, eliminarUsuario, listarUsuarios } from '../../api/usuarioApi'
import { parseApiError } from '../../api/client'
import type { RegisterRequest, Rol, UsuarioResponse } from '../../types/auth'

const initialForm: RegisterRequest = { nombre: '', username: '', password: '', rol: 'MOZO' }
const roleNames: Record<Rol, string> = { ADMIN: 'Administrador', MOZO: 'Mozo', CHEF: 'Chef' }

export default function UsuariosPage() {
  const [form, setForm] = useState<RegisterRequest>(initialForm)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState<UsuarioResponse | null>(null)
  const [users, setUsers] = useState<UsuarioResponse[]>([])
  const [loadingUsers, setLoadingUsers] = useState(true)
  const [updatingUserId, setUpdatingUserId] = useState<number | null>(null)
  const [showPassword, setShowPassword] = useState(false)

  const refreshUsers = useCallback(async () => {
    setLoadingUsers(true)
    try { setUsers(await listarUsuarios()) }
    catch (cause) { setError(parseApiError(cause)) }
    finally { setLoadingUsers(false) }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- Loads staff accounts when the admin opens this page.
  useEffect(() => { void refreshUsers() }, [refreshUsers])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setCreated(null)
    setBusy(true)
    try {
      const user = await registerUser(form)
      setCreated(user)
      setForm(initialForm)
      await refreshUsers()
    } catch (cause) {
      setError(parseApiError(cause))
    } finally {
      setBusy(false)
    }
  }

  async function toggleUser(user: UsuarioResponse) {
    if (updatingUserId !== null) return
    setUpdatingUserId(user.id)
    setError('')
    try {
      const updated = await cambiarEstadoUsuario(user.id, { activo: !user.activo })
      setUsers((current) => current.map((item) => item.id === updated.id ? updated : item))
    } catch (cause) { setError(parseApiError(cause)) }
    finally { setUpdatingUserId(null) }
  }

  async function deleteUser(user: UsuarioResponse) {
    if (updatingUserId !== null || !window.confirm(`¿Eliminar la cuenta de ${user.nombre}? Esta acción no se puede deshacer.`)) return
    setUpdatingUserId(user.id)
    setError('')
    try {
      await eliminarUsuario(user.id)
      setUsers((current) => current.filter((item) => item.id !== user.id))
    } catch (cause) { setError(parseApiError(cause)) }
    finally { setUpdatingUserId(null) }
  }

  return <section className="users-page">
    <header className="page-header"><div className="page-heading-copy"><h1 className="page-title">Usuarios</h1><p className="page-subtitle">Personal y permisos de acceso</p></div></header>
    {error && <div className="module-alert" role="alert">{error}</div>}
    <form className="user-form" onSubmit={handleSubmit}>
      <div className="user-form-heading"><div className="user-form-icon"><UserPlus size={19}/></div><div><strong>Nuevo usuario</strong></div></div>
      <div className="user-form-grid">
        <label>Nombre<input autoComplete="name" required value={form.nombre} onChange={(event) => setForm({ ...form, nombre: event.target.value })} placeholder="Nombre" className="field-input"/></label>
        <label>Usuario<input autoComplete="off" required value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} placeholder="Usuario" className="field-input"/></label>
        <div className="user-password-group"><label htmlFor="new-user-password">Contraseña</label><div className="password-field"><input id="new-user-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" required minLength={1} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} className="field-input"/><button className="password-toggle" type="button" aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div></div>
        <label>Rol<select value={form.rol} onChange={(event) => setForm({ ...form, rol: event.target.value as Rol })} className="field-input">{(['MOZO', 'CHEF'] as Rol[]).map((role) => <option key={role} value={role}>{roleNames[role]}</option>)}</select></label>
      </div>
      {created && <div className="success-message" role="status">Creado: <strong>{created.username}</strong> · {roleNames[created.rol]}</div>}
      <div className="user-form-actions"><button className="btn-primary submit-button" disabled={busy}>{busy ? 'Creando usuario…' : 'Crear usuario'}</button></div>
    </form>
    <section className="surface-card staff-list" aria-labelledby="staff-list-title">
      <header><div><h2 id="staff-list-title">Cuentas</h2></div><span>{users.length}</span></header>
      {loadingUsers ? <div className="module-loading">Cargando…</div> : users.length ? <div className="staff-table-wrap"><table className="data-table staff-table"><thead><tr><th>Nombre</th><th>Usuario</th><th>Rol</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>{users.map((person) => <tr key={person.id}><td>{person.nombre}</td><td>{person.username}</td><td>{roleNames[person.rol]}</td><td><span className={`staff-status ${person.activo ? 'active' : 'inactive'}`}>{person.activo ? 'Activo' : 'Inactivo'}</span></td><td><div className="staff-actions">{updatingUserId === person.id ? <span className="staff-action-progress">Guardando…</span> : <><button className="staff-toggle" disabled={updatingUserId !== null} onClick={() => void toggleUser(person)}>{person.activo ? 'Desactivar' : 'Activar'}</button>{!person.activo && <button className="staff-delete" disabled={updatingUserId !== null} onClick={() => void deleteUser(person)}>Eliminar</button>}</>}</div></td></tr>)}</tbody></table></div> : <div className="module-empty">Sin usuarios</div>}
    </section>
  </section>
}
