import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { CajaProvider, useCaja } from './context/CajaContext'
import ProtectedRoute from './components/ProtectedRoute'
import Layout from './components/Layout'
import LoginPage from './features/auth/LoginPage'
import { useAuth } from './context/AuthContext'

const UsuariosPage = lazy(() => import('./features/usuarios/UsuariosPage'))
const CajaPage = lazy(() => import('./features/caja/CajaPage'))
const CatalogoPage = lazy(() => import('./features/catalogo/CatalogoPage'))
const MesasPage = lazy(() => import('./features/mesas/MesasPage'))
const CocinaPage = lazy(() => import('./features/cocina/CocinaPage'))
const ReportesPage = lazy(() => import('./features/reportes/ReportesPage'))
const LocalesPage = lazy(() => import('./features/locales/LocalesPage'))
const RegistroEmpresaPage = lazy(() => import('./features/auth/RegistroEmpresaPage'))

function RoleLanding() {
  const { user, isLoading } = useAuth()
  const { cajaAbierta, isLoadingCaja } = useCaja()
  if ((user?.rol === 'ADMIN' || user?.rol === 'MOZO') && (isLoading || isLoadingCaja)) return <div className="page-loading" role="status">Verificando apertura de caja…</div>
  const destination = user?.rol === 'CHEF' ? '/cocina' : (user?.rol === 'ADMIN' || user?.rol === 'MOZO') && !cajaAbierta ? '/caja' : '/mesas'
  return <Navigate to={destination} replace />
}

export default function App() {
  return <AuthProvider><CajaProvider><BrowserRouter><Suspense fallback={<div className="page-loading" role="status">Cargando vista…</div>}><Routes>
    <Route path="/login" element={<LoginPage/>}/>
    <Route path="/registro" element={<RegistroEmpresaPage/>}/>
    <Route element={<ProtectedRoute/>}><Route element={<Layout/>}>
      <Route path="/" element={<RoleLanding/>}/>
      <Route path="/pos" element={<Navigate to="/mesas" replace/>}/>
      <Route path="/pedidos" element={<Navigate to="/cocina" replace/>}/>
      <Route path="/cocina" element={<ProtectedRoute allowedRoles={['ADMIN', 'MOZO', 'CHEF']}><CocinaPage/></ProtectedRoute>}/>
      <Route path="/caja" element={<ProtectedRoute allowedRoles={['ADMIN', 'MOZO']}><CajaPage/></ProtectedRoute>}/>
      <Route path="/catalogo" element={<ProtectedRoute allowedRoles={['ADMIN']}><CatalogoPage/></ProtectedRoute>}/>
      <Route path="/mesas" element={<ProtectedRoute allowedRoles={['ADMIN', 'MOZO']}><MesasPage/></ProtectedRoute>}/>
      <Route path="/usuarios" element={<ProtectedRoute allowedRoles={['ADMIN']}><UsuariosPage/></ProtectedRoute>}/>
      <Route path="/locales" element={<ProtectedRoute allowedRoles={['ADMIN']}><LocalesPage/></ProtectedRoute>}/>
      <Route path="/reportes" element={<ProtectedRoute allowedRoles={['ADMIN']}><ReportesPage/></ProtectedRoute>}/>
    </Route></Route>
    <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes></Suspense></BrowserRouter></CajaProvider></AuthProvider>
}
