import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ChevronRight, Download, RefreshCw, SearchX, Square } from 'lucide-react'
import { api, errorMessage } from '../api/client'
import ArtifactPanel from '../components/ArtifactPanel'
import ErrorBoundary from '../components/ErrorBoundary'
import EventLog from '../components/EventLog'
import GraphView from '../components/GraphView'
import LiveOutput from '../components/LiveOutput'
import {
  Alert,
  Button,
  Card,
  CopyButton,
  EmptyState,
  Figures,
  Skeleton,
  Stat,
  StatusBadge,
  Tabs,
  type TabItem,
} from '../components/ui'
import { buttonClass } from '../lib/button'
import { useDocumentTitle, useNow } from '../hooks/misc'
import { useRun } from '../hooks/useRun'
import { agentLabel } from '../lib/agents'
import { cx } from '../lib/cx'
import {
  absoluteTime,
  costHint,
  elapsedSeconds,
  formatCost,
  formatDuration,
  formatTokens,
  isActive,
  relativeTime,
  testsMeta,
  truncate,
} from '../lib/format'
import type { ArtifactType, RunStatus } from '../lib/types'

type TabId = 'pipeline' | ArtifactType

const TAB_LABELS: Record<TabId, string> = {
  pipeline: 'Pipeline',
  prd: 'PRD',
  architecture: 'Architecture',
  code: 'Code',
  review: 'Review',
  tests: 'Tests',
  devops: 'DevOps',
}
const TAB_ORDER: TabId[] = ['pipeline', 'prd', 'architecture', 'code', 'review', 'tests', 'devops']

const PAGE = 'mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10'

function BuildSkeleton() {
  return (
    <div className={cx(PAGE, 'space-y-6')} aria-busy="true">
      <Skeleton className="h-3 w-32" />
      <Skeleton className="h-9 w-2/3" />
      <Skeleton className="h-[78px]" />
      <Skeleton className="h-[480px]" />
    </div>
  )
}

function LiveIndicator({ connection }: { connection: string }) {
  const open = connection === 'open'
  return (
    <span
      className={cx('inline-flex items-center gap-1.5 text-xs', open ? 'text-ok' : 'text-warn')}
      title={open ? 'Receiving live updates' : 'Live connection lost — polling for updates while reconnecting'}
    >
      <span className={cx('h-1.5 w-1.5 rounded-full', open ? 'bg-ok' : 'animate-breathe bg-warn')} aria-hidden />
      {open ? 'Live' : 'Reconnecting'}
    </span>
  )
}

/** The one banner that explains the run's outcome, if it needs explaining. */
function OutcomeBanner({ run }: { run: RunStatus }) {
  if (run.status === 'failed')
    return (
      <Alert tone="err" title={run.failed_agent ? `Failed in ${agentLabel(run.failed_agent)}` : 'Build failed'}>
        {run.error ?? 'The build stopped with an error.'}
      </Alert>
    )
  if (run.status === 'interrupted')
    return (
      <Alert tone="warn" title="Interrupted">
        {run.error ?? 'The server stopped before this build finished.'} Start it again from a new build.
      </Alert>
    )
  if (run.status === 'cancelled')
    return (
      <Alert tone="muted" title="Stopped">
        This build was stopped before it finished.
      </Alert>
    )
  if (run.status === 'completed' && run.tests_verified === false)
    return (
      <Alert tone="warn" title="Built, but the tests were not run">
        No sandbox was available, so nothing verified this code. Treat it as unreviewed output.
      </Alert>
    )
  return null
}

function ProgressStat({ run, active }: { run: RunStatus; active: boolean }) {
  const bar = run.status === 'failed' ? 'bg-err' : run.status === 'completed' ? 'bg-ok' : 'bg-accent'
  return (
    <Stat label="Progress" value={`${run.progress}%`} className="col-span-2 sm:col-span-1">
      <div
        className="mt-2.5 h-1 overflow-hidden rounded-full bg-ink/[0.07]"
        role="progressbar"
        aria-valuenow={run.progress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Build progress"
      >
        <div className={cx('h-full rounded-full transition-all duration-700 ease-out', bar)} style={{ width: `${run.progress}%` }} />
      </div>
      <div className="mt-2 truncate text-xs text-muted">
        {active
          ? run.current_agent
            ? `${agentLabel(run.current_agent)} is working`
            : 'Starting…'
          : `${run.completed_agents.length} of 7 agents finished`}
      </div>
    </Stat>
  )
}

export default function Build() {
  const { runId } = useParams<{ runId: string }>()
  const { run, error, loading, refresh, setRun, stream } = useRun(runId)
  const [params, setParams] = useSearchParams()
  const [cancelling, setCancelling] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const active = run ? isActive(run.status) : false
  const now = useNow(1000, active)
  useDocumentTitle(run ? truncate(run.description, 48) : runId ? `Build ${runId}` : null)

  const requested = params.get('tab') as TabId | null
  const tab: TabId = requested && TAB_ORDER.includes(requested) ? requested : 'pipeline'
  const setTab = (next: TabId) =>
    setParams(
      (p) => {
        if (next === 'pipeline') p.delete('tab')
        else p.set('tab', next)
        return p
      },
      { replace: true },
    )

  const available = useMemo(() => new Set(run?.available_artifacts ?? []), [run?.available_artifacts])
  const tabs: TabItem<TabId>[] = TAB_ORDER.map((id) => ({
    id,
    label: TAB_LABELS[id],
    disabled: id !== 'pipeline' && (!run?.live || !available.has(id as ArtifactType)),
    // Only meaningful mid-build: "this just appeared".
    dot: active && id !== 'pipeline' && available.has(id as ArtifactType),
  }))
  // Bumps whenever an agent finishes, so the open artifact re-reads.
  const version = run ? `${run.status}:${run.completed_agents.join(',')}` : ''

  if (loading && !run) return <BuildSkeleton />

  if (!run) {
    const notFound = error?.isNotFound
    return (
      <div className={PAGE}>
        <div className="card mx-auto mt-[8vh] max-w-lg animate-fade-in">
          <EmptyState
            icon={SearchX}
            title={notFound ? 'No build with that ID' : 'Couldn’t load this build'}
            action={
              notFound ? (
                <Link to="/runs" className={buttonClass('secondary')}>
                  Browse history
                </Link>
              ) : (
                <Button icon={RefreshCw} onClick={() => void refresh()}>
                  Try again
                </Button>
              )
            }
          >
            {notFound ? `“${runId}” isn’t in this server’s history.` : error?.message}
          </EmptyState>
        </div>
      </div>
    )
  }

  const duration = active ? elapsedSeconds(run.started_at, null, now) : run.duration_seconds
  const tests = testsMeta(run.tests_verified)
  const canDownload = run.live && available.has('prd') && (available.has('code') || available.has('devops'))

  const cancel = async () => {
    if (!window.confirm('Stop this build? Work done so far is kept, but the build will not finish.')) return
    setCancelling(true)
    setActionError(null)
    try {
      setRun(await api.cancelRun(run.run_id))
    } catch (err) {
      setActionError(errorMessage(err))
    } finally {
      setCancelling(false)
    }
  }

  return (
    <div className={cx(PAGE, 'animate-fade-in')}>
      {/* Header */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-[13px] text-muted">
        <Link to="/runs" className="rounded hover:text-ink">
          History
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-faint" aria-hidden />
        <span className="font-mono text-xs">{run.run_id}</span>
        <CopyButton text={run.run_id} label="Copy ID" className="ml-0.5 !h-6 !px-1.5" />
      </nav>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="w-full min-w-0 sm:w-auto sm:flex-1">
          <h1 className="display line-clamp-2 text-[1.75rem] leading-tight sm:text-[2rem]" title={run.description}>
            {run.description}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-muted">
            <StatusBadge status={run.status} />
            {active && run.live && <LiveIndicator connection={stream.connection} />}
            {run.model && <span className="whitespace-nowrap font-mono text-xs">{run.model}</span>}
            <span aria-hidden className="hidden text-faint sm:inline">
              ·
            </span>
            <time dateTime={run.started_at} title={absoluteTime(run.started_at)}>
              Started {relativeTime(run.started_at, now)}
            </time>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          {active && run.live && (
            <Button variant="danger" icon={Square} loading={cancelling} onClick={cancel}>
              Stop
            </Button>
          )}
          {canDownload && (
            <a href={api.downloadUrl(run.run_id)} download className={buttonClass('primary')}>
              <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden /> Download .zip
            </a>
          )}
        </div>
      </div>

      <div className="mt-6 space-y-3 empty:hidden">
        {actionError && (
          <Alert tone="err" title="Couldn’t stop the build">
            {actionError}
          </Alert>
        )}
        <OutcomeBanner run={run} />
        {!run.live && (
          <Alert tone="muted" title="Summary only">
            This build ran under an earlier server process. Its figures are kept, but its artifacts lived in server
            memory and are gone. Download the .zip while a build is live to keep its files.
          </Alert>
        )}
      </div>

      {/* Figures */}
      <div className="mt-6">
        <Figures>
          <ProgressStat run={run} active={active} />
          <Stat label="Duration" value={formatDuration(duration)} />
          <Stat label="Tokens" value={formatTokens(run.total_tokens)} hint={`${run.total_tokens.toLocaleString()} tokens`} />
          <Stat
            label="Cost"
            value={formatCost(run.total_cost_usd, run.cost_status)}
            tone={run.cost_status === 'unknown' ? 'warn' : undefined}
            hint={costHint(run.cost_status)}
          />
          <Stat label="Tests" value={tests.label} tone={tests.tone === 'muted' ? undefined : tests.tone} hint={tests.hint} />
        </Figures>
      </div>

      {/* Main */}
      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <Tabs label="Build views" items={tabs} value={tab} onChange={setTab} />
          <div className="mt-6" role="tabpanel">
            <ErrorBoundary resetKey={tab}>
              {tab === 'pipeline' ? (
                <GraphView run={run} />
              ) : (
                <ArtifactPanel
                  runId={run.run_id}
                  type={tab}
                  available={run.live && available.has(tab)}
                  version={version}
                  runActive={active}
                />
              )}
            </ErrorBoundary>
          </div>
        </div>

        <aside className="min-w-0 space-y-4 lg:pt-[3.25rem]">
          {active && stream.output.text && <LiveOutput node={stream.output.node} text={stream.output.text} />}
          <Card title="Activity">
            {run.live ? (
              <EventLog events={stream.events} waiting={active} />
            ) : (
              <p className="text-sm text-muted">The activity log is only kept while the server runs.</p>
            )}
          </Card>
        </aside>
      </div>
    </div>
  )
}
