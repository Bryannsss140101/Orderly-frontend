import type { ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import type { Rol } from '../types/auth'

interface ProtectedRouteProps {
  allowedRoles?: Rol[]
  children?: ReactNode
}

export default function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const { user, isAuthenticated, isLoading, hasRole } = useAuth()
  const location = useLocation()
  if (isLoading) return <div className="page-loading" role="status">Validando sesión…</div>
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location }} />
  if (allowedRoles && !hasRole(allowedRoles)) {
    const destination = user?.rol === 'CHEF' ? '/cocina' : user?.rol === 'MOZO' ? '/mesas' : '/'
    return <Navigate to={destination} replace />
  }
  return children ? <>{children}</> : <Outlet />
}
