import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { Github, History, Menu, Plus, X } from 'lucide-react'
import { api } from '../api/client'
import { cx } from '../lib/cx'
import { isActive } from '../lib/format'
import type { RunSummary } from '../lib/types'
import { StatusDot } from './ui'

const HEALTH_POLL_MS = 30_000
const RECENTS_POLL_MS = 8_000
const RECENTS = 14

export function LoomMark({ className }: { className?: string }) {
  return (
    <span className={cx('grid place-items-center rounded-[7px] bg-accent', className)} aria-hidden>
      <svg viewBox="0 0 24 24" className="h-[62%] w-[62%]" fill="none">
        <path
          d="M3.5 7.5c4 3.6 13 3.6 17 0M3.5 12c4 3.6 13 3.6 17 0M3.5 16.5c4 3.6 13 3.6 17 0"
          stroke="rgb(var(--accent-ink))"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </span>
  )
}

function useHealth() {
  const [state, setState] = useState<{ online: boolean | null; version?: string }>({ online: null })
  useEffect(() => {
    let cancelled = false
    const check = () =>
      api
        .health()
        .then((h) => !cancelled && setState({ online: true, version: h.version }))
        .catch(() => !cancelled && setState((s) => ({ ...s, online: false })))
    void check()
    const id = window.setInterval(check, HEALTH_POLL_MS)
    window.addEventListener('focus', check)
    return () => {
      cancelled = true
      window.clearInterval(id)
      window.removeEventListener('focus', check)
    }
  }, [])
  return state
}

/** Recent builds for the sidebar; refreshed on navigation and while any run is active. */
function useRecents(pathname: string) {
  const [runs, setRuns] = useState<RunSummary[] | null>(null)
  const load = useCallback(() => {
    api
      .listRuns()
      .then((r) => setRuns(r.slice(0, RECENTS)))
      .catch(() => setRuns((prev) => prev ?? []))
  }, [])

  useEffect(load, [load, pathname])

  const anyActive = runs?.some((r) => isActive(r.status)) ?? false
  useEffect(() => {
    if (!anyActive) return
    const id = window.setInterval(load, RECENTS_POLL_MS)
    return () => window.clearInterval(id)
  }, [anyActive, load])

  return runs
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { pathname } = useLocation()
  const health = useHealth()
  const recents = useRecents(pathname)

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center px-4">
        <Link to="/" onClick={onNavigate} className="flex items-center gap-2.5 rounded-lg" aria-label="Loom home">
          <LoomMark className="h-7 w-7" />
          <span className="display text-[22px] leading-none">Loom</span>
        </Link>
      </div>

      <div className="px-3 pt-2">
        <Link
          to="/"
          onClick={onNavigate}
          className="flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium text-ink transition-colors hover:bg-ink/[0.05]"
        >
          <span className="grid h-6 w-6 place-items-center rounded-full bg-accent text-accent-ink">
            <Plus className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden />
          </span>
          New build
        </Link>
        <NavLink
          to="/runs"
          onClick={onNavigate}
          className={({ isActive: on }) =>
            cx(
              'mt-0.5 flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors',
              on ? 'bg-ink/[0.06] font-medium text-ink' : 'text-soft hover:bg-ink/[0.05] hover:text-ink',
            )
          }
        >
          <span className="grid h-6 w-6 place-items-center">
            <History className="h-4 w-4" strokeWidth={1.75} aria-hidden />
          </span>
          History
        </NavLink>
      </div>

      <nav className="mt-6 min-h-0 flex-1 overflow-y-auto px-3 pb-4" aria-label="Recent builds">
        <div className="px-2.5 pb-2 text-xs font-medium text-muted">Recents</div>
        {recents === null ? (
          <div className="space-y-2 px-2.5 pt-1">
            {[72, 88, 60].map((w) => (
              <div key={w} className="h-3 animate-pulse rounded bg-ink/[0.06]" style={{ width: `${w}%` }} />
            ))}
          </div>
        ) : recents.length === 0 ? (
          <p className="px-2.5 text-[13px] text-faint">No builds yet</p>
        ) : (
          <ul className="space-y-px">
            {recents.map((run) => {
              const href = `/build/${run.run_id}`
              const current = pathname === href
              return (
                <li key={run.run_id}>
                  <Link
                    to={href}
                    onClick={onNavigate}
                    aria-current={current ? 'page' : undefined}
                    title={run.description}
                    className={cx(
                      'flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13px] transition-colors',
                      current ? 'bg-ink/[0.06] text-ink' : 'text-soft hover:bg-ink/[0.05] hover:text-ink',
                    )}
                  >
                    <StatusDot status={run.status} size="sm" />
                    <span className="truncate">{run.description}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </nav>

      <div className="flex items-center justify-between border-t border-line px-5 py-3 text-xs text-muted">
        <span className="flex items-center gap-2" title={health.online === false ? 'Is `loom ui` running?' : undefined}>
          <span
            className={cx(
              'h-1.5 w-1.5 rounded-full',
              health.online ? 'bg-ok' : health.online === false ? 'bg-err' : 'bg-faint',
            )}
            aria-hidden
          />
          {health.online === false ? 'Server unreachable' : `Loom${health.version ? ` ${health.version}` : ''}`}
        </span>
        <a
          href="https://github.com/rihaans/Loom"
          target="_blank"
          rel="noreferrer"
          className="rounded-md p-1 text-muted transition-colors hover:bg-ink/[0.05] hover:text-ink"
          aria-label="Loom on GitHub"
        >
          <Github className="h-4 w-4" strokeWidth={1.75} />
        </a>
      </div>
    </div>
  )
}

export default function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  useEffect(() => setOpen(false), [pathname])

  // Escape closes the mobile drawer.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <div className="flex min-h-screen">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:shadow-raised"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="hidden w-[264px] shrink-0 border-r border-line bg-sunken lg:block">
        <div className="sticky top-0 h-screen">
          <Sidebar />
        </div>
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-ink/20 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[280px] animate-fade-in border-r border-line bg-sunken shadow-raised">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="absolute right-3 top-3.5 rounded-md p-1.5 text-muted hover:bg-ink/[0.05] hover:text-ink"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </button>
            <Sidebar onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-canvas/90 px-3 backdrop-blur lg:hidden">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded-lg p-2 text-soft hover:bg-sunken hover:text-ink"
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" strokeWidth={1.75} />
          </button>
          <Link to="/" className="flex items-center gap-2">
            <LoomMark className="h-6 w-6" />
            <span className="display text-xl leading-none">Loom</span>
          </Link>
          <Link to="/" className="rounded-lg p-2 text-soft hover:bg-sunken hover:text-ink" aria-label="New build">
            <Plus className="h-5 w-5" strokeWidth={1.75} />
          </Link>
        </header>

        <main id="main" className="flex-1">
          {children}
        </main>
      </div>
    </div>
  )
}
