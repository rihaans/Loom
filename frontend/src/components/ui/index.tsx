/**
 * Shared primitives. Warm paper, hairline edges, one clay accent; status is
 * carried by muted green / amber / red tints, never by loud fills.
 */
import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { AlertTriangle, Check, Copy, Info, Loader2, OctagonAlert, type LucideIcon } from 'lucide-react'
import { buttonClass, type Variant } from '../../lib/button'
import { cx } from '../../lib/cx'
import { TONE_TEXT, statusMeta, type Tone } from '../../lib/format'

const TINT: Record<Tone, string> = {
  ok: 'bg-ok/10 text-ok',
  err: 'bg-err/10 text-err',
  warn: 'bg-warn/10 text-warn',
  accent: 'bg-accent/10 text-accent',
  muted: 'bg-sunken text-muted',
}

const DOT: Record<Tone, string> = {
  ok: 'bg-ok',
  err: 'bg-err',
  warn: 'bg-warn',
  accent: 'bg-accent',
  muted: 'bg-faint',
}

// ---------------------------------------------------------------------------
// Badges
// ---------------------------------------------------------------------------

export function Badge({
  tone = 'muted',
  children,
  title,
  className,
}: {
  tone?: Tone
  children: ReactNode
  title?: string
  className?: string
}) {
  return (
    <span
      title={title}
      className={cx(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium',
        TINT[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

/** A status as a dot alone — for dense lists like the sidebar. */
export function StatusDot({ status, size = 'md' }: { status: string; size?: 'sm' | 'md' }) {
  const meta = statusMeta(status)
  return (
    <span
      aria-hidden
      className={cx(
        'inline-block shrink-0 rounded-full',
        size === 'sm' ? 'h-1.5 w-1.5' : 'h-2 w-2',
        DOT[meta.tone],
        meta.active && 'animate-breathe',
      )}
    />
  )
}

export function StatusBadge({ status }: { status: string }) {
  const meta = statusMeta(status)
  return (
    <Badge tone={meta.tone}>
      <StatusDot status={status} size="sm" />
      {meta.label}
    </Badge>
  )
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: 'sm' | 'md'
  loading?: boolean
  icon?: LucideIcon
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', loading, icon: Icon, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button ref={ref} disabled={disabled || loading} className={cx(buttonClass(variant, size), className)} {...rest}>
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      ) : (
        Icon && <Icon className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} strokeWidth={1.75} aria-hidden />
      )}
      {children}
    </button>
  )
})

export function CopyButton({ text, label = 'Copy', className }: { text: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<number>()
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const copy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setCopied(false), 1600)
    } catch {
      /* clipboard unavailable (insecure context) — nothing useful to show */
    }
  }, [text])

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={copied ? 'Copied' : label}
      title={copied ? 'Copied' : label}
      className={cx(
        'inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-muted transition-colors hover:bg-sunken hover:text-ink',
        className,
      )}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-ok" aria-hidden />
      ) : (
        <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
      )}
      <span aria-live="polite">{copied ? 'Copied' : label}</span>
    </button>
  )
}

// ---------------------------------------------------------------------------
// Surfaces
// ---------------------------------------------------------------------------

export function Card({
  title,
  action,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section className={cx('card', className)}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 px-5 pt-4">
          {title && <h2 className="text-sm font-medium text-ink">{title}</h2>}
          {action}
        </header>
      )}
      <div className={cx('px-5 pb-5', title || action ? 'pt-3' : 'pt-5', bodyClassName)}>{children}</div>
    </section>
  )
}

/** A row of figures on one sheet, split by hairlines. */
export function Figures({ children, cols = 5 }: { children: ReactNode; cols?: 4 | 5 }) {
  return (
    <dl
      className={cx(
        'card grid grid-cols-2 overflow-hidden [&>*]:border-line [&>*]:border-b sm:[&>*]:border-b-0 sm:[&>*:not(:first-child)]:border-l',
        cols === 5 ? 'sm:grid-cols-3 lg:grid-cols-5' : 'sm:grid-cols-4',
      )}
    >
      {children}
    </dl>
  )
}

export function Stat({
  label,
  value,
  hint,
  tone,
  children,
  className,
}: {
  label: string
  value?: ReactNode
  hint?: string
  tone?: Tone
  children?: ReactNode
  className?: string
}) {
  return (
    <div className={cx('min-w-0 px-5 py-4', className)} title={hint}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={cx('mt-1 truncate text-lg font-medium tabular-nums', tone ? TONE_TEXT[tone] : 'text-ink')}>
        {value}
      </dd>
      {children}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Feedback
// ---------------------------------------------------------------------------

export function Spinner({ label = 'Loading', className }: { label?: string; className?: string }) {
  return (
    <div role="status" className={cx('flex items-center justify-center', className)}>
      <Loader2 className="h-5 w-5 animate-spin text-faint" aria-hidden />
      <span className="sr-only">{label}</span>
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx('animate-pulse rounded-lg bg-sunken', className)} />
}

const ALERT_ICON: Record<Tone, LucideIcon> = {
  ok: Check,
  err: OctagonAlert,
  warn: AlertTriangle,
  accent: Info,
  muted: Info,
}

const ALERT: Record<Tone, string> = {
  ok: 'border-ok/20 bg-ok/[0.06]',
  err: 'border-err/20 bg-err/[0.06]',
  warn: 'border-warn/25 bg-warn/[0.07]',
  accent: 'border-accent/20 bg-accent/[0.05]',
  muted: 'border-line bg-sunken/70',
}

export function Alert({
  tone = 'muted',
  title,
  children,
  action,
}: {
  tone?: Tone
  title?: ReactNode
  children?: ReactNode
  action?: ReactNode
}) {
  const Icon = ALERT_ICON[tone]
  return (
    <div
      role={tone === 'err' ? 'alert' : 'status'}
      className={cx('flex items-start gap-3 rounded-xl border px-4 py-3 text-sm', ALERT[tone])}
    >
      <Icon className={cx('mt-0.5 h-4 w-4 shrink-0', TONE_TEXT[tone])} strokeWidth={1.75} aria-hidden />
      <div className="min-w-0 flex-1">
        {title && <div className="font-medium text-ink">{title}</div>}
        {children && <div className={cx('break-words text-soft', Boolean(title) && 'mt-0.5')}>{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

export function EmptyState({
  icon: Icon = Info,
  title,
  children,
  action,
  className,
}: {
  icon?: LucideIcon
  title: string
  children?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cx('flex flex-col items-center justify-center px-6 py-16 text-center', className)}>
      <div className="mb-4 grid h-10 w-10 place-items-center rounded-full bg-sunken">
        <Icon className="h-[18px] w-[18px] text-muted" strokeWidth={1.75} aria-hidden />
      </div>
      <h3 className="display text-xl">{title}</h3>
      {children && <p className="mt-1.5 max-w-sm text-sm text-muted">{children}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-line bg-surface px-1 font-sans text-2xs text-muted">
      {children}
    </kbd>
  )
}

// ---------------------------------------------------------------------------
// Tabs (WAI-ARIA tabs pattern: roving focus, arrow keys, Home/End)
// ---------------------------------------------------------------------------

export interface TabItem<T extends string> {
  id: T
  label: string
  disabled?: boolean
  /** A small marker, e.g. "has new content". */
  dot?: boolean
}

export function Tabs<T extends string>({
  items,
  value,
  onChange,
  label,
}: {
  items: TabItem<T>[]
  value: T
  onChange: (id: T) => void
  label: string
}) {
  const baseId = useId()
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const enabled = items.filter((i) => !i.disabled)
    const idx = enabled.findIndex((i) => i.id === value)
    let next: TabItem<T> | undefined
    if (e.key === 'ArrowRight') next = enabled[(idx + 1) % enabled.length]
    else if (e.key === 'ArrowLeft') next = enabled[(idx - 1 + enabled.length) % enabled.length]
    else if (e.key === 'Home') next = enabled[0]
    else if (e.key === 'End') next = enabled[enabled.length - 1]
    if (!next) return
    e.preventDefault()
    onChange(next.id)
    refs.current[next.id]?.focus()
  }

  return (
    <div role="tablist" aria-label={label} className="flex gap-6 overflow-x-auto border-b border-line">
      {items.map((item) => {
        const selected = item.id === value
        return (
          <button
            key={item.id}
            ref={(el) => (refs.current[item.id] = el)}
            role="tab"
            type="button"
            id={`${baseId}-${item.id}`}
            aria-selected={selected}
            aria-disabled={item.disabled || undefined}
            tabIndex={selected ? 0 : -1}
            disabled={item.disabled}
            onClick={() => onChange(item.id)}
            onKeyDown={onKeyDown}
            className={cx(
              '-mb-px relative shrink-0 border-b-2 pb-3 pt-1 text-sm transition-colors',
              selected
                ? 'border-ink font-medium text-ink'
                : 'border-transparent text-muted hover:text-ink disabled:cursor-not-allowed disabled:text-faint',
            )}
          >
            {item.label}
            {item.dot && !selected && (
              <span className="absolute -right-2 top-1 h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
            )}
          </button>
        )
      })}
    </div>
  )
}
