import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError, api } from '../api/client'
import { isActive } from '../lib/format'
import type { RunStatus } from '../lib/types'
import { useRunStream } from './useRunStream'

/** Poll interval while a run is active but the socket is not open. */
const POLL_MS = 4000

/**
 * One run's state: the REST snapshot, overlaid with live WebSocket updates.
 * Falls back to polling whenever the socket is down during an active build.
 */
export function useRun(runId: string | undefined) {
  const [run, setRun] = useState<RunStatus | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [loading, setLoading] = useState(true)
  const inflight = useRef<AbortController | null>(null)

  const refresh = useCallback(async () => {
    if (!runId) return
    inflight.current?.abort()
    const controller = new AbortController()
    inflight.current = controller
    try {
      const data = await api.getRun(runId, controller.signal)
      setRun(data)
      setError(null)
    } catch (err) {
      if (controller.signal.aborted) return
      setError(err instanceof ApiError ? err : new ApiError(String(err), 0))
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }, [runId])

  useEffect(() => {
    setRun(null)
    setError(null)
    setLoading(true)
    void refresh()
    return () => inflight.current?.abort()
  }, [refresh])

  const stream = useRunStream(runId, Boolean(run?.live))

  // Completion: re-read the run for its final timestamps and figures.
  useEffect(() => {
    if (stream.completed) void refresh()
  }, [stream.completed, refresh])

  const merged = useMemo<RunStatus | null>(
    () => (run && stream.snapshot ? { ...run, ...stream.snapshot } : run),
    [run, stream.snapshot],
  )

  const active = merged ? isActive(merged.status) : false
  const socketDown = stream.connection !== 'open'
  useEffect(() => {
    if (!active || !socketDown) return
    const id = window.setInterval(() => void refresh(), POLL_MS)
    return () => window.clearInterval(id)
  }, [active, socketDown, refresh])

  return { run: merged, error, loading, refresh, setRun, stream }
}
