import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, Hammer, Plus, RefreshCw, Search } from 'lucide-react'
import { api, errorMessage } from '../api/client'
import { Alert, Button, EmptyState, Skeleton, StatusBadge } from '../components/ui'
import { cx } from '../lib/cx'
import { useDocumentTitle, useNow } from '../hooks/misc'
import {
  absoluteTime,
  costHint,
  formatCost,
  formatDuration,
  formatTokens,
  isActive,
  relativeTime,
  testsMeta,
  type Tone,
} from '../lib/format'
import type { RunSummary } from '../lib/types'

const REFRESH_MS = 5000

// Literal class names: Tailwind cannot see classes assembled at runtime.
const TONE_TEXT: Record<Tone, string> = {
  ok: 'text-ok',
  err: 'text-err',
  warn: 'text-warn',
  accent: 'text-accent',
  muted: 'text-muted',
}

type Filter = 'all' | 'active' | 'completed' | 'failed' | 'other'

const FILTERS: Array<{ id: Filter; label: string; match: (s: string) => boolean }> = [
  { id: 'all', label: 'all', match: () => true },
  { id: 'active', label: 'running', match: (s) => isActive(s) },
  { id: 'completed', label: 'completed', match: (s) => s === 'completed' },
  { id: 'failed', label: 'failed', match: (s) => s === 'failed' },
  { id: 'other', label: 'stopped', match: (s) => s === 'cancelled' || s === 'interrupted' },
]

function Summary({ runs }: { runs: RunSummary[] }) {
  const finished = runs.filter((r) => !isActive(r.status))
  const succeeded = finished.filter((r) => r.status === 'completed').length
  const priced = runs.filter((r) => r.cost_status === 'priced')
  const unpriced = runs.filter((r) => r.cost_status === 'unknown').length
  const spend = priced.reduce((sum, r) => sum + r.total_cost_usd, 0)
  const tokens = runs.reduce((sum, r) => sum + r.total_tokens, 0)

  const items = [
    { label: 'builds', value: runs.length.toLocaleString() },
    {
      label: 'success rate',
      value: finished.length ? `${Math.round((succeeded / finished.length) * 100)}%` : '—',
      hint: `${succeeded} of ${finished.length} finished builds completed`,
    },
    { label: 'tokens', value: formatTokens(tokens), hint: `${tokens.toLocaleString()} tokens` },
    {
      label: 'measured spend',
      value: priced.length ? formatCost(spend, 'priced') : '—',
      hint: unpriced
        ? `${unpriced} build${unpriced === 1 ? '' : 's'} used a model with no known price and are not included.`
        : 'Across builds with a priced model.',
      note: unpriced ? `+${unpriced} unpriced` : undefined,
    },
  ]

  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="glass px-4 py-3" title={item.hint}>
          <dt className="font-mono text-[11px] uppercase tracking-wider text-muted">{item.label}</dt>
          <dd className="mt-1 flex items-baseline gap-2 font-mono text-lg tabular-nums text-ink">
            {item.value}
            {item.note && <span className="text-xs text-warn">{item.note}</span>}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function TableSkeleton() {
  return (
    <div className="glass divide-y divide-line" aria-busy="true">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-4">
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </div>
  )
}

export default function Runs() {
  useDocumentTitle('History')
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [runs, setRuns] = useState<RunSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const query = params.get('q') ?? ''
  const filter = (FILTERS.find((f) => f.id === params.get('status'))?.id ?? 'all') as Filter
  const setParam = (key: string, value: string, fallback: string) =>
    setParams(
      (p) => {
        if (value === fallback) p.delete(key)
        else p.set(key, value)
        return p
      },
      { replace: true },
    )

  const load = useCallback(async (signal?: AbortSignal) => {
    setRefreshing(true)
    try {
      setRuns(await api.listRuns(signal))
      setError(null)
    } catch (err) {
      if (!signal?.aborted) setError(errorMessage(err))
    } finally {
      if (!signal?.aborted) setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [load])

  // Keep running builds fresh without a manual refresh.
  const anyActive = runs?.some((r) => isActive(r.status)) ?? false
  useEffect(() => {
    if (!anyActive) return
    const id = window.setInterval(() => void load(), REFRESH_MS)
    return () => window.clearInterval(id)
  }, [anyActive, load])
  const now = useNow(30_000)

  const visible = useMemo(() => {
    if (!runs) return []
    const q = query.trim().toLowerCase()
    const match = FILTERS.find((f) => f.id === filter)!.match
    return runs.filter(
      (r) =>
        match(r.status) &&
        (!q || r.description.toLowerCase().includes(q) || r.run_id.includes(q) || (r.model ?? '').toLowerCase().includes(q)),
    )
  }, [runs, query, filter])

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: 0, active: 0, completed: 0, failed: 0, other: 0 }
    for (const r of runs ?? []) for (const f of FILTERS) if (f.match(r.status)) c[f.id] += 1
    return c
  }, [runs])

  return (
    <div className="animate-fade-up space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-mono text-2xl font-bold tracking-tight text-ink">Build history</h1>
          <p className="mt-1 text-sm text-soft">Every build this server has run, newest first.</p>
        </div>
        <div className="flex gap-2">
          <Button icon={RefreshCw} onClick={() => void load()} loading={refreshing && runs !== null} aria-label="Refresh">
            refresh
          </Button>
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-lg bg-gold-foil px-4 py-2 font-mono text-sm font-semibold text-surface-950 shadow-glow transition hover:brightness-105"
          >
            <Plus className="h-4 w-4" aria-hidden /> new build
          </Link>
        </div>
      </div>

      {error && (
        <Alert
          tone="err"
          title="Could not load history"
          action={
            <Button size="sm" icon={RefreshCw} onClick={() => void load()}>
              retry
            </Button>
          }
        >
          {error}
        </Alert>
      )}

      {runs === null && !error && <TableSkeleton />}

      {runs !== null && runs.length === 0 && (
        <div className="glass">
          <EmptyState
            icon={Hammer}
            title="No builds yet"
            action={
              <Link
                to="/"
                className="inline-flex items-center gap-2 rounded-lg bg-gold-foil px-5 py-2.5 font-mono text-sm font-semibold text-surface-950 shadow-glow"
              >
                start a build <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            }
          >
            Describe a project and the team will scaffold, review and package it.
          </EmptyState>
        </div>
      )}

      {runs !== null && runs.length > 0 && (
        <>
          <Summary runs={runs} />

          {/* Toolbar */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div role="radiogroup" aria-label="Filter by status" className="flex flex-wrap gap-1 rounded-xl border border-line bg-white/[0.02] p-1">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={filter === f.id}
                  onClick={() => setParam('status', f.id, 'all')}
                  className={cx(
                    'rounded-lg px-3 py-1 font-mono text-xs transition',
                    filter === f.id ? 'bg-white/[0.08] text-ink' : 'text-soft hover:text-ink',
                  )}
                >
                  {f.label}
                  <span className="ml-1.5 tabular-nums text-faint">{counts[f.id]}</span>
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 rounded-lg border border-line bg-surface-950/60 px-3 py-2 sm:w-72">
              <Search className="h-4 w-4 text-muted" aria-hidden />
              <span className="sr-only">Search builds</span>
              <input
                type="search"
                value={query}
                onChange={(e) => setParam('q', e.target.value, '')}
                placeholder="search builds"
                className="w-full bg-transparent font-mono text-sm text-ink placeholder-muted outline-none"
              />
            </label>
          </div>

          {visible.length === 0 ? (
            <div className="glass">
              <EmptyState icon={Search} title="No builds match">
                Try a different search or status filter.
              </EmptyState>
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="glass hidden overflow-hidden md:block">
                <table className="w-full table-fixed text-left">
                  <thead className="border-b border-line">
                    <tr className="font-mono text-[11px] uppercase tracking-wider text-muted">
                      <th scope="col" className="px-4 py-3 font-semibold">Build</th>
                      <th scope="col" className="w-36 px-3 py-3 font-semibold">Status</th>
                      <th scope="col" className="w-24 px-3 py-3 font-semibold">Tests</th>
                      <th scope="col" className="w-24 px-3 py-3 text-right font-semibold">Duration</th>
                      <th scope="col" className="w-24 px-3 py-3 text-right font-semibold">Cost</th>
                      <th scope="col" className="w-28 px-4 py-3 text-right font-semibold">Started</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {visible.map((run) => {
                      const tests = testsMeta(run.tests_verified)
                      const href = `/build/${run.run_id}`
                      return (
                        <tr
                          key={run.run_id}
                          onClick={(e) => {
                            if (!(e.target as HTMLElement).closest('a')) navigate(href)
                          }}
                          className="group cursor-pointer transition hover:bg-white/[0.025]"
                        >
                          <td className="px-4 py-3">
                            <Link to={href} className="block truncate text-sm text-ink group-hover:text-accent-hi" title={run.description}>
                              {run.description}
                            </Link>
                            <div className="mt-0.5 truncate font-mono text-xs text-muted">
                              {run.run_id}
                              {run.model && <span className="text-faint"> · {run.model}</span>}
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <StatusBadge status={run.status} />
                          </td>
                          <td className={cx('px-3 py-3 font-mono text-xs', TONE_TEXT[tests.tone])} title={tests.hint}>
                            {tests.label}
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-sm tabular-nums text-soft">
                            {isActive(run.status) ? '…' : formatDuration(run.duration_seconds)}
                          </td>
                          <td
                            className={cx(
                              'px-3 py-3 text-right font-mono text-sm tabular-nums',
                              run.cost_status === 'unknown' ? 'text-warn' : 'text-soft',
                            )}
                            title={costHint(run.cost_status)}
                          >
                            {formatCost(run.total_cost_usd, run.cost_status)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs text-muted">
                            <time dateTime={run.started_at} title={absoluteTime(run.started_at)}>
                              {relativeTime(run.started_at, now)}
                            </time>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile cards */}
              <ul className="space-y-3 md:hidden">
                {visible.map((run) => (
                  <li key={run.run_id}>
                    <Link to={`/build/${run.run_id}`} className="glass glass-hover block p-4">
                      <div className="flex items-start justify-between gap-3">
                        <span className="line-clamp-2 text-sm text-ink">{run.description}</span>
                        <StatusBadge status={run.status} />
                      </div>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-muted">
                        <span>{relativeTime(run.started_at, now)}</span>
                        <span>{isActive(run.status) ? 'in progress' : formatDuration(run.duration_seconds)}</span>
                        <span className={run.cost_status === 'unknown' ? 'text-warn' : undefined}>
                          {formatCost(run.total_cost_usd, run.cost_status)}
                        </span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  )
}
