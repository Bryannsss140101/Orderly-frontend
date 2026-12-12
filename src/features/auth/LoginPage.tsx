import { useState, type FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff, LockKeyhole, UserRound } from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { parseApiError } from '../../api/client'
import { useAuth } from '../../context/AuthContext'

export default function LoginPage() {
  const { login, isAuthenticated, isLoading } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const location = useLocation()
  const destination = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/'

  if (isAuthenticated) return <Navigate to="/" replace />

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    try {
      await login({ username: username.trim(), password })
      navigate(destination, { replace: true })
    } catch (cause) {
      setError(parseApiError(cause))
    }
  }

  return <div className="login-page">
    <section className="login-visual"><div className="visual-orbit orbit-one"/><div className="visual-orbit orbit-two"/><div className="visual-brand">orde<span>arly</span></div><div className="visual-bottom"><h2>Gestión operativa para tu restaurante</h2><p>Salón, cocina y control de caja en un solo lugar.</p></div></section>
    <section className="login-panel"><div className="login-card"><div className="mobile-brand">orde<span>arly</span></div><div className="login-heading"><h1 className="page-title">Inicia sesión</h1><p className="page-subtitle">Ingresa tus credenciales para continuar</p></div>
      <form onSubmit={handleSubmit}>
        <label htmlFor="username">Usuario</label><div className="input-wrap field-input"><UserRound size={18}/><input id="username" name="username" type="text" autoComplete="username" placeholder="Usuario" value={username} onChange={(event) => setUsername(event.target.value)} required/></div>
        <label htmlFor="password">Contraseña</label><div className="input-wrap field-input"><LockKeyhole size={18}/><input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Contraseña" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={1}/><button className="password-toggle" type="button" aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div>
        {error && <div className="form-error" role="alert">{error}</div>}
        <button className="btn-primary submit-button" type="submit" disabled={isLoading}>{isLoading ? <><span className="spinner"/>Ingresando…</> : <>Continuar <ArrowRight size={17}/></>}</button>
      </form>
      <Link className="login-register-link" to="/registro">Crear empresa</Link>
    </div><span className="panel-footer">© {new Date().getFullYear()} Ordearly</span></section>
  </div>
}
