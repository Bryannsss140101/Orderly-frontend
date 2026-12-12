import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { obtenerJornadaActual } from '../api/cajaApi'
import { parseApiError } from '../api/client'
import { useAuth } from './AuthContext'
import type { JornadaCajaResponse } from '../types/caja'

interface CajaContextValue {
  cajaAbierta: boolean
  cajaActual: JornadaCajaResponse | null
  isLoadingCaja: boolean
  cajaError: string
  refreshCaja: () => Promise<JornadaCajaResponse | null>
}

const CajaContext = createContext<CajaContextValue | undefined>(undefined)

export function CajaProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated, isLoading: isLoadingAuth } = useAuth()
  const [cajaActual, setCajaActual] = useState<JornadaCajaResponse | null>(null)
  const [isLoadingCaja, setIsLoadingCaja] = useState(true)
  const [cajaError, setCajaError] = useState('')
  const hasLoadedCaja = useRef(false)

  const refreshCaja = useCallback(async (): Promise<JornadaCajaResponse | null> => {
    if (isLoadingAuth) return null
    if (!isAuthenticated || !user || user.rol === 'CHEF') {
      setCajaActual(null)
      setCajaError('')
      setIsLoadingCaja(false)
      return null
    }
    if (!hasLoadedCaja.current) setIsLoadingCaja(true)
    try {
      const jornada = await obtenerJornadaActual()
      const openShift = jornada?.estado === 'ABIERTA' ? jornada : null
      setCajaActual(openShift)
      setCajaError('')
      return openShift
    } catch (cause) {
      setCajaError(parseApiError(cause))
      return null
    } finally {
      hasLoadedCaja.current = true
      setIsLoadingCaja(false)
    }
  }, [isAuthenticated, isLoadingAuth, user])

  useEffect(() => {
    if (isLoadingAuth) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Synchronizes the active shift with the backend on session changes.
    void refreshCaja()
    if (!isAuthenticated || user?.rol === 'CHEF') return
    const timer = window.setInterval(() => void refreshCaja(), 30000)
    const handleRefresh = () => void refreshCaja()
    window.addEventListener('caja:refresh', handleRefresh)
    return () => { window.clearInterval(timer); window.removeEventListener('caja:refresh', handleRefresh) }
  }, [isAuthenticated, isLoadingAuth, refreshCaja, user?.rol])

  const value = useMemo(() => ({ cajaAbierta: Boolean(cajaActual), cajaActual, isLoadingCaja, cajaError, refreshCaja }), [cajaActual, cajaError, isLoadingCaja, refreshCaja])
  return <CajaContext.Provider value={value}>{children}</CajaContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components -- Hook required alongside its provider.
export function useCaja() {
  const context = useContext(CajaContext)
  if (!context) throw new Error('useCaja debe usarse dentro de CajaProvider')
  return context
}
