import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Hammer, Plus, RefreshCw, Search } from 'lucide-react'
import { api, errorMessage } from '../api/client'
import { Alert, Button, EmptyState, Figures, Skeleton, Stat, StatusBadge } from '../components/ui'
import { buttonClass } from '../lib/button'
import { useDocumentTitle, useNow } from '../hooks/misc'
import { cx } from '../lib/cx'
import {
  TONE_TEXT,
  absoluteTime,
  costHint,
  formatCost,
  formatDuration,
  formatTokens,
  isActive,
  relativeTime,
  testsMeta,
} from '../lib/format'
import type { RunSummary } from '../lib/types'

const REFRESH_MS = 5000
const PAGE = 'mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 lg:px-10 lg:py-12'

type Filter = 'all' | 'active' | 'completed' | 'failed' | 'other'

const FILTERS: Array<{ id: Filter; label: string; match: (s: string) => boolean }> = [
  { id: 'all', label: 'All', match: () => true },
  { id: 'active', label: 'Running', match: (s) => isActive(s) },
  { id: 'completed', label: 'Completed', match: (s) => s === 'completed' },
  { id: 'failed', label: 'Failed', match: (s) => s === 'failed' },
  { id: 'other', label: 'Stopped', match: (s) => s === 'cancelled' || s === 'interrupted' },
]

function Summary({ runs }: { runs: RunSummary[] }) {
  const finished = runs.filter((r) => !isActive(r.status))
  const succeeded = finished.filter((r) => r.status === 'completed').length
  const priced = runs.filter((r) => r.cost_status === 'priced')
  const unpriced = runs.filter((r) => r.cost_status === 'unknown').length
  const spend = priced.reduce((sum, r) => sum + r.total_cost_usd, 0)
  const tokens = runs.reduce((sum, r) => sum + r.total_tokens, 0)

  return (
    <Figures cols={4}>
      <Stat label="Builds" value={runs.length.toLocaleString()} />
      <Stat
        label="Success rate"
        value={finished.length ? `${Math.round((succeeded / finished.length) * 100)}%` : '—'}
        hint={`${succeeded} of ${finished.length} finished builds completed`}
      />
      <Stat label="Tokens" value={formatTokens(tokens)} hint={`${tokens.toLocaleString()} tokens`} />
      <Stat
        label="Measured spend"
        value={
          <span className="flex items-baseline gap-2">
            {priced.length ? formatCost(spend, 'priced') : '—'}
            {unpriced > 0 && <span className="text-xs font-normal text-warn">+{unpriced} unpriced</span>}
          </span>
        }
        hint={
          unpriced
            ? `${unpriced} build${unpriced === 1 ? '' : 's'} used a model with no known price and are not included.`
            : 'Across builds with a priced model.'
        }
      />
    </Figures>
  )
}

function TableSkeleton() {
  return (
    <div className="card divide-y divide-line" aria-busy="true">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex items-center gap-6 px-5 py-4">
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-14" />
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
        (!q ||
          r.description.toLowerCase().includes(q) ||
          r.run_id.includes(q) ||
          (r.model ?? '').toLowerCase().includes(q)),
    )
  }, [runs, query, filter])

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: 0, active: 0, completed: 0, failed: 0, other: 0 }
    for (const r of runs ?? []) for (const f of FILTERS) if (f.match(r.status)) c[f.id] += 1
    return c
  }, [runs])

  return (
    <div className={cx(PAGE, 'animate-fade-in')}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-[2.25rem] leading-tight">History</h1>
          <p className="mt-1 text-[15px] text-muted">Every build this server has run, newest first.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            icon={RefreshCw}
            onClick={() => void load()}
            loading={refreshing && runs !== null}
            aria-label="Refresh"
          >
            Refresh
          </Button>
          <Link to="/" className={buttonClass('primary')}>
            <Plus className="h-4 w-4" strokeWidth={2} aria-hidden /> New build
          </Link>
        </div>
      </div>

      <div className="mt-8 space-y-6">
        {error && (
          <Alert
            tone="err"
            title="Couldn’t load history"
            action={
              <Button size="sm" icon={RefreshCw} onClick={() => void load()}>
                Try again
              </Button>
            }
          >
            {error}
          </Alert>
        )}

        {runs === null && !error && <TableSkeleton />}

        {runs !== null && runs.length === 0 && (
          <div className="card">
            <EmptyState
              icon={Hammer}
              title="No builds yet"
              action={
                <Link to="/" className={buttonClass('primary')}>
                  Start a build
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
              <div
                role="radiogroup"
                aria-label="Filter by status"
                className="inline-flex flex-wrap gap-0.5 self-start rounded-xl bg-sunken p-1"
              >
                {FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    role="radio"
                    aria-checked={filter === f.id}
                    onClick={() => setParam('status', f.id, 'all')}
                    className={cx(
                      'rounded-lg px-3 py-1 text-[13px] transition-colors',
                      filter === f.id ? 'bg-surface font-medium text-ink shadow-card' : 'text-muted hover:text-ink',
                    )}
                  >
                    {f.label}
                    <span className="ml-1.5 tabular-nums text-faint">{counts[f.id]}</span>
                  </button>
                ))}
              </div>
              <label className="flex h-9 items-center gap-2 rounded-lg border border-line bg-surface px-3 shadow-card transition-colors focus-within:border-line-strong sm:w-72">
                <Search className="h-4 w-4 text-faint" strokeWidth={1.75} aria-hidden />
                <span className="sr-only">Search builds</span>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setParam('q', e.target.value, '')}
                  placeholder="Search builds"
                  className="w-full bg-transparent text-sm text-ink outline-none"
                />
              </label>
            </div>

            {visible.length === 0 ? (
              <div className="card">
                <EmptyState icon={Search} title="No builds match">
                  Try a different search or status filter.
                </EmptyState>
              </div>
            ) : (
              <>
                {/* Desktop table */}
                <div className="card hidden overflow-hidden md:block">
                  <table className="w-full table-fixed text-left">
                    <thead>
                      <tr className="border-b border-line text-xs text-muted">
                        <th scope="col" className="px-5 py-3 font-medium">
                          Build
                        </th>
                        <th scope="col" className="w-36 px-3 py-3 font-medium">
                          Status
                        </th>
                        <th scope="col" className="w-24 px-3 py-3 font-medium">
                          Tests
                        </th>
                        <th scope="col" className="w-24 px-3 py-3 text-right font-medium">
                          Duration
                        </th>
                        <th scope="col" className="w-24 px-3 py-3 text-right font-medium">
                          Cost
                        </th>
                        <th scope="col" className="w-28 px-5 py-3 text-right font-medium">
                          Started
                        </th>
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
                            className="group cursor-pointer transition-colors hover:bg-sunken/50"
                          >
                            <td className="px-5 py-3.5">
                              <Link to={href} className="block truncate text-sm font-medium text-ink" title={run.description}>
                                {run.description}
                              </Link>
                              <div className="mt-0.5 truncate font-mono text-xs text-faint">
                                {run.run_id}
                                {run.model && <span> · {run.model}</span>}
                              </div>
                            </td>
                            <td className="px-3 py-3.5">
                              <StatusBadge status={run.status} />
                            </td>
                            <td className={cx('px-3 py-3.5 text-[13px]', TONE_TEXT[tests.tone])} title={tests.hint}>
                              {tests.label}
                            </td>
                            <td className="px-3 py-3.5 text-right text-[13px] tabular-nums text-soft">
                              {isActive(run.status) ? '…' : formatDuration(run.duration_seconds)}
                            </td>
                            <td
                              className={cx(
                                'px-3 py-3.5 text-right text-[13px] tabular-nums',
                                run.cost_status === 'unknown' ? 'text-warn' : 'text-soft',
                              )}
                              title={costHint(run.cost_status)}
                            >
                              {formatCost(run.total_cost_usd, run.cost_status)}
                            </td>
                            <td className="px-5 py-3.5 text-right text-[13px] text-muted">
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

                {/* Mobile list */}
                <ul className="card divide-y divide-line md:hidden">
                  {visible.map((run) => (
                    <li key={run.run_id}>
                      <Link
                        to={`/build/${run.run_id}`}
                        className="block px-4 py-3.5 transition-colors hover:bg-sunken/50"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <span className="line-clamp-2 text-sm font-medium text-ink">{run.description}</span>
                          <StatusBadge status={run.status} />
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                          <span>{relativeTime(run.started_at, now)}</span>
                          <span>{isActive(run.status) ? 'In progress' : formatDuration(run.duration_seconds)}</span>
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
    </div>
  )
}
