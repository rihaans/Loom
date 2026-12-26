import { describe, expect, it } from 'vitest'
import type { RunSnapshot, StreamMessage } from '../lib/types'
import { MAX_EVENTS, MAX_OUTPUT, backoffMs, initialStreamState, streamReducer, type StreamState } from './stream'

const snapshot: RunSnapshot = {
  status: 'running',
  progress: 14,
  current_agent: 'architect',
  completed_agents: ['product_manager'],
  skipped_agents: [],
  failed_agent: null,
  total_tokens: 10,
  total_cost_usd: 0,
  cost_status: 'priced',
  tests_verified: null,
  available_artifacts: ['prd'],
  error: null,
}

const event = (event_type: string, node: string | null = 'architect'): StreamMessage => ({
  type: 'event',
  timestamp: '2026-01-01T00:00:00Z',
  data: { event_type: event_type as never, node, agent: null, token: null, error: null },
})

const apply = (state: StreamState, ...messages: StreamMessage[]) =>
  messages.reduce((s, message) => streamReducer(s, { type: 'message', message }), state)

describe('streamReducer', () => {
  it('takes status snapshots wholesale', () => {
    const s = apply(initialStreamState, { type: 'status', data: snapshot, timestamp: '' })
    expect(s.snapshot).toEqual(snapshot)
  })

  it('logs events but never tokens', () => {
    const s = apply(initialStreamState, event('node_start'), event('llm_token'), event('node_end'))
    expect(s.events.map((e) => e.event_type)).toEqual(['node_start', 'node_end'])
  })

  it('caps the event log', () => {
    const many = Array.from({ length: MAX_EVENTS + 20 }, () => event('node_start'))
    expect(apply(initialStreamState, ...many).events).toHaveLength(MAX_EVENTS)
  })

  it('clears the log on (re)connect, since the server replays its backlog', () => {
    const s = apply(initialStreamState, event('node_start'))
    expect(streamReducer(s, { type: 'opened' }).events).toEqual([])
  })

  it('folds completion into the snapshot', () => {
    let s = apply(initialStreamState, { type: 'status', data: snapshot, timestamp: '' })
    s = apply(s, { type: 'complete', data: { status: 'failed', error: 'boom' }, timestamp: '' })
    expect(s.completed).toEqual({ status: 'failed', error: 'boom' })
    expect(s.snapshot?.status).toBe('failed')
    expect(s.snapshot?.error).toBe('boom')
  })

  it('restarts live output when another agent starts talking', () => {
    let s = streamReducer(initialStreamState, { type: 'tokens', node: 'architect', text: 'abc' })
    s = streamReducer(s, { type: 'tokens', node: 'architect', text: 'def' })
    expect(s.output).toEqual({ node: 'architect', text: 'abcdef' })
    s = streamReducer(s, { type: 'tokens', node: 'backend_dev', text: 'x' })
    expect(s.output).toEqual({ node: 'backend_dev', text: 'x' })
  })

  it('keeps only the tail of long output', () => {
    const s = streamReducer(initialStreamState, { type: 'tokens', node: 'a', text: 'y'.repeat(MAX_OUTPUT + 50) })
    expect(s.output.text).toHaveLength(MAX_OUTPUT)
  })
})

describe('backoffMs', () => {
  it('doubles and caps', () => {
    expect(backoffMs(0)).toBe(1000)
    expect(backoffMs(3)).toBe(8000)
    expect(backoffMs(10)).toBe(15_000)
  })
})
