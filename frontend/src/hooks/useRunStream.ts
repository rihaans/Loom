import { useEffect, useReducer } from 'react'
import { backoffMs, initialStreamState, streamReducer } from '../api/stream'
import type { StreamMessage } from '../lib/types'

/** Token batches are flushed at most this often, not once per token. */
const TOKEN_FLUSH_MS = 100
/** The server closes with this code when it has no such live run. */
const CLOSE_NOT_FOUND = 4004

/**
 * Live updates for one run over its WebSocket.
 *
 * Reconnects with backoff if the connection drops mid-build; on every
 * (re)connect the server resends status and replays the event backlog, so the
 * log is rebuilt rather than duplicated. Stops once the run completes.
 */
export function useRunStream(runId: string | undefined, enabled: boolean) {
  const [state, dispatch] = useReducer(streamReducer, initialStreamState)

  useEffect(() => {
    dispatch({ type: 'reset' })
    if (!runId || !enabled) return

    let ws: WebSocket | null = null
    let attempt = 0
    let disposed = false
    let completed = false
    let retryTimer: number | undefined
    let flushTimer: number | undefined
    let pending: { node: string | null; text: string } = { node: null, text: '' }

    const flush = () => {
      if (flushTimer !== undefined) window.clearTimeout(flushTimer)
      flushTimer = undefined
      if (!pending.text) return
      dispatch({ type: 'tokens', node: pending.node, text: pending.text })
      pending = { node: pending.node, text: '' }
    }

    const connect = () => {
      dispatch({ type: 'connection', connection: attempt === 0 ? 'connecting' : 'reconnecting' })
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      const socket = new WebSocket(
        `${protocol}//${window.location.host}/ws/${encodeURIComponent(runId)}`,
      )
      ws = socket

      socket.onopen = () => {
        attempt = 0
        dispatch({ type: 'opened' })
      }

      socket.onmessage = (event) => {
        let message: StreamMessage
        try {
          message = JSON.parse(event.data as string) as StreamMessage
        } catch {
          return
        }

        if (message.type === 'event' && message.data.event_type === 'llm_token') {
          if (message.data.node !== pending.node) flush()
          pending.node = message.data.node
          pending.text += message.data.token ?? ''
          if (flushTimer === undefined) flushTimer = window.setTimeout(flush, TOKEN_FLUSH_MS)
          return
        }

        if (message.type === 'complete') {
          completed = true
          flush()
        }
        dispatch({ type: 'message', message })
      }

      socket.onclose = (event) => {
        if (ws === socket) ws = null
        if (disposed) return
        if (completed || event.code === CLOSE_NOT_FOUND) {
          dispatch({ type: 'connection', connection: 'closed' })
          return
        }
        dispatch({ type: 'connection', connection: 'reconnecting' })
        retryTimer = window.setTimeout(() => {
          attempt += 1
          connect()
        }, backoffMs(attempt))
      }
    }

    connect()

    return () => {
      disposed = true
      window.clearTimeout(retryTimer)
      window.clearTimeout(flushTimer)
      ws?.close()
    }
  }, [runId, enabled])

  return state
}
