import { AlertTriangle, CheckCircle2, CloudOff, Sparkles } from 'lucide-react'
import { Badge, Card } from '../../components/ui'
import type { DailyEnergyMix } from '../../lib/api'
import { cn } from '../../lib/cn'
import { type DailyComparisonSummary, getTopCleanSources } from '../../lib/fuels'
import { formatPercent, formatUkCalendarDate, getRelativeDayLabel } from '../../lib/ukTime'

interface DayMixCardProps {
  day: DailyEnergyMix
  index: number
  summary: DailyComparisonSummary
}

export function DayMixCard({ day, index, summary }: DayMixCardProps) {
  const isCleanestComplete = summary.cleanestCompleteDate === day.date
  const isPartialLeader = summary.isPartialLeader && summary.cleanestAvailableDate === day.date
  const isUnavailable = day.status === 'unavailable' || day.cleanEnergyPercentage === null
  const clampedClean =
    day.cleanEnergyPercentage === null
      ? 0
      : Math.max(0, Math.min(100, day.cleanEnergyPercentage))
  const topCleanSources = getTopCleanSources(day.generationMix, 3)

  return (
    <Card
      aria-label={`${getRelativeDayLabel(index)} (${formatUkCalendarDate(day.date)}) energy mix`}
      className={cn(
        'relative flex flex-col justify-between p-5 transition-shadow sm:p-6',
        isCleanestComplete &&
          'border-emerald-brand/70 bg-gradient-to-b from-emerald-soft/45 via-surface to-surface ring-1 ring-emerald-brand/30',
        isUnavailable && 'bg-surface/75 opacity-95',
      )}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold tracking-wide text-ink-subtle uppercase">
              {getRelativeDayLabel(index)}
            </p>
            <h3 className="mt-0.5 text-lg font-bold tracking-tight text-ink">
              {formatUkCalendarDate(day.date)}
            </h3>
          </div>

          {isCleanestComplete ? (
            <Badge variant="emerald">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Cleanest full day
            </Badge>
          ) : isPartialLeader ? (
            <Badge variant="amber">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              Highest so far (partial)
            </Badge>
          ) : day.status === 'complete' ? (
            <Badge variant="default">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-brand" aria-hidden="true" />
              Complete
            </Badge>
          ) : day.status === 'partial' ? (
            <Badge variant="amber">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              Partial data
            </Badge>
          ) : (
            <Badge variant="default">
              <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />
              Unavailable
            </Badge>
          )}
        </div>

        <div className="mt-5">
          <p className="text-xs font-medium text-ink-muted">Clean energy share</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={cn(
                'font-[var(--font-display)] text-4xl font-extrabold tracking-tight tabular-nums',
                isUnavailable ? 'text-ink-subtle' : 'text-ink',
              )}
            >
              {formatPercent(day.cleanEnergyPercentage)}
            </span>
            {!isUnavailable && (
              <span className="text-xs font-medium text-ink-subtle">clean avg</span>
            )}
          </div>

          <div
            className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-surface-subtle"
            role="progressbar"
            aria-label={`Clean energy share for ${formatUkCalendarDate(day.date)}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={day.cleanEnergyPercentage ?? undefined}
          >
            {!isUnavailable && (
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-500',
                  isCleanestComplete ? 'bg-emerald-brand' : 'bg-emerald-brand/60',
                )}
                style={{ width: `${clampedClean}%` }}
              />
            )}
          </div>
        </div>

        <div className="mt-4 min-h-14">
          {isUnavailable ? (
            <p className="text-xs leading-relaxed text-ink-subtle">
              No valid 30-minute forecast intervals were returned for this UK calendar day.
            </p>
          ) : (
            <div>
              <p className="text-[11px] font-semibold tracking-wide text-ink-subtle uppercase">
                Top clean sources
              </p>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {topCleanSources.map(({ meta, value }) => (
                  <li
                    key={meta.key}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-canvas/70 px-2 py-1 text-xs font-medium text-ink tabular-nums"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: meta.color }}
                      aria-hidden="true"
                    />
                    <span>{meta.label}</span>
                    <span className="font-semibold text-ink">{formatPercent(value)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-border/80 pt-3 text-xs text-ink-subtle tabular-nums">
        <span>Forecast coverage</span>
        <span className="font-semibold text-ink-muted">
          {day.availableSlots} / {day.expectedSlots} slots
        </span>
      </div>
    </Card>
  )
}
