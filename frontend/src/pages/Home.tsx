import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowUp, Cpu, Loader2, X } from 'lucide-react'
import { api, errorMessage } from '../api/client'
import { LoomMark } from '../components/AppShell'
import { Alert, Kbd } from '../components/ui'
import { useDocumentTitle } from '../hooks/misc'
import { cx } from '../lib/cx'

const MAX_LENGTH = 4000
const MAX_TEXTAREA_PX = 320

const EXAMPLES = [
  'A todo app with a FastAPI backend and a React frontend',
  'A REST API for a blog with user authentication',
  'A real-time chat app over WebSockets',
  'A CLI that converts Markdown files to PDF',
]

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

function greeting(): string {
  const h = new Date().getHours()
  if (h < 5) return 'Working late?'
  if (h < 12) return 'Good morning'
  if (h < 18) return 'Good afternoon'
  return 'Good evening'
}

export default function Home() {
  useDocumentTitle(null)
  const navigate = useNavigate()
  const textarea = useRef<HTMLTextAreaElement>(null)
  const modelInput = useRef<HTMLInputElement>(null)
  const [description, setDescription] = useState('')
  const [model, setModel] = useState('')
  const [editingModel, setEditingModel] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const trimmed = description.trim()
  const tooLong = description.length > MAX_LENGTH
  const canSubmit = trimmed.length > 0 && !tooLong && !submitting

  useEffect(() => textarea.current?.focus(), [])
  useEffect(() => {
    if (editingModel) modelInput.current?.focus()
  }, [editingModel])

  // Grow with the text, up to a limit, like a chat composer.
  useLayoutEffect(() => {
    const el = textarea.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, MAX_TEXTAREA_PX)}px`
  }, [description])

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
    <div className="mx-auto flex min-h-[calc(100vh-3.5rem)] max-w-[44rem] flex-col px-5 pb-16 pt-[14vh] lg:min-h-screen">
      <div className="animate-fade-in text-center">
        <LoomMark className="mx-auto h-9 w-9 rounded-[9px]" />
        <h1 className="display mt-6 text-[2.6rem] leading-[1.1] sm:text-5xl">{greeting()}</h1>
        <p className="mt-3 text-[15px] text-muted">
          Describe a project. Seven agents will plan it, build it, review it and package it.
        </p>
      </div>

      <form
        onSubmit={submit}
        noValidate
        className={cx(
          'mt-10 animate-fade-in rounded-[20px] border bg-surface shadow-composer transition-colors [animation-delay:60ms]',
          tooLong ? 'border-err/40' : 'border-line focus-within:border-line-strong',
        )}
      >
        <label htmlFor="description" className="sr-only">
          What do you want to build?
        </label>
        <textarea
          id="description"
          ref={textarea}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="What would you like to build?"
          rows={3}
          aria-invalid={tooLong || undefined}
          className="block w-full resize-none bg-transparent px-5 pt-4 text-base leading-relaxed text-ink outline-none"
        />

        {editingModel && (
          <div className="mx-4 mb-1 mt-2 flex items-center gap-2 rounded-xl bg-sunken px-3 py-2">
            <Cpu className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden />
            <label htmlFor="model" className="sr-only">
              Model override
            </label>
            <input
              id="model"
              ref={modelInput}
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), setEditingModel(false))}
              placeholder="provider:model — e.g. anthropic:claude-sonnet-5"
              spellCheck={false}
              autoComplete="off"
              className="min-w-0 flex-1 bg-transparent font-mono text-[13px] text-ink outline-none"
            />
            <button
              type="button"
              onClick={() => setEditingModel(false)}
              className="text-xs font-medium text-muted hover:text-ink"
            >
              Done
            </button>
          </div>
        )}

        <div className="flex items-center justify-between gap-3 px-3 pb-3 pt-2">
          <div className="flex min-w-0 items-center">
            {model ? (
              <span className="flex min-w-0 items-center rounded-lg bg-sunken">
                <button
                  type="button"
                  onClick={() => setEditingModel(true)}
                  className="flex min-w-0 items-center gap-1.5 py-1.5 pl-2.5 text-[13px] text-soft hover:text-ink"
                  title="Change model"
                >
                  <Cpu className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden />
                  <span className="truncate font-mono text-xs">{model}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModel('')}
                  className="p-1.5 pr-2 text-muted hover:text-ink"
                  aria-label="Use the default model"
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setEditingModel(true)}
                aria-expanded={editingModel}
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] text-muted transition-colors hover:bg-sunken hover:text-ink"
                title="Uses LOOM_LLM_DEFAULT from the server's config unless you choose a model"
              >
                <Cpu className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                Default model
              </button>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-3">
            {description.length > MAX_LENGTH * 0.8 && (
              <span className={cx('text-xs tabular-nums', tooLong ? 'text-err' : 'text-faint')}>
                {description.length.toLocaleString()} / {MAX_LENGTH.toLocaleString()}
              </span>
            )}
            <button
              type="submit"
              disabled={!canSubmit}
              aria-label="Start building"
              className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-accent-ink shadow-card transition-all hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-ink/10 disabled:text-faint disabled:shadow-none"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <ArrowUp className="h-[18px] w-[18px]" strokeWidth={2.25} aria-hidden />
              )}
            </button>
          </div>
        </div>
      </form>

      <p className="mt-3 hidden text-center text-xs text-faint sm:block">
        <Kbd>{isMac ? '⌘' : 'Ctrl'}</Kbd> <Kbd>Enter</Kbd> to start
      </p>

      {error && (
        <div className="mt-4">
          <Alert tone="err" title="Couldn’t start the build">
            {error}
          </Alert>
        </div>
      )}

      <div className="mt-8 flex animate-fade-in flex-wrap justify-center gap-2 [animation-delay:120ms]">
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => {
              setDescription(example)
              textarea.current?.focus()
            }}
            className="rounded-full border border-line bg-surface/60 px-3.5 py-1.5 text-[13px] text-soft transition-colors hover:border-line-strong hover:bg-surface hover:text-ink"
          >
            {example}
          </button>
        ))}
      </div>
    </div>
  )
}
