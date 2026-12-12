import { useState, type FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff, LockKeyhole, Store, UserRound } from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { parseApiError } from '../../api/client'
import { useAuth } from '../../context/AuthContext'

export default function RegistroEmpresaPage() {
  const { registrarEmpresa, isAuthenticated, isLoading } = useAuth()
  const [empresa, setEmpresa] = useState('')
  const [local, setLocal] = useState('')
  const [nombre, setNombre] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  if (isAuthenticated) return <Navigate to="/" replace />

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    try {
      await registrarEmpresa({ empresa: empresa.trim(), local: local.trim(), nombre: nombre.trim(), username: username.trim(), password })
      navigate('/', { replace: true })
    } catch (cause) { setError(parseApiError(cause)) }
  }

  return <div className="login-page">
    <section className="login-visual"><div className="visual-orbit orbit-one"/><div className="visual-orbit orbit-two"/><div className="visual-brand">orde<span>arly</span></div><div className="visual-bottom"><h2>Gestión operativa para tu restaurante</h2><p>Salón, cocina y control de caja en un solo lugar.</p></div></section>
    <section className="login-panel"><div className="login-card register-company-card"><div className="mobile-brand">orde<span>arly</span></div><div className="login-heading"><h1 className="page-title">Crea tu empresa</h1></div>
      <form onSubmit={handleSubmit}>
        <label htmlFor="company-name">Empresa</label><div className="input-wrap field-input"><Store size={17}/><input id="company-name" value={empresa} onChange={(event) => setEmpresa(event.target.value)} placeholder="Nombre de la empresa" maxLength={120} required/></div>
        <label htmlFor="location-name">Primer local</label><div className="input-wrap field-input"><Store size={17}/><input id="location-name" value={local} onChange={(event) => setLocal(event.target.value)} placeholder="Nombre del local" maxLength={120} required/></div>
        <label htmlFor="admin-name">Administrador</label><div className="input-wrap field-input"><UserRound size={17}/><input id="admin-name" autoComplete="name" value={nombre} onChange={(event) => setNombre(event.target.value)} placeholder="Nombre" maxLength={120} required/></div>
        <label htmlFor="new-username">Usuario</label><div className="input-wrap field-input"><UserRound size={17}/><input id="new-username" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Usuario" maxLength={100} required/></div>
        <label htmlFor="new-password">Contraseña</label><div className="input-wrap field-input"><LockKeyhole size={17}/><input id="new-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Mínimo 10 caracteres" minLength={10} maxLength={100} required/><button className="password-toggle" type="button" aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div>
        {error && <div className="form-error" role="alert">{error}</div>}
        <button className="btn-primary submit-button" type="submit" disabled={isLoading}>{isLoading ? <><span className="spinner"/>Creando…</> : <>Crear cuenta <ArrowRight size={17}/></>}</button>
      </form>
      <Link className="login-register-link" to="/login">Ya tengo cuenta</Link>
    </div><span className="panel-footer">© {new Date().getFullYear()} Ordearly</span></section>
  </div>
}
