import { cx } from './cx'

export type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

const VARIANT: Record<Variant, string> = {
  primary: 'bg-accent text-accent-ink shadow-card hover:bg-accent-hover',
  secondary: 'border border-line bg-surface text-ink shadow-card hover:border-line-strong hover:bg-sunken/60',
  ghost: 'text-soft hover:bg-sunken hover:text-ink',
  danger: 'border border-line bg-surface text-err shadow-card hover:border-err/30 hover:bg-err/5',
}

/** Button styling, for links that should look like buttons. */
export function buttonClass(variant: Variant = 'secondary', size: 'sm' | 'md' = 'md'): string {
  return cx(
    'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45',
    size === 'sm' ? 'h-8 px-3 text-[13px]' : 'h-9 px-3.5 text-sm',
    VARIANT[variant],
  )
}

