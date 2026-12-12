import { useCallback, useEffect, useRef } from 'react'

/** Polls only while visible, refreshes on return and coalesces overlapping requests. */
export function useSmartPolling(callback: () => Promise<unknown>, intervalMs: number, enabled = true) {
  const callbackRef = useRef(callback)
  const inFlightRef = useRef<Promise<void> | null>(null)
  const rerunRef = useRef(false)
  useEffect(() => { callbackRef.current = callback }, [callback])

  const runNow = useCallback(async () => {
    if (inFlightRef.current) {
      rerunRef.current = true
      await inFlightRef.current
      return
    }
    const task = (async () => {
      do {
        rerunRef.current = false
        await callbackRef.current()
      } while (rerunRef.current)
    })()
    inFlightRef.current = task
    try { await task } finally { inFlightRef.current = null }
  }, [])

  useEffect(() => {
    if (!enabled) return
    let disposed = false
    let timer: number | undefined
    const clearTimer = () => { if (timer !== undefined) window.clearTimeout(timer); timer = undefined }
    const schedule = () => {
      clearTimer()
      if (!disposed && document.visibilityState === 'visible') timer = window.setTimeout(() => { void poll() }, intervalMs)
    }
    const poll = async () => {
      if (disposed || document.visibilityState !== 'visible') return
      await runNow()
      schedule()
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') clearTimer()
      else void poll()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    void poll()
    return () => { disposed = true; clearTimer(); document.removeEventListener('visibilitychange', onVisibilityChange) }
  }, [enabled, intervalMs, runNow])

  return runNow
}
