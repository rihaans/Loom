import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, ChevronDown, History } from 'lucide-react'
import { api, errorMessage } from '../api/client'
import { Alert, Button, Kbd, StatusBadge } from '../components/ui'
import { cx } from '../lib/cx'
import { useDocumentTitle } from '../hooks/misc'
import { relativeTime, truncate } from '../lib/format'
import type { RunSummary } from '../lib/types'
import { AGENTS, PIPELINE } from '../lib/agents'

const MAX_LENGTH = 4000

const EXAMPLES = [
  'A todo app with a FastAPI backend and a React frontend',
  'A REST API for a blog with user authentication',
  'A real-time chat application over WebSockets',
  'A CLI tool that converts markdown files to PDF',
]

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

function RecentRuns() {
  const [runs, setRuns] = useState<RunSummary[] | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    api
      .listRuns(controller.signal)
      .then((r) => setRuns(r.slice(0, 3)))
      .catch(() => setRuns([]))
    return () => controller.abort()
  }, [])

  if (!runs || runs.length === 0) return null
  return (
    <section className="mt-12" aria-labelledby="recent-heading">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="recent-heading" className="flex items-center gap-2 font-mono text-sm text-soft">
          <span className="text-accent">◇</span> recent builds
        </h2>
        <Link to="/runs" className="flex items-center gap-1.5 font-mono text-xs text-muted hover:text-ink">
          <History className="h-3.5 w-3.5" aria-hidden /> all history
        </Link>
      </div>
      <ul className="glass divide-y divide-line">
        {runs.map((run) => (
          <li key={run.run_id}>
            <Link
              to={`/build/${run.run_id}`}
              className="flex items-center gap-4 px-4 py-3 transition hover:bg-white/[0.03]"
            >
              <span className="min-w-0 flex-1 truncate text-sm text-ink">{run.description}</span>
              <span className="hidden font-mono text-xs text-muted sm:block">{relativeTime(run.started_at)}</span>
              <StatusBadge status={run.status} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function Home() {
  useDocumentTitle(null)
  const navigate = useNavigate()
  const textarea = useRef<HTMLTextAreaElement>(null)
  const [description, setDescription] = useState('')
  const [model, setModel] = useState('')
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const trimmed = description.trim()
  const tooLong = description.length > MAX_LENGTH
  const canSubmit = trimmed.length > 0 && !tooLong && !submitting

  useEffect(() => textarea.current?.focus(), [])

  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    if (!canSubmit) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await api.startBuild({ description: trimmed, model: model.trim() || undefined })
      navigate(`/build/${res.run_id}`)
    } catch (err) {
      setError(errorMessage(err))
      setSubmitting(false)
    }
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      void submit()
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="animate-fade-up text-center">
        <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-white/[0.02] px-3.5 py-1.5 font-mono text-xs text-soft">
          <span className="h-1.5 w-1.5 rounded-full bg-accent shadow-glow" />
          seven AI agents · generate → review → test → ship
        </div>
        <h1 className="text-balance text-4xl font-bold leading-[1.1] tracking-tight text-ink sm:text-6xl">
          Type an idea.
          <br />
          <span className="text-gradient">Watch a team build it.</span>
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-base text-soft sm:text-lg">
          Loom turns a sentence into a scaffolded, reviewed, containerized project — with the
          architecture decisions written down as ADRs.
        </p>
      </div>

      <form
        onSubmit={submit}
        className="glass border-accent-hairline mt-10 animate-fade-up space-y-4 p-4 sm:p-6"
        style={{ animationDelay: '0.08s' }}
        noValidate
      >
        <div>
          <label htmlFor="description" className="sr-only">
            What do you want to build?
          </label>
          <textarea
            id="description"
            ref={textarea}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Describe what you want to build…"
            rows={4}
            aria-invalid={tooLong || undefined}
            aria-describedby="description-hint"
            className={cx(
              'w-full resize-y rounded-lg border bg-surface-950/60 px-4 py-3 text-ink placeholder-muted outline-none transition focus:ring-1',
              tooLong
                ? 'border-err/60 focus:ring-err/30'
                : 'border-line focus:border-accent/50 focus:ring-accent/25',
            )}
          />
          <div id="description-hint" className="mt-1.5 flex justify-between font-mono text-[11px] text-muted">
            <span className="hidden sm:inline">
              <Kbd>{isMac ? '⌘' : 'Ctrl'}</Kbd> + <Kbd>Enter</Kbd> to start
            </span>
            <span className={cx('tabular-nums', tooLong && 'text-err')}>
              {description.length.toLocaleString()} / {MAX_LENGTH.toLocaleString()}
            </span>
          </div>
        </div>

        <div>
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            aria-expanded={showAdvanced}
            aria-controls="advanced"
            className="flex items-center gap-1.5 font-mono text-xs text-muted hover:text-soft"
          >
            <ChevronDown className={cx('h-3.5 w-3.5 transition', showAdvanced && 'rotate-180')} aria-hidden />
            advanced
          </button>
          {showAdvanced && (
            <div id="advanced" className="mt-3">
              <label htmlFor="model" className="mb-1.5 block font-mono text-xs text-soft">
                Model override
              </label>
              <input
                id="model"
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="provider:model — e.g. anthropic:claude-sonnet-5 or ollama:qwen2.5-coder:7b"
                spellCheck={false}
                autoComplete="off"
                className="w-full rounded-lg border border-line bg-surface-950/60 px-4 py-2.5 font-mono text-sm text-ink placeholder-muted outline-none transition focus:border-accent/50"
              />
              <p className="mt-1.5 text-xs text-muted">Leave empty to use LOOM_LLM_DEFAULT from the server’s config.</p>
            </div>
          )}
        </div>

        {error && (
          <Alert tone="err" title="Could not start the build">
            {error}
          </Alert>
        )}

        <div className="flex justify-end">
          <Button type="submit" variant="primary" loading={submitting} disabled={!canSubmit} className="w-full px-6 sm:w-auto">
            {submitting ? 'starting…' : 'start building'}
            {!submitting && <ArrowRight className="h-4 w-4" aria-hidden />}
          </Button>
        </div>
      </form>

      <ul className="mt-6 flex flex-wrap justify-center gap-2" aria-label="The team">
        {PIPELINE.map((id, i) => (
          <li
            key={id}
            className="animate-fade-up rounded-full border border-line bg-white/[0.02] px-3 py-1 font-mono text-xs text-soft"
            style={{ animationDelay: `${0.15 + i * 0.04}s` }}
          >
            <span className="mr-1.5 align-middle text-accent">◇</span>
            {AGENTS[id].short}
          </li>
        ))}
      </ul>

      <section className="mt-12" aria-labelledby="examples-heading">
        <h2 id="examples-heading" className="mb-3 flex items-center gap-2 font-mono text-sm text-soft">
          <span className="text-accent">◇</span> try an example
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {EXAMPLES.map((example, i) => (
            <button
              key={example}
              type="button"
              onClick={() => {
                setDescription(example)
                textarea.current?.focus()
              }}
              className="glass glass-hover animate-fade-up p-4 text-left text-sm text-soft hover:text-ink"
              style={{ animationDelay: `${0.2 + i * 0.05}s` }}
            >
              {truncate(example, 90)}
            </button>
          ))}
        </div>
      </section>

      <RecentRuns />
    </div>
  )
}
