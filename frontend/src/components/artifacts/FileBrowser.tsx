import { useEffect, useMemo, useState } from 'react'
import { FileCode2, Search } from 'lucide-react'
import { CopyButton, EmptyState } from '../ui'
import { cx } from '../../lib/cx'

export interface BrowsableFile {
  path: string
  content: string
  language?: string
  /** Where the file came from, e.g. the bundle that produced it. */
  group?: string
}

const EXT_LANG: Record<string, string> = {
  py: 'python',
  ts: 'typescript',
  tsx: 'tsx',
  js: 'javascript',
  jsx: 'jsx',
  json: 'json',
  yml: 'yaml',
  yaml: 'yaml',
  md: 'markdown',
  html: 'html',
  css: 'css',
  toml: 'toml',
  sh: 'shell',
}

function languageOf(file: BrowsableFile): string {
  if (file.language) return file.language
  const name = file.path.split('/').pop() ?? ''
  if (name === 'Dockerfile') return 'docker'
  return EXT_LANG[name.split('.').pop() ?? ''] ?? 'text'
}

function splitPath(path: string): [string, string] {
  const i = path.lastIndexOf('/')
  return i === -1 ? ['', path] : [path.slice(0, i + 1), path.slice(i + 1)]
}

/** A file list beside a line-numbered viewer. */
export default function FileBrowser({ files, emptyLabel }: { files: BrowsableFile[]; emptyLabel: string }) {
  const sorted = useMemo(() => [...files].sort((a, b) => a.path.localeCompare(b.path)), [files])
  const [selected, setSelected] = useState<string | null>(sorted[0]?.path ?? null)
  const [query, setQuery] = useState('')

  // Keep a valid selection when the file set changes under us (live runs).
  useEffect(() => {
    if (!sorted.some((f) => f.path === selected)) setSelected(sorted[0]?.path ?? null)
  }, [sorted, selected])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? sorted.filter((f) => f.path.toLowerCase().includes(q)) : sorted
  }, [sorted, query])

  const file = sorted.find((f) => f.path === selected) ?? null
  const lines = useMemo(() => (file ? file.content.replace(/\n$/, '').split('\n') : []), [file])

  if (sorted.length === 0) return <EmptyState icon={FileCode2} title={emptyLabel} />

  return (
    <div className="grid min-h-[460px] overflow-hidden rounded-xl border border-line md:grid-cols-[240px_1fr]">
      {/* File list */}
      <div className="flex max-h-[260px] flex-col border-b border-line bg-surface-950/40 md:max-h-[640px] md:border-b-0 md:border-r">
        {sorted.length > 6 && (
          <label className="flex items-center gap-2 border-b border-line px-3 py-2">
            <Search className="h-3.5 w-3.5 text-muted" aria-hidden />
            <span className="sr-only">Filter files</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`filter ${sorted.length} files`}
              className="w-full bg-transparent font-mono text-xs text-ink placeholder-muted outline-none"
            />
          </label>
        )}
        <ul className="flex-1 overflow-y-auto py-1" aria-label="Files">
          {visible.map((f) => {
            const [dir, name] = splitPath(f.path)
            const active = f.path === selected
            return (
              <li key={f.path}>
                <button
                  type="button"
                  onClick={() => setSelected(f.path)}
                  aria-current={active || undefined}
                  title={f.path}
                  className={cx(
                    'flex w-full items-baseline gap-0 truncate px-3 py-1.5 text-left font-mono text-xs transition',
                    active ? 'bg-accent/10 text-ink' : 'text-soft hover:bg-white/[0.04] hover:text-ink',
                  )}
                >
                  <span className="truncate text-muted">{dir}</span>
                  <span className={cx('shrink-0', active && 'text-accent')}>{name}</span>
                </button>
              </li>
            )
          })}
          {visible.length === 0 && <li className="px-3 py-2 font-mono text-xs text-muted">no matches</li>}
        </ul>
      </div>

      {/* Viewer */}
      {file && (
        <div className="flex min-w-0 flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2">
            <div className="min-w-0 truncate font-mono text-xs">
              <span className="text-ink">{file.path}</span>
              <span className="ml-2 text-muted">
                {languageOf(file)} · {lines.length} lines
                {file.group ? ` · ${file.group}` : ''}
              </span>
            </div>
            <CopyButton text={file.content} />
          </div>
          <div className="max-h-[600px] flex-1 overflow-auto bg-surface-950/60">
            <pre className="min-w-max py-3 font-mono text-[12.5px] leading-[1.6]">
              <code>
                {lines.map((line, i) => (
                  <div key={i} className="flex hover:bg-white/[0.02]">
                    <span className="sticky left-0 w-12 shrink-0 select-none bg-surface-950/90 pr-4 text-right text-faint">
                      {i + 1}
                    </span>
                    <span className="pr-6 text-soft">{line || ' '}</span>
                  </div>
                ))}
              </code>
            </pre>
          </div>
        </div>
      )}
    </div>
  )
}
