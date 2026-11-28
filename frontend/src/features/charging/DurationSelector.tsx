import { cn } from '../../lib/cn'

const DURATION_OPTIONS = [1, 2, 3, 4, 5, 6] as const

interface DurationSelectorProps {
  value: number
  onChange: (hours: number) => void
  showSlots?: boolean
}

export function DurationSelector({
  value,
  onChange,
  showSlots = true,
}: DurationSelectorProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Charging duration in whole hours"
      className={cn(
        'grid gap-2',
        showSlots ? 'grid-cols-3 sm:grid-cols-6 lg:grid-cols-3' : 'grid-cols-3 sm:grid-cols-6',
      )}
    >
      {DURATION_OPTIONS.map((hours) => {
        const selected = value === hours
        return (
          <button
            key={hours}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(hours)}
            className={cn(
              'flex cursor-pointer flex-col items-center justify-center rounded-xl border text-center transition-all',
              showSlots ? 'min-h-16 px-3 py-2.5' : 'min-h-11 px-2 py-2',
              selected
                ? 'border-emerald-brand bg-emerald-brand text-white shadow-sm ring-2 ring-emerald-brand/25'
                : 'border-border bg-canvas/70 text-ink hover:border-border-strong hover:bg-surface-subtle',
            )}
          >
            <span
              className={cn(
                'font-[var(--font-display)] font-extrabold leading-tight tabular-nums',
                showSlots ? 'text-lg' : 'text-sm',
              )}
            >
              {hours}h
            </span>
            {showSlots && (
              <span
                className={cn(
                  'mt-0.5 text-[11px] font-medium tabular-nums',
                  selected ? 'text-white/85' : 'text-ink-subtle',
                )}
              >
                {hours * 2} slots
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
