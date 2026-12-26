import type { CostStatus, RunState } from './types'

/**
 * Format a cost honestly. An unpriced model never reads as "$0.00" — that
 * would look like "free" when it really means "we don't know".
 */
export function formatCost(usd: number, status: CostStatus): string {
  if (status === 'free') return 'Free'
  if (status === 'unknown') return 'Unpriced'
  if (usd === 0) return '$0.00'
  if (usd < 0.01) return '<$0.01'
  return `$${usd.toFixed(2)}`
}

export function costHint(status: CostStatus): string {
  switch (status) {
    case 'free':
      return 'Local model — no API cost.'
    case 'unknown':
      return 'This model is not in Loom’s price table, so its cost was not measured.'
    default:
      return 'Computed from provider list prices and the tokens actually used.'
  }
}

export function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`
  if (n >= 10_000) return `${(n / 1000).toFixed(n >= 100_000 ? 0 : 1)}k`
  return n.toLocaleString('en-US')
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '—'
  if (seconds < 60) return `${seconds < 10 ? seconds.toFixed(1) : Math.round(seconds)}s`
  const total = Math.round(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`
  return `${m}m ${String(s).padStart(2, '0')}s`
}

export function relativeTime(iso: string, now: number = Date.now()): string {
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return '—'
  const diff = Math.max(0, (now - then) / 1000)
  if (diff < 45) return 'just now'
  if (diff < 3600) return `${Math.round(diff / 60)}m ago`
  if (diff < 86_400) return `${Math.round(diff / 3600)}h ago`
  if (diff < 7 * 86_400) return `${Math.round(diff / 86_400)}d ago`
  return new Date(then).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: new Date(then).getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric',
  })
}

export function absoluteTime(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString()
}

export function elapsedSeconds(startIso: string, endIso: string | null, now = Date.now()) {
  const start = new Date(startIso).getTime()
  const end = endIso ? new Date(endIso).getTime() : now
  return Math.max(0, (end - start) / 1000)
}

// ---------------------------------------------------------------------------
// Run status
// ---------------------------------------------------------------------------

export type Tone = 'ok' | 'err' | 'warn' | 'accent' | 'muted'

/** Literal class names: Tailwind cannot see classes assembled at runtime. */
export const TONE_TEXT: Record<Tone, string> = {
  ok: 'text-ok',
  err: 'text-err',
  warn: 'text-warn',
  accent: 'text-accent',
  muted: 'text-muted',
}

export const STATUS_META: Record<RunState, { label: string; tone: Tone; active: boolean }> = {
  pending: { label: 'Queued', tone: 'accent', active: true },
  running: { label: 'Running', tone: 'accent', active: true },
  completed: { label: 'Completed', tone: 'ok', active: false },
  failed: { label: 'Failed', tone: 'err', active: false },
  cancelled: { label: 'Stopped', tone: 'muted', active: false },
  interrupted: { label: 'Interrupted', tone: 'warn', active: false },
}

export function statusMeta(status: string) {
  return STATUS_META[status as RunState] ?? { label: status, tone: 'muted' as Tone, active: false }
}

export function isActive(status: string): boolean {
  return statusMeta(status).active
}

/** What the test figure means — never let "no evidence" read as "passed". */
export function testsMeta(verified: boolean | null): { label: string; tone: Tone; hint: string } {
  if (verified === true)
    return { label: 'Executed', tone: 'ok', hint: 'Tests ran in a sandbox against the generated code.' }
  if (verified === false)
    return {
      label: 'Not run',
      tone: 'warn',
      hint: 'No sandbox was available, so no tests were executed. Results carry no evidence.',
    }
  return { label: '—', tone: 'muted', hint: 'QA has not produced a test report.' }
}

export function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
}
