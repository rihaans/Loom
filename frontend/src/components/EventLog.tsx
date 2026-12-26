import { useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, Flag, Play, Sparkles, type LucideIcon } from 'lucide-react'
import type { LoggedEvent } from '../api/stream'
import { PIPELINE, agentLabel } from '../lib/agents'
import { cx } from '../lib/cx'

interface Row {
  icon: LucideIcon
  color: string
  label: string
}

const AGENT_NODES = new Set<string>(PIPELINE)

/** Turn a stream event into a log row; internal plumbing returns null. */
function describe(e: LoggedEvent): Row | null {
  const who = agentLabel(e.node)
  switch (e.event_type) {
    case 'graph_start':
      return { icon: Flag, color: 'text-accent', label: 'Build started' }
    case 'graph_end':
      return { icon: Flag, color: 'text-ok', label: 'Pipeline finished' }
    // Supervisor, memory and merge nodes are plumbing, not people.
    case 'node_start':
      if (!e.node || !AGENT_NODES.has(e.node)) return null
      return { icon: Play, color: 'text-accent', label: `${who} started` }
    case 'node_end':
      if (!e.node || !AGENT_NODES.has(e.node)) return null
      return { icon: CheckCircle2, color: 'text-ok', label: `${who} finished` }
    case 'llm_start':
      return {
        icon: Sparkles,
        color: 'text-muted',
        label: e.model ? `${e.node ? who : 'LLM'} → ${e.model}` : `${e.node ? who : 'Agent'} calling the model`,
      }
    case 'error':
      return { icon: AlertCircle, color: 'text-err', label: e.error ?? 'Error' }
    default:
      return null
  }
}

export default function EventLog({ events, waiting }: { events: LoggedEvent[]; waiting: boolean }) {
  const scroller = useRef<HTMLDivElement>(null)
  const [stick, setStick] = useState(true)
  const rows = events.flatMap((e, i) => {
    const row = describe(e)
    return row ? [{ ...row, key: `${e.timestamp}-${i}`, time: e.timestamp, error: e.event_type === 'error' }] : []
  })

  // Follow new events unless the user has scrolled up to read.
  useEffect(() => {
    const el = scroller.current
    if (el && stick) el.scrollTop = el.scrollHeight
  }, [rows.length, stick])

  if (rows.length === 0) {
    return (
      <p className="font-mono text-sm text-muted">
        {waiting ? 'Waiting for the first agent…' : 'No activity was recorded for this run.'}
      </p>
    )
  }

  return (
    <div
      ref={scroller}
      onScroll={(e) => {
        const el = e.currentTarget
        setStick(el.scrollHeight - el.scrollTop - el.clientHeight < 24)
      }}
      className="max-h-[420px] space-y-1.5 overflow-y-auto pr-1"
      role="log"
      aria-live="polite"
      aria-label="Build activity"
    >
      {rows.map(({ key, time, icon: Icon, color, label, error }) => (
        <div key={key} className="flex items-start gap-2 font-mono text-xs">
          <time className="shrink-0 tabular-nums text-faint" dateTime={time}>
            {new Date(time).toLocaleTimeString(undefined, { hour12: false })}
          </time>
          <Icon className={cx('mt-0.5 h-3.5 w-3.5 shrink-0', color)} aria-hidden />
          <span className={cx('min-w-0', error ? 'break-words text-err' : 'truncate text-soft')}>{label}</span>
        </div>
      ))}
    </div>
  )
}
