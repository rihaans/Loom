import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Clock,
  Coins,
  Cpu,
  Download,
  FlaskConical,
  Hash,
  RefreshCw,
  SearchX,
  Square,
} from 'lucide-react'
import { api, errorMessage } from '../api/client'
import ArtifactPanel from '../components/ArtifactPanel'
import ErrorBoundary from '../components/ErrorBoundary'
import EventLog from '../components/EventLog'
import GraphView from '../components/GraphView'
import LiveOutput from '../components/LiveOutput'
import {
  Alert,
  Badge,
  Button,
  Card,
  CopyButton,
  EmptyState,
  Skeleton,
  Stat,
  StatusBadge,
  Tabs,
  type TabItem,
} from '../components/ui'
import { useDocumentTitle, useNow } from '../hooks/misc'
import { useRun } from '../hooks/useRun'
import { agentLabel } from '../lib/agents'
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

function BuildSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-8 w-2/3" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-[68px]" />
        ))}
      </div>
      <Skeleton className="h-[480px]" />
    </div>
  )
}

function ConnectionPill({ connection, active }: { connection: string; active: boolean }) {
  if (!active) return null
  if (connection === 'open')
    return (
      <Badge tone="ok" title="Receiving live updates">
        <span className="h-1.5 w-1.5 rounded-full bg-ok" /> live
      </Badge>
    )
  return (
    <Badge tone="warn" title="Live connection lost — polling for updates while reconnecting">
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-warn" /> reconnecting
    </Badge>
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
        {run.error ?? 'The server stopped before this build finished.'} Start it again from the build form.
      </Alert>
    )
  if (run.status === 'cancelled')
    return <Alert tone="muted" title="Cancelled">This build was stopped before it finished.</Alert>
  if (run.status === 'completed' && run.tests_verified === false)
    return (
      <Alert tone="warn" title="Built, but tests were NOT run">
        No sandbox was available, so nothing verified this code. Treat it as unreviewed output.
      </Alert>
    )
  return null
}

export default function Build() {
  const { runId } = useParams<{ runId: string }>()
  const { run, error, loading, refresh, setRun, stream } = useRun(runId)
  const [params, setParams] = useSearchParams()
  const [cancelling, setCancelling] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const active = run ? isActive(run.status) : false
  const now = useNow(1000, active)
  useDocumentTitle(run ? truncate(run.description, 48) : runId ? `Run ${runId}` : null)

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
      <div className="glass mx-auto max-w-lg animate-fade-up">
        <EmptyState
          icon={SearchX}
          title={notFound ? 'No build with that id' : 'Could not load this build'}
          action={
            notFound ? (
              <Link to="/runs" className="font-mono text-sm text-accent hover:text-accent-hi">
                ← browse history
              </Link>
            ) : (
              <Button icon={RefreshCw} onClick={() => void refresh()}>
                retry
              </Button>
            )
          }
        >
          {notFound ? `Run "${runId}" isn’t in this server’s history.` : error?.message}
        </EmptyState>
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
    <div className="animate-fade-up space-y-6">
      {/* Header */}
      <div>
        <Link to="/runs" className="inline-flex items-center gap-1.5 font-mono text-xs text-muted hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> history
        </Link>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div className="w-full min-w-0 sm:w-auto sm:flex-1">
            <h1 className="line-clamp-2 text-xl font-bold tracking-tight text-ink sm:text-2xl" title={run.description}>
              {run.description}
            </h1>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 font-mono text-xs text-soft">
              <StatusBadge status={run.status} />
              <ConnectionPill connection={stream.connection} active={active && run.live} />
              <span className="inline-flex items-center gap-1 text-muted">
                <Hash className="h-3.5 w-3.5" aria-hidden />
                {run.run_id}
                <CopyButton text={run.run_id} label="Copy id" className="!px-1.5 !py-0.5" />
              </span>
              {run.model && (
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-muted">
                  <Cpu className="h-3.5 w-3.5" aria-hidden /> {run.model}
                </span>
              )}
              <time className="text-muted" dateTime={run.started_at} title={absoluteTime(run.started_at)}>
                started {relativeTime(run.started_at, now)}
              </time>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            {active && run.live && (
              <Button variant="danger" icon={Square} loading={cancelling} onClick={cancel}>
                stop
              </Button>
            )}
            {canDownload && (
              <a
                href={api.downloadUrl(run.run_id)}
                download
                className="inline-flex items-center gap-2 rounded-lg bg-gold-foil px-4 py-2 font-mono text-sm font-semibold text-surface-950 shadow-glow transition hover:brightness-105"
              >
                <Download className="h-4 w-4" aria-hidden /> download .zip
              </a>
            )}
          </div>
        </div>
      </div>

      {actionError && <Alert tone="err" title="Could not stop the build">{actionError}</Alert>}
      <OutcomeBanner run={run} />
      {!run.live && (
        <Alert tone="accent" title="Summary only">
          This build ran under an earlier server process. Its figures are kept, but its artifacts lived in
          server memory and are gone. Download the .zip while a build is live to keep its files.
        </Alert>
      )}

      {/* Figures */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="glass col-span-2 px-4 py-3 lg:col-span-1">
          <div className="flex justify-between font-mono text-[11px] uppercase tracking-wider text-muted">
            <span>progress</span>
            <span className="tabular-nums">{run.progress}%</span>
          </div>
          <div
            className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/[0.05]"
            role="progressbar"
            aria-valuenow={run.progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Build progress"
          >
            <div
              className={`h-full rounded-full transition-all duration-700 ease-out ${
                run.status === 'failed' ? 'bg-err' : 'bg-gold-foil'
              } ${active ? 'shimmer-sheen' : ''}`}
              style={{ width: `${run.progress}%` }}
            />
          </div>
          <div className="mt-1.5 truncate font-mono text-xs text-soft">
            {active ? (run.current_agent ? `${agentLabel(run.current_agent)} working…` : 'starting…') : `${run.completed_agents.length} agents finished`}
          </div>
        </div>
        <Stat icon={Clock} label="duration" value={formatDuration(duration)} />
        <Stat icon={Hash} label="tokens" value={formatTokens(run.total_tokens)} hint={`${run.total_tokens.toLocaleString()} tokens`} />
        <Stat
          icon={Coins}
          label="cost"
          value={formatCost(run.total_cost_usd, run.cost_status)}
          tone={run.cost_status === 'unknown' ? 'warn' : undefined}
          hint={costHint(run.cost_status)}
        />
        <Stat icon={FlaskConical} label="tests" value={tests.label} tone={tests.tone} hint={tests.hint} />
      </div>

      {/* Main */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <Tabs label="Build views" items={tabs} value={tab} onChange={setTab} />
          <div className="glass min-h-[480px] p-2 sm:p-4" role="tabpanel">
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

        <div className="min-w-0 space-y-4">
          {active && stream.output.text && <LiveOutput node={stream.output.node} text={stream.output.text} />}
          <Card title="Activity">
            {run.live ? (
              <EventLog events={stream.events} waiting={active} />
            ) : (
              <p className="font-mono text-sm text-muted">The activity log is only kept while the server runs.</p>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
