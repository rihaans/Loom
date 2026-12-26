import { describe, expect, it } from 'vitest'
import { agentState } from './agents'
import { formatCost, formatDuration, formatTokens, relativeTime, statusMeta, testsMeta } from './format'

describe('formatCost — unmeasured must never read as measured', () => {
  it('never shows an unpriced model as $0.00', () => {
    expect(formatCost(0, 'unknown')).toBe('Unpriced')
    expect(formatCost(3.2, 'unknown')).toBe('Unpriced')
  })
  it('says free for local models', () => {
    expect(formatCost(0, 'free')).toBe('Free')
  })
  it('formats priced figures', () => {
    expect(formatCost(0, 'priced')).toBe('$0.00')
    expect(formatCost(0.004, 'priced')).toBe('<$0.01')
    expect(formatCost(1.234, 'priced')).toBe('$1.23')
  })
})

describe('testsMeta — stubbed results are not a pass', () => {
  it('labels stubbed reports as not run', () => {
    expect(testsMeta(false).label).toBe('Not run')
    expect(testsMeta(false).tone).toBe('warn')
  })
  it('distinguishes "no report" from "not run"', () => {
    expect(testsMeta(null).label).toBe('—')
    expect(testsMeta(true).tone).toBe('ok')
  })
})

describe('formatDuration', () => {
  it.each([
    [null, '—'],
    [3.24, '3.2s'],
    [42, '42s'],
    [125, '2m 05s'],
    [3725, '1h 02m'],
  ])('%s → %s', (input, out) => {
    expect(formatDuration(input)).toBe(out)
  })
})

describe('formatTokens', () => {
  it('abbreviates large counts', () => {
    expect(formatTokens(950)).toBe('950')
    expect(formatTokens(12_345)).toBe('12.3k')
    expect(formatTokens(2_500_000)).toBe('2.5M')
  })
})

describe('relativeTime', () => {
  const now = Date.parse('2026-06-01T12:00:00Z')
  it('describes recent times', () => {
    expect(relativeTime('2026-06-01T11:59:50Z', now)).toBe('just now')
    expect(relativeTime('2026-06-01T11:30:00Z', now)).toBe('30m ago')
    expect(relativeTime('2026-05-30T12:00:00Z', now)).toBe('2d ago')
  })
  it('survives garbage', () => {
    expect(relativeTime('nope', now)).toBe('—')
  })
})

describe('statusMeta', () => {
  it('treats pending and running as active', () => {
    expect(statusMeta('running').active).toBe(true)
    expect(statusMeta('pending').active).toBe(true)
    expect(statusMeta('interrupted').active).toBe(false)
  })
  it('falls back for unknown statuses', () => {
    expect(statusMeta('weird').label).toBe('weird')
  })
})

describe('agentState', () => {
  const base = {
    current_agent: null,
    completed_agents: [] as string[],
    skipped_agents: [] as string[],
    failed_agent: null,
    status: 'running',
  }
  it('prefers active over done (the review loop re-runs a dev)', () => {
    expect(
      agentState('backend_dev', { ...base, current_agent: 'backend_dev', completed_agents: ['backend_dev'] }),
    ).toBe('active')
  })
  it('only shows an error on a failed build', () => {
    expect(agentState('architect', { ...base, failed_agent: 'architect' })).toBe('idle')
    expect(agentState('architect', { ...base, failed_agent: 'architect', status: 'failed' })).toBe('error')
  })
  it('marks skipped agents', () => {
    expect(agentState('frontend_dev', { ...base, skipped_agents: ['frontend_dev'] })).toBe('skipped')
  })
})

describe('agentState after the build ends', () => {
  it('reads "not reached", not "waiting", for agents a finished build never ran', () => {
    const run = { current_agent: null, completed_agents: ['product_manager'], skipped_agents: [], failed_agent: 'architect', status: 'failed' }
    expect(agentState('qa_engineer', run)).toBe('unreached')
    expect(agentState('architect', run)).toBe('error')
    expect(agentState('qa_engineer', { ...run, status: 'running' })).toBe('idle')
  })
})
