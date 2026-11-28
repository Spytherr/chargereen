import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react'
import { AlertCircle, AlertTriangle, Info, RefreshCw } from 'lucide-react'
import { cn } from '../lib/cn'

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-border bg-surface shadow-[0_1px_2px_rgba(12,38,32,0.04)] dark:shadow-[0_1px_0_rgba(255,255,255,0.03),0_10px_28px_rgba(0,0,0,0.45)]',
        className,
      )}
      {...props}
    />
  )
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col gap-1.5 p-5 sm:p-6', className)} {...props} />
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2
      className={cn('text-lg font-bold tracking-tight text-ink sm:text-xl', className)}
      {...props}
    />
  )
}

export function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('text-sm leading-relaxed text-ink-muted', className)} {...props} />
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-5 pt-0 sm:p-6 sm:pt-0', className)} {...props} />
}

export type BadgeVariant = 'default' | 'emerald' | 'amber' | 'danger'

const badgeStyles: Record<BadgeVariant, string> = {
  default: 'border-border bg-surface-subtle text-ink-muted',
  emerald: 'border-emerald-border bg-emerald-soft text-emerald-ink',
  amber: 'border-amber-border bg-amber-soft text-amber-ink',
  danger: 'border-danger-border bg-danger-soft text-danger-ink',
}

export function Badge({
  variant = 'default',
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { variant?: BadgeVariant }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight whitespace-nowrap',
        badgeStyles[variant],
        className,
      )}
      {...props}
    />
  )
}

export type ButtonVariant = 'primary' | 'secondary' | 'emerald' | 'ghost'
export type ButtonSize = 'sm' | 'md' | 'lg'

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    'bg-emerald-brand text-white hover:bg-emerald-brand-hover active:bg-emerald-brand-active shadow-xs',
  emerald:
    'bg-emerald-brand text-white hover:bg-emerald-brand-hover active:bg-emerald-brand-active shadow-xs',
  secondary:
    'border border-border-strong bg-surface text-ink hover:bg-surface-subtle active:bg-border/40',
  ghost: 'text-ink-muted hover:bg-surface-subtle hover:text-ink',
}

const buttonSizes: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3 py-1.5 text-xs gap-1.5 rounded-lg',
  md: 'min-h-11 px-4 py-2 text-sm gap-2 rounded-xl',
  lg: 'min-h-12 px-5 py-2.5 text-sm gap-2 rounded-xl',
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
}) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex cursor-pointer items-center justify-center font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-55',
        buttonVariants[variant],
        buttonSizes[size],
        className,
      )}
      {...props}
    />
  )
}

export function AlertBanner({
  variant = 'danger',
  title,
  message,
  onRetry,
  retryLabel = 'Try again',
  children,
  className,
}: {
  variant?: 'danger' | 'amber' | 'info'
  title: string
  message?: string
  onRetry?: () => void
  retryLabel?: string
  children?: ReactNode
  className?: string
}) {
  const styles = {
    danger: 'border-danger-border bg-danger-soft text-danger-ink',
    amber: 'border-amber-border bg-amber-soft text-amber-ink',
    info: 'border-border bg-surface-subtle text-ink',
  }[variant]

  const Icon =
    variant === 'danger' ? AlertCircle : variant === 'amber' ? AlertTriangle : Info

  return (
    <div
      role={variant === 'danger' ? 'alert' : 'status'}
      className={cn('rounded-2xl border p-4 sm:p-5', styles, className)}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <p className="text-sm font-semibold">{title}</p>
            {message && <p className="text-sm opacity-90">{message}</p>}
            {children}
          </div>
        </div>
        {onRetry && (
          <Button
            variant="secondary"
            size="sm"
            onClick={onRetry}
            className="shrink-0 self-start"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            {retryLabel}
          </Button>
        )}
      </div>
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-lg bg-surface-subtle', className)}
    />
  )
}
