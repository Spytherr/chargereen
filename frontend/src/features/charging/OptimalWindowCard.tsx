import {
  AlertTriangle,
  ArrowRight,
  CalendarPlus,
  Clock,
  Info,
  Leaf,
  Moon,
  RefreshCw,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { AlertBanner, Badge, Button, Card, Skeleton } from '../../components/ui'
import {
  type ChargerResponse,
  getErrorMessage,
  type OptimalChargingResponse,
  SMART_AVAILABILITY_GRID_ONLY,
} from '../../lib/api'
import {
  crossesUkMidnight,
  formatPercent,
  formatUkDateFromInstant,
  formatUkTimeWithZone,
  formatUkUpdatedAt,
} from '../../lib/ukTime'

interface OptimalWindowCardProps {
  hours: number
  availabilityMode: string
  chargers: ChargerResponse[]
  selectedChargerName?: string | null
  data?: OptimalChargingResponse
  isPending: boolean
  isError: boolean
  error: unknown
  onRetry: () => void
  onSelectDuration: (hours: number) => void
  onSwitchToGridOnly?: () => void
}

export function OptimalWindowCard({
  hours,
  availabilityMode,
  chargers,
  selectedChargerName,
  data,
  isPending,
  isError,
  error,
  onRetry,
  onSelectDuration,
  onSwitchToGridOnly,
}: OptimalWindowCardProps) {
  if (isPending) {
    return (
      <Card
        aria-busy="true"
        aria-live="polite"
        className="flex min-w-0 flex-col justify-between p-6 sm:p-8"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Skeleton className="h-6 w-44 max-w-[65%] rounded-full" />
            <Skeleton className="h-6 w-24 rounded-full" />
          </div>
          <Skeleton className="h-14 w-40 max-w-full" />
          <div className="grid gap-3 pt-2 sm:grid-cols-2">
            <Skeleton className="h-24 rounded-xl" />
            <Skeleton className="h-24 rounded-xl" />
          </div>
        </div>
        <div className="mt-6 flex flex-col gap-4 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          <Skeleton className="h-4 w-48 max-w-full" />
          <Skeleton className="h-11 w-full rounded-xl sm:w-40" />
        </div>
      </Card>
    )
  }

  if (isError) {
    return (
      <AlertBanner
        variant="danger"
        title="Could not calculate the optimal charging window"
        message={getErrorMessage(
          error,
          'The UK energy forecast is temporarily unavailable. Please try again.',
        )}
        onRetry={onRetry}
      />
    )
  }

  if (data?.status === 'noAvailableWindow') {
    return (
      <Card role="status" aria-live="polite" className="p-6 sm:p-8">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-soft text-amber-ink">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <Badge
              variant="amber"
              className="rounded-xl py-1 leading-snug whitespace-normal sm:rounded-full sm:py-0.5 sm:whitespace-nowrap"
            >
              {selectedChargerName
                ? 'Charger fully booked in forecast range'
                : 'All chargers booked in forecast range'}
            </Badge>
            <h2 className="text-xl font-bold text-ink">
              {selectedChargerName
                ? `No free ${hours}-hour window on ${selectedChargerName}`
                : `No free ${hours}-hour window on any charger`}
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-ink-muted">
              {selectedChargerName
                ? `Every continuous ${hours}-hour window in the next two UK days overlaps an active reservation on ${selectedChargerName}. Try a shorter duration, another charger, or view the grid-only optimum.`
                : `Every continuous ${hours}-hour window in the next two UK days is already booked across all demo chargers. Try a shorter duration or view the grid-only optimum.`}
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              {onSwitchToGridOnly && (
                <Button variant="primary" size="sm" onClick={onSwitchToGridOnly}>
                  Show UK grid only
                </Button>
              )}
              {hours > 1 && (
                <Button variant="secondary" size="sm" onClick={() => onSelectDuration(hours - 1)}>
                  Try {hours - 1} {hours - 1 === 1 ? 'hour' : 'hours'} instead
                </Button>
              )}
            </div>
          </div>
        </div>
      </Card>
    )
  }

  if (!data || data.status === 'insufficientData' || !data.startAt || !data.endAt) {
    return (
      <Card role="status" aria-live="polite" className="p-6 sm:p-8">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-soft text-amber-ink">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <Badge
              variant="amber"
              className="rounded-xl py-1 leading-snug whitespace-normal sm:rounded-full sm:py-0.5 sm:whitespace-nowrap"
            >
              Insufficient continuous forecast
            </Badge>
            <h2 className="text-xl font-bold text-ink">
              No continuous {hours}-hour window available
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-ink-muted">
              A {hours}-hour charge requires {hours * 2} consecutive 30-minute intervals without
              gaps. Currently {data?.availableSlots ?? 0} of {data?.expectedSlots ?? 96} forecast
              slots are available across tomorrow and the day after tomorrow.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              {hours > 1 && (
                <Button variant="primary" size="sm" onClick={() => onSelectDuration(hours - 1)}>
                  Try {hours - 1} {hours - 1 === 1 ? 'hour' : 'hours'} instead
                </Button>
              )}
              <Button variant="secondary" size="sm" onClick={onRetry}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Refresh forecast
              </Button>
            </div>
          </div>
        </div>
      </Card>
    )
  }

  const isOvernight = crossesUkMidnight(data.startAt, data.endAt)
  const isPartialForecast = data.availableSlots < data.expectedSlots
  const resolvedChargerId = data.chargerId ?? null
  const resolvedCharger = resolvedChargerId
    ? chargers.find((c) => c.id === resolvedChargerId) ?? null
    : null
  const resolvedChargerName = data.chargerName ?? resolvedCharger?.name ?? null
  const resolvedChargerLabel = resolvedChargerName
    ? resolvedCharger
      ? `${resolvedChargerName} (${resolvedCharger.powerKw} kW)`
      : resolvedChargerName
    : 'Available bay'
  const isAvailabilityChecked =
    availabilityMode !== SMART_AVAILABILITY_GRID_ONLY && Boolean(resolvedChargerId)

  const bookingParams = new URLSearchParams({
    startAt: data.startAt,
    durationHours: String(data.durationHours),
  })
  if (resolvedChargerId) {
    bookingParams.set('chargerId', resolvedChargerId)
  }
  const bookingUrl = `/reservations?${bookingParams.toString()}`

  const clampedClean =
    data.cleanEnergyPercentage === null
      ? 0
      : Math.max(0, Math.min(100, data.cleanEnergyPercentage))

  return (
    <section
      aria-live="polite"
      aria-label="Recommended charging window"
      className="rounded-2xl border border-emerald-brand/65 bg-surface p-6 shadow-[0_1px_3px_rgba(15,23,42,0.05)] ring-1 ring-emerald-brand/25 sm:p-8 dark:shadow-[0_1px_0_rgba(255,255,255,0.03),0_10px_28px_rgba(0,0,0,0.45)]"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge
          variant="emerald"
          className="rounded-xl py-1 leading-snug whitespace-normal sm:rounded-full sm:py-0.5 sm:whitespace-nowrap"
        >
          <Leaf className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            {isAvailabilityChecked
              ? `Cleanest free ${data.durationHours}h window · ${resolvedChargerLabel}`
              : `Cleanest ${data.durationHours}-hour window`}
          </span>
        </Badge>
        {isOvernight && (
          <Badge variant="default">
            <Moon className="h-3.5 w-3.5 text-emerald-brand" aria-hidden="true" />
            Crosses midnight
          </Badge>
        )}
        {data.isStale && (
          <Badge variant="amber">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            Stale cache
          </Badge>
        )}
      </div>

      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wider text-ink-subtle uppercase">
            Average clean energy share
          </p>
          <p className="mt-1 font-display text-5xl font-extrabold tracking-tight text-ink tabular-nums sm:text-6xl">
            {formatPercent(data.cleanEnergyPercentage)}
          </p>
        </div>
        <p className="text-sm font-medium text-ink-muted tabular-nums">
          {data.durationHours} {data.durationHours === 1 ? 'hour' : 'hours'} ·{' '}
          {data.durationHours * 2} consecutive intervals
        </p>
      </div>

      <div
        className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-surface-subtle"
        role="progressbar"
        aria-label="Average clean energy share for recommended charging window"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={data.cleanEnergyPercentage ?? undefined}
      >
        <div
          className="h-full rounded-full bg-emerald-brand transition-all duration-500"
          style={{ width: `${clampedClean}%` }}
        />
      </div>

      <div className="mt-6 grid items-center gap-3 rounded-xl border border-border bg-canvas/75 p-4 sm:grid-cols-[1fr_auto_1fr] sm:p-5">
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-ink-subtle uppercase">
            Start charging (UK time)
          </p>
          <p className="mt-1 text-2xl font-extrabold tracking-tight text-ink tabular-nums">
            {formatUkTimeWithZone(data.startAt)}
          </p>
          <p className="mt-0.5 text-sm text-ink-muted">{formatUkDateFromInstant(data.startAt)}</p>
        </div>

        <div className="hidden h-9 w-9 items-center justify-center rounded-full border border-emerald-border bg-emerald-soft text-emerald-brand sm:flex">
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </div>

        <div className="border-t border-border pt-3 sm:border-t-0 sm:pt-0 sm:text-right">
          <p className="text-[11px] font-semibold tracking-wider text-ink-subtle uppercase">
            Finish charging (UK time)
          </p>
          <p className="mt-1 text-2xl font-extrabold tracking-tight text-ink tabular-nums">
            {formatUkTimeWithZone(data.endAt)}
          </p>
          <p className="mt-0.5 text-sm text-ink-muted">{formatUkDateFromInstant(data.endAt)}</p>
        </div>
      </div>

      {isPartialForecast && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-border bg-amber-soft/75 px-3.5 py-2.5 text-xs text-amber-ink">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            Based on {data.availableSlots} of {data.expectedSlots} expected half-hour slots across
            the next two UK days. Later slots may not yet be published by NESO.
          </p>
        </div>
      )}

      <div className="mt-6 flex flex-col gap-4 border-t border-border/80 pt-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 text-xs text-ink-subtle tabular-nums">
          <p className="inline-flex items-center gap-1.5 font-medium text-ink-muted">
            <Clock className="h-3.5 w-3.5 text-emerald-brand" aria-hidden="true" />
            Forecast coverage: {data.availableSlots} / {data.expectedSlots} slots · Updated{' '}
            {formatUkUpdatedAt(data.fetchedAt)}
          </p>
          <p>
            {isAvailabilityChecked
              ? `Checked free on ${resolvedChargerName ?? 'this charger'}; final availability is confirmed when you book.`
              : 'UK grid optimum only — charger availability is not filtered in this mode.'}
          </p>
        </div>

        <Link
          to={bookingUrl}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-brand px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-brand-hover"
        >
          <CalendarPlus className="h-4 w-4" aria-hidden="true" />
          Book this window
        </Link>
      </div>
    </section>
  )
}
