/**
 * Shared primitives. Monochrome on charcoal, one champagne accent, and the
 * muted sage / amber / rose status tones — same vocabulary as the terminal.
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
import { cx } from '../../lib/cx'
import { statusMeta, type Tone } from '../../lib/format'

const TONE: Record<Tone, string> = {
  ok: 'border-ok/30 bg-ok/10 text-ok',
  err: 'border-err/30 bg-err/10 text-err',
  warn: 'border-warn/30 bg-warn/10 text-warn',
  accent: 'border-accent/30 bg-accent/10 text-accent',
  muted: 'border-line bg-white/[0.03] text-soft',
}

const DOT: Record<Tone, string> = {
  ok: 'bg-ok',
  err: 'bg-err',
  warn: 'bg-warn',
  accent: 'bg-accent',
  muted: 'bg-muted',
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
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 font-mono text-xs',
        TONE[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

export function StatusBadge({ status }: { status: string }) {
  const meta = statusMeta(status)
  return (
    <Badge tone={meta.tone}>
      <span className="relative flex h-1.5 w-1.5">
        {meta.active && (
          <span className={cx('absolute inline-flex h-full w-full animate-ping rounded-full opacity-60', DOT[meta.tone])} />
        )}
        <span className={cx('relative inline-flex h-1.5 w-1.5 rounded-full', DOT[meta.tone])} />
      </span>
      {meta.label}
    </Badge>
  )
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

const VARIANT: Record<Variant, string> = {
  primary:
    'bg-gold-foil font-semibold text-surface-950 shadow-glow hover:brightness-105 active:brightness-95',
  secondary: 'border border-line bg-white/[0.02] text-soft hover:border-accent/30 hover:text-ink',
  ghost: 'text-soft hover:bg-white/5 hover:text-ink',
  danger: 'border border-err/30 bg-err/10 text-err hover:bg-err/15',
}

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
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-lg font-mono transition disabled:cursor-not-allowed disabled:opacity-45',
        size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm',
        VARIANT[variant],
        className,
      )}
      {...rest}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      ) : (
        Icon && <Icon className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} aria-hidden />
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
    <Button
      size="sm"
      variant="ghost"
      icon={copied ? Check : Copy}
      onClick={copy}
      aria-label={copied ? 'Copied' : label}
      className={className}
    >
      <span aria-live="polite">{copied ? 'copied' : label.toLowerCase()}</span>
    </Button>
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
    <section className={cx('glass', className)}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          {title && (
            <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-muted">{title}</h2>
          )}
          {action}
        </header>
      )}
      <div className={cx('p-4', bodyClassName)}>{children}</div>
    </section>
  )
}

export function Stat({
  label,
  value,
  hint,
  tone,
  icon: Icon,
}: {
  label: string
  value: ReactNode
  hint?: string
  tone?: Tone
  icon?: LucideIcon
}) {
  const color = tone ? TONE[tone].split(' ').find((c) => c.startsWith('text-')) : 'text-ink'
  return (
    <div className="glass px-4 py-3" title={hint}>
      <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-muted">
        {Icon && <Icon className="h-3.5 w-3.5 text-accent" aria-hidden />}
        {label}
      </div>
      <div className={cx('mt-1 truncate font-mono text-lg tabular-nums', color)}>{value}</div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Feedback
// ---------------------------------------------------------------------------

export function Spinner({ label = 'Loading', className }: { label?: string; className?: string }) {
  return (
    <div role="status" className={cx('flex items-center justify-center gap-2 text-muted', className)}>
      <Loader2 className="h-5 w-5 animate-spin text-accent" aria-hidden />
      <span className="sr-only">{label}</span>
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx('animate-pulse rounded-md bg-white/[0.05]', className)} />
}

const ALERT_ICON: Record<Tone, LucideIcon> = {
  ok: Check,
  err: OctagonAlert,
  warn: AlertTriangle,
  accent: Info,
  muted: Info,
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
      className={cx('flex items-start gap-3 rounded-xl border px-4 py-3 text-sm', TONE[tone])}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        {title && <div className="font-mono font-semibold">{title}</div>}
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
    <div className={cx('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      <div className="mb-4 grid h-11 w-11 place-items-center rounded-xl border border-line bg-white/[0.02]">
        <Icon className="h-5 w-5 text-accent" aria-hidden />
      </div>
      <h3 className="font-mono text-sm font-semibold text-ink">{title}</h3>
      {children && <p className="mt-1.5 max-w-sm text-sm text-soft">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-line bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-soft">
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
    <div
      role="tablist"
      aria-label={label}
      className="flex gap-1 overflow-x-auto rounded-xl border border-line bg-white/[0.02] p-1"
    >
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
              'relative shrink-0 rounded-lg px-3.5 py-1.5 font-mono text-sm transition',
              selected
                ? 'bg-gold-foil font-semibold text-surface-950 shadow-glow'
                : 'text-soft hover:bg-white/5 hover:text-ink disabled:cursor-not-allowed disabled:text-faint disabled:hover:bg-transparent',
            )}
          >
            {item.label}
            {item.dot && !selected && (
              <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
            )}
          </button>
        )
      })}
    </div>
  )
}
