import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { Github } from 'lucide-react'
import { api } from '../api/client'
import { cx } from '../lib/cx'

const HEALTH_POLL_MS = 30_000

/** Calm charcoal ground with one quiet nod to the name — faint woven threads. */
function Weave() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden>
      <div className="absolute inset-0 bg-surface-950" />
      <div className="absolute inset-0 bg-gold-radial" />
      <svg className="absolute inset-x-0 top-0 h-[52rem] w-full opacity-[0.06]" preserveAspectRatio="none">
        <defs>
          <pattern id="weave" width="1200" height="132" patternUnits="userSpaceOnUse">
            {[18, 62, 106].map((y) => (
              <path
                key={y}
                d={`M-40 ${y}c150 34 300 34 450 0s300-34 450 0 300 34 450 0 300-34 450 0`}
                fill="none"
                stroke="#c9b68c"
                strokeWidth="1"
              />
            ))}
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#weave)" />
      </svg>
    </div>
  )
}

export function LoomGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden>
      <path
        d="M3 7c4 4 14 4 18 0M3 12c4 4 14 4 18 0M3 17c4 4 14 4 18 0"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

function Wordmark() {
  return (
    <Link to="/" className="flex items-center gap-2.5 rounded-lg" aria-label="Loom home">
      <span className="grid h-9 w-9 place-items-center rounded-lg border border-accent/25 bg-accent/10">
        <LoomGlyph className="h-5 w-5 text-accent" />
      </span>
      <span className="font-mono text-lg font-semibold tracking-tight text-accent">loom</span>
    </Link>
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
    const onFocus = () => void check()
    window.addEventListener('focus', onFocus)
    return () => {
      cancelled = true
      window.clearInterval(id)
      window.removeEventListener('focus', onFocus)
    }
  }, [])
  return state
}

function Tab({ to, label, also }: { to: string; label: string; also?: string }) {
  const { pathname } = useLocation()
  return (
    <NavLink
      to={to}
      end
      className={({ isActive }) => {
        const active = isActive || (also !== undefined && pathname.startsWith(also))
        return cx(
          'relative rounded-md px-1 py-1 font-mono text-sm transition',
          active
            ? 'text-ink after:absolute after:-bottom-[17px] after:left-0 after:h-px after:w-full after:bg-accent'
            : 'text-soft hover:text-ink',
        )
      }}
    >
      {label}
    </NavLink>
  )
}

export default function AppShell({ children }: { children: ReactNode }) {
  const health = useHealth()

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface-800 focus:px-4 focus:py-2 focus:text-ink"
      >
        Skip to content
      </a>
      <Weave />

      <nav className="sticky top-0 z-20 border-b border-line bg-surface-950/75 backdrop-blur-xl" aria-label="Main">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Wordmark />
          <div className="flex items-center gap-5 sm:gap-7">
            <Tab to="/" label="new build" />
            <Tab to="/runs" label="history" also="/build/" />
            {health.online === false && (
              <span
                className="hidden items-center gap-1.5 rounded-full border border-err/30 bg-err/10 px-2.5 py-0.5 font-mono text-xs text-err sm:inline-flex"
                role="status"
                title="The dashboard cannot reach the Loom API. Is `loom serve` running?"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-err" /> api offline
              </span>
            )}
            <a
              href="https://github.com/rihaans/Loom"
              target="_blank"
              rel="noreferrer"
              className="hidden items-center gap-2 rounded-lg border border-line px-3 py-1.5 font-mono text-sm text-soft transition hover:border-accent/30 hover:text-ink sm:inline-flex"
            >
              <Github className="h-4 w-4" aria-hidden />
              GitHub
            </a>
          </div>
        </div>
      </nav>

      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {children}
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-4 font-mono text-xs text-faint sm:px-6">
          <span>loom{health.version ? ` v${health.version}` : ''} · generate → review → test → ship</span>
          <span className="flex items-center gap-1.5">
            <span
              className={cx(
                'h-1.5 w-1.5 rounded-full',
                health.online ? 'bg-ok' : health.online === false ? 'bg-err' : 'bg-faint',
              )}
              aria-hidden
            />
            {health.online ? 'api connected' : health.online === false ? 'api unreachable' : 'checking api…'}
          </span>
        </div>
      </footer>
    </div>
  )
}
