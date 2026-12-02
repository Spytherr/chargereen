import { AlertTriangle, CheckCircle2, CloudOff, Leaf } from 'lucide-react'
import { useMemo } from 'react'
import { Badge, Card } from '../../components/ui'
import type { DailyEnergyMix } from '../../lib/api'
import { cn } from '../../lib/cn'
import {
  type DailyComparisonSummary,
  type FuelBarSegment,
  getFuelBarSegment,
  getTopCleanSources,
} from '../../lib/fuels'
import { formatPercent, formatUkCalendarDate, getRelativeDayLabel } from '../../lib/ukTime'

interface DayMixCardProps {
  day: DailyEnergyMix
  index: number
  summary: DailyComparisonSummary
  activeFuel?: string | null
  onHoverFuel?: (fuelKey: string | null) => void
  onToggleFuel?: (fuelKey: string) => void
}

export function DayMixCard({
  day,
  index,
  summary,
  activeFuel = null,
  onHoverFuel,
  onToggleFuel,
}: DayMixCardProps) {
  const isCleanestComplete = summary.cleanestCompleteDate === day.date
  const isPartialLeader = summary.isPartialLeader && summary.cleanestAvailableDate === day.date
  const isUnavailable = day.status === 'unavailable' || day.cleanEnergyPercentage === null
  const clampedClean =
    day.cleanEnergyPercentage === null
      ? 0
      : Math.max(0, Math.min(100, day.cleanEnergyPercentage))
  const topCleanSources = useMemo(() => getTopCleanSources(day.generationMix, 3), [day.generationMix])
  const fuelSegments = useMemo(
    () =>
      isUnavailable
        ? []
        : summary.orderedFuelKeys
            .map((key) => getFuelBarSegment(day, key, summary.orderedFuelKeys))
            .filter((seg): seg is FuelBarSegment => seg !== null && seg.widthPercent > 0),
    [day, isUnavailable, summary.orderedFuelKeys],
  )
  const highlightedSegment = activeFuel
    ? getFuelBarSegment(day, activeFuel, summary.orderedFuelKeys)
    : null

  return (
    <Card
      role="article"
      aria-label={`${getRelativeDayLabel(index)} (${formatUkCalendarDate(day.date)}) energy mix`}
      className={cn(
        'relative flex flex-col justify-between p-5 transition-shadow sm:p-6',
        isCleanestComplete &&
          'border-emerald-brand/75 bg-surface ring-1 ring-emerald-brand/30',
        isUnavailable && 'bg-surface/85 opacity-95',
      )}
    >
      <div>
        <div className="flex min-h-6 items-center justify-between gap-2">
          <p className="truncate text-xs font-semibold tracking-wide text-ink-subtle uppercase">
            {getRelativeDayLabel(index)}
          </p>

          {isCleanestComplete ? (
            <Badge variant="emerald">
              <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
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

        <h3 className="mt-1 text-lg font-bold tracking-tight text-ink">
          {formatUkCalendarDate(day.date)}
        </h3>

        <div className="mt-4">
          <div className="flex min-h-4 items-center justify-between gap-2">
            <p className="text-xs font-medium text-ink-muted">Clean energy share</p>
            {highlightedSegment && !isUnavailable && (
              <span
                key={highlightedSegment.meta.key}
                className="fuel-badge-enter inline-flex items-center gap-1.5 text-xs font-semibold text-ink tabular-nums"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: highlightedSegment.meta.color }}
                  aria-hidden="true"
                />
                <span>{highlightedSegment.meta.label}</span>
                <span>{formatPercent(highlightedSegment.value)}</span>
              </span>
            )}
          </div>
          <p
            className={cn(
              'mt-1 font-display text-4xl font-extrabold tracking-tight tabular-nums transition-opacity duration-250 ease-out',
              isUnavailable ? 'text-ink-subtle' : 'text-ink',
              activeFuel && !isUnavailable && 'opacity-70',
            )}
          >
            {formatPercent(day.cleanEnergyPercentage)}
          </p>

          <div
            className="relative mt-3 h-2.5 w-full overflow-hidden rounded-full bg-surface-subtle"
            role="progressbar"
            aria-label={`Clean energy share for ${formatUkCalendarDate(day.date)}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={day.cleanEnergyPercentage ?? undefined}
          >
            {!isUnavailable && (
              <div
                className={cn(
                  'h-full rounded-full transition-opacity duration-250 ease-out',
                  isCleanestComplete ? 'bg-emerald-brand' : 'bg-emerald-brand/60',
                  activeFuel ? 'opacity-20' : 'opacity-100',
                )}
                style={{ width: `${clampedClean}%` }}
              />
            )}
            {fuelSegments.map((segment) => {
              const isActive = activeFuel === segment.meta.key
              return (
                <div
                  key={segment.meta.key}
                  aria-hidden="true"
                  data-highlighted-fuel={isActive ? segment.meta.key : undefined}
                  className={cn(
                    'pointer-events-none absolute inset-y-0 rounded-full transition-opacity duration-250 ease-out',
                    isActive ? 'opacity-100' : 'opacity-0',
                  )}
                  style={{
                    left: `${segment.leftPercent}%`,
                    width: `${segment.widthPercent}%`,
                    backgroundColor: segment.meta.color,
                    boxShadow: `0 0 10px ${segment.meta.color}88`,
                  }}
                />
              )
            })}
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
                {topCleanSources.map(({ meta, value }) => {
                  const isHighlighted = activeFuel === meta.key
                  const isDimmed = activeFuel !== null && !isHighlighted
                  return (
                    <li key={meta.key}>
                      <button
                        type="button"
                        aria-pressed={isHighlighted}
                        onClick={() => onToggleFuel?.(meta.key)}
                        onPointerEnter={(e) => {
                          if (e.pointerType !== 'touch') onHoverFuel?.(meta.key)
                        }}
                        onPointerLeave={(e) => {
                          if (e.pointerType !== 'touch') onHoverFuel?.(null)
                        }}
                        onFocus={(e) => {
                          try {
                            if (e.currentTarget.matches(':focus-visible')) {
                              onHoverFuel?.(meta.key)
                            }
                          } catch {
                            // Ignore environments without :focus-visible selector support.
                          }
                        }}
                        onBlur={() => onHoverFuel?.(null)}
                        className={cn(
                          'inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium text-ink tabular-nums transition-all duration-200',
                          isHighlighted
                            ? 'bg-surface-subtle'
                            : 'border-border/80 bg-canvas/70 hover:border-border-strong',
                          isDimmed && 'opacity-40',
                        )}
                        style={
                          isHighlighted
                            ? {
                                borderColor: meta.color,
                                boxShadow: `0 0 0 1px ${meta.color}55`,
                              }
                            : undefined
                        }
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: meta.color }}
                          aria-hidden="true"
                        />
                        <span>{meta.label}</span>
                        <span className="font-semibold text-ink">{formatPercent(value)}</span>
                      </button>
                    </li>
                  )
                })}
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
