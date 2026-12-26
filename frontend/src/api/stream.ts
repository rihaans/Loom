import type { RunSnapshot, RunState, StreamEventData, StreamMessage } from '../lib/types'

/** Non-token events kept in memory; the server replays the same window. */
export const MAX_EVENTS = 500
/** Characters of live LLM output kept for display. */
export const MAX_OUTPUT = 6000

export type Connection = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed'

export interface LoggedEvent extends StreamEventData {
  timestamp: string
}

export interface StreamState {
  connection: Connection
  snapshot: RunSnapshot | null
  events: LoggedEvent[]
  /** Live LLM output, and the node producing it. */
  output: { node: string | null; text: string }
  completed: { status: RunState; error: string | null } | null
}

export const initialStreamState: StreamState = {
  connection: 'idle',
  snapshot: null,
  events: [],
  output: { node: null, text: '' },
  completed: null,
}

export type StreamAction =
  | { type: 'connection'; connection: Connection }
  /** A fresh socket: the server will resend status and replay its backlog. */
  | { type: 'opened' }
  | { type: 'message'; message: StreamMessage }
  /** Tokens are batched by the hook and applied together. */
  | { type: 'tokens'; node: string | null; text: string }
  | { type: 'reset' }

export function streamReducer(state: StreamState, action: StreamAction): StreamState {
  switch (action.type) {
    case 'reset':
      return initialStreamState

    case 'connection':
      return state.connection === action.connection
        ? state
        : { ...state, connection: action.connection }

    case 'opened':
      return { ...state, connection: 'open', events: [] }

    case 'tokens': {
      const sameNode = state.output.node === action.node
      const text = ((sameNode ? state.output.text : '') + action.text).slice(-MAX_OUTPUT)
      return { ...state, output: { node: action.node, text } }
    }

    case 'message': {
      const { message } = action
      switch (message.type) {
        case 'status':
          return { ...state, snapshot: message.data }
        case 'complete':
          return {
            ...state,
            completed: message.data,
            snapshot: state.snapshot
              ? { ...state.snapshot, status: message.data.status, error: message.data.error }
              : state.snapshot,
          }
        case 'event': {
          if (message.data.event_type === 'llm_token') return state
          const events = [...state.events, { ...message.data, timestamp: message.timestamp }]
          return {
            ...state,
            events: events.length > MAX_EVENTS ? events.slice(-MAX_EVENTS) : events,
          }
        }
        default:
          return state
      }
    }
  }
}

/** Reconnect delay: 1s, 2s, 4s … capped at 15s. */
export function backoffMs(attempt: number): number {
  return Math.min(15_000, 1000 * 2 ** Math.max(0, attempt))
}
