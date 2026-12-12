import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { CookingPot, Package, ReceiptText, Store, Table2, UsersRound, Wallet } from 'lucide-react'
import { listarLocales, type LocalResponse } from '../api/localApi'
import { LOCAL_ID_KEY } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useCaja } from '../context/CajaContext'

export default function Layout() {
  const { user, logout } = useAuth()
  const { cajaAbierta, cajaError, isLoadingCaja } = useCaja()
  const identity = user?.nombre || user?.username || 'Usuario'
  const [locales, setLocales] = useState<LocalResponse[]>([])
  const [activeLocalId, setActiveLocalId] = useState(() => localStorage.getItem(LOCAL_ID_KEY) || '')
  const roleLabel = user?.rol === 'ADMIN' ? 'Administrador' : user?.rol === 'MOZO' ? 'Mozo' : user?.rol === 'CHEF' ? 'Chef' : 'Sesión activa'
  const visibleSections = user?.rol === 'ADMIN'
    ? [{ path: '/mesas', label: 'Mesas', icon: Table2 }, { path: '/cocina', label: 'Cocina', icon: CookingPot }, { path: '/caja', label: 'Caja', icon: Wallet }, { path: '/reportes', label: 'Reportes', icon: ReceiptText }, { path: '/catalogo', label: 'Productos', icon: Package }, { path: '/usuarios', label: 'Usuarios', icon: UsersRound }, { path: '/locales', label: 'Locales', icon: Store }]
    : user?.rol === 'MOZO'
      ? [{ path: '/mesas', label: 'Mesas', icon: Table2 }, { path: '/cocina', label: 'Cocina', icon: CookingPot }, { path: '/caja', label: 'Caja', icon: Wallet }]
      : [{ path: '/cocina', label: 'Cocina', icon: CookingPot }]

  useEffect(() => {
    if (user?.rol !== 'ADMIN') return
    void listarLocales().then((items) => {
      const active = items.filter((item) => item.activo)
      setLocales(active)
      const stored = localStorage.getItem(LOCAL_ID_KEY)
      const selected = active.find((item) => String(item.id) === stored) || active[0]
      if (selected && String(selected.id) !== stored) localStorage.setItem(LOCAL_ID_KEY, String(selected.id))
      if (selected) setActiveLocalId(String(selected.id))
    }).catch(() => setLocales([]))
  }, [user?.rol])

  function changeLocal(localId: string) {
    if (!localId || localId === activeLocalId) return
    localStorage.setItem(LOCAL_ID_KEY, localId)
    setActiveLocalId(localId)
    window.location.reload()
  }
  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="/">orde<span>arly</span></a>
      
      <nav>{visibleSections.map(({ path, label, icon: Icon }) => <NavLink key={path} to={path} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}><Icon size={17} strokeWidth={1.8}/>{label}</NavLink>)}</nav>
      <div className="sidebar-user"><div className="sidebar-user-avatar">{identity.slice(0, 1).toUpperCase()}</div><div><strong>{identity}</strong><span>{roleLabel}</span></div></div>
    </aside>
    <div className="main-column">
      <header className="topbar"><div className="topbar-cash">{(user?.rol === 'ADMIN' || user?.rol === 'MOZO') && !isLoadingCaja && <Link className={`cash-status-link ${cajaError ? 'is-unavailable' : cajaAbierta ? 'is-open' : 'is-closed'}`} to="/caja"><i/>{cajaError ? 'Caja sin verificar' : cajaAbierta ? 'Caja abierta' : 'Caja cerrada'}</Link>}{user?.rol === 'ADMIN' && locales.length > 0 && <label className="active-local-picker"><Store size={15}/><select aria-label="Local activo" value={activeLocalId} onChange={(event) => changeLocal(event.target.value)}>{locales.map((local) => <option value={local.id} key={local.id}>{local.nombre}</option>)}</select></label>}</div><div className="topbar-right"><div className="account"><div className="avatar">{identity.slice(0, 1).toUpperCase()}</div><div className="account-copy"><strong>{identity}</strong><span>{roleLabel}</span></div><button className="logout-button" onClick={logout}>Cerrar sesión</button></div></div></header>
      <main className="content"><Outlet /></main>
    </div>
  </div>
}
