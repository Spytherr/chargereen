import {
  AlertTriangle,
  ArrowRight,
  CalendarPlus,
  CheckCircle2,
  Leaf,
  MapPin,
  Moon,
  Zap,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Skeleton,
} from '../../components/ui'
import {
  ApiError,
  type ChargerResponse,
  getErrorMessage,
  type ReservationResponse,
} from '../../lib/api'
import { cn } from '../../lib/cn'
import {
  addHoursUtc,
  crossesUkMidnight,
  formatUkDateFromInstant,
  formatUkDateTime,
  formatUkTimeWithZone,
  getDefaultUkBookingStart,
  resolveUkWallClock,
  utcInstantToUkFormFields,
} from '../../lib/ukTime'
import { DurationSelector } from '../charging/DurationSelector'
import { useCreateReservation } from './useReservations'

interface BookingFormProps {
  chargers: ChargerResponse[]
  isLoadingChargers: boolean
  chargersError: unknown
  onRetryChargers: () => void
  selectedChargerId: string
  onSelectCharger: (id: string) => void
  preselectedStartAt: string | null
  preselectedDurationHours: number | null
  preselectedChargerId: string | null
  sessionRejected: boolean
  onBookingCreated?: (reservation: ReservationResponse) => void
}

function getInitialFields(
  preselectedStartAt: string | null,
  preselectedDurationHours: number | null,
) {
  const fromQuery = preselectedStartAt ? utcInstantToUkFormFields(preselectedStartAt) : null
  const base = fromQuery ?? getDefaultUkBookingStart()
  const duration =
    preselectedDurationHours !== null &&
    Number.isInteger(preselectedDurationHours) &&
    preselectedDurationHours >= 1 &&
    preselectedDurationHours <= 6
      ? preselectedDurationHours
      : 2
  return {
    date: base.date,
    time: base.time,
    ambiguousUtc: fromQuery?.utcIso ?? '',
    durationHours: duration,
    isPreselected: Boolean(fromQuery),
  }
}

export function BookingForm({
  chargers,
  isLoadingChargers,
  chargersError,
  onRetryChargers,
  selectedChargerId,
  onSelectCharger,
  preselectedStartAt,
  preselectedDurationHours,
  preselectedChargerId,
  sessionRejected,
  onBookingCreated,
}: BookingFormProps) {
  const [initial] = useState(() => getInitialFields(preselectedStartAt, preselectedDurationHours))
  const [date, setDate] = useState(initial.date)
  const [time, setTime] = useState(initial.time)
  const [ambiguousUtc, setAmbiguousUtc] = useState(initial.ambiguousUtc)
  const [durationHours, setDurationHours] = useState(initial.durationHours)
  const [hasEditedPrefill, setHasEditedPrefill] = useState(false)
  const [clientError, setClientError] = useState<string | null>(null)
  const [lastCreated, setLastCreated] = useState<ReservationResponse | null>(null)

  const createReservation = useCreateReservation()

  const resolution = resolveUkWallClock(date, time)
  const selectedStartUtc =
    resolution.kind === 'exact'
      ? resolution.option.utcIso
      : resolution.kind === 'ambiguous'
        ? resolution.options.find((opt) => opt.utcIso === ambiguousUtc)?.utcIso ?? null
        : null

  const endUtc = selectedStartUtc ? addHoursUtc(selectedStartUtc, durationHours) : null
  const isOvernight = Boolean(
    selectedStartUtc && endUtc && crossesUkMidnight(selectedStartUtc, endUtc),
  )

  function handleDateChange(nextDate: string) {
    setDate(nextDate)
    setAmbiguousUtc('')
    setHasEditedPrefill(true)
    setClientError(null)
    setLastCreated(null)
    createReservation.reset()
  }

  function handleTimeChange(nextTime: string) {
    setTime(nextTime)
    setAmbiguousUtc('')
    setHasEditedPrefill(true)
    setClientError(null)
    setLastCreated(null)
    createReservation.reset()
  }

  function handleDurationChange(nextHours: number) {
    setDurationHours(nextHours)
    setHasEditedPrefill(true)
    setClientError(null)
    setLastCreated(null)
    createReservation.reset()
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (createReservation.isPending) return

    setClientError(null)
    setLastCreated(null)

    if (!selectedChargerId) {
      setClientError('Please select a charger first.')
      return
    }

    if (resolution.kind === 'invalid') {
      setClientError('Enter a valid UK date and start time.')
      return
    }

    if (resolution.kind === 'nonexistent') {
      setClientError(resolution.message)
      return
    }

    if (resolution.kind === 'ambiguous' && !selectedStartUtc) {
      setClientError(
        'This UK clock time occurs twice during the autumn clock change. Choose either BST (+01:00) or GMT (+00:00).',
      )
      return
    }

    if (!selectedStartUtc) {
      setClientError('Enter a valid start time.')
      return
    }

    if (Date.parse(selectedStartUtc) < Date.now()) {
      setClientError('Reservation start time cannot be in the past.')
      return
    }

    try {
      const created = await createReservation.mutateAsync({
        chargerId: selectedChargerId,
        startAt: selectedStartUtc,
        durationHours,
      })
      setLastCreated(created)
      onBookingCreated?.(created)
    } catch {
      // Handled via createReservation.error so form inputs stay preserved.
    }
  }

  const serverError = createReservation.error
  const isConflict = serverError instanceof ApiError && serverError.status === 409
  const preselectedCharger = preselectedChargerId
    ? chargers.find((c) => c.id === preselectedChargerId) ?? null
    : null
  const isVerifiedChargerPrefill = Boolean(
    initial.isPreselected &&
      preselectedChargerId &&
      selectedChargerId === preselectedChargerId,
  )

  return (
    <Card>
      <CardHeader className="border-b border-border/70">
        <div className="flex items-center justify-between gap-3">
          <CardTitle>Book a Charger</CardTitle>
          <Badge variant="default">Demo UK chargers</Badge>
        </div>
      </CardHeader>

      <CardContent>
        {initial.isPreselected && !hasEditedPrefill && !lastCreated && (
          <div
            role="status"
            className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-border bg-emerald-soft/70 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-ink"
          >
            <Leaf className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {isVerifiedChargerPrefill ? (
              <p>
                Pre-filled from <strong>Smart Charging</strong>
                {preselectedCharger ? (
                  <>
                    {' '}
                    for <strong>{preselectedCharger.name}</strong>
                  </>
                ) : null}
                {' '}— this slot was available when checked. Final availability is confirmed on
                submit.
              </p>
            ) : (
              <p>
                Pre-filled from <strong>Smart Charging</strong> (UK grid optimum). Check the
                calendar to make sure this charger is free before confirming.
              </p>
            )}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-5">
          <fieldset className="space-y-2.5">
            <legend className="text-sm font-semibold text-ink">1. Charger</legend>
            {isLoadingChargers ? (
              <div className="grid gap-2.5">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-16 w-full rounded-xl" />
                ))}
              </div>
            ) : chargersError ? (
              <AlertBanner
                variant="danger"
                title="Could not load chargers"
                message={getErrorMessage(
                  chargersError,
                  'Unable to fetch available chargers from the API.',
                )}
                onRetry={onRetryChargers}
              />
            ) : (
              <div role="radiogroup" aria-label="Select EV charger" className="grid gap-2">
                {chargers.map((charger) => {
                  const selected = charger.id === selectedChargerId
                  return (
                    <button
                      key={charger.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        onSelectCharger(charger.id)
                        setHasEditedPrefill(true)
                        setClientError(null)
                        setLastCreated(null)
                        createReservation.reset()
                      }}
                      className={cn(
                        'flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-all',
                        selected
                          ? 'border-emerald-brand bg-emerald-soft/60 ring-1 ring-emerald-brand/30'
                          : 'border-border bg-canvas/60 hover:border-border-strong hover:bg-surface-subtle',
                      )}
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-ink">{charger.name}</p>
                        <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-ink-muted">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-brand" aria-hidden="true" />
                          <span>{charger.location}</span>
                        </p>
                      </div>
                      <Badge variant={selected ? 'emerald' : 'default'} className="tabular-nums">
                        <Zap className="h-3 w-3" aria-hidden="true" />
                        {charger.powerKw} kW
                      </Badge>
                    </button>
                  )
                })}
              </div>
            )}
          </fieldset>

          <div className="space-y-2.5">
            <p className="text-sm font-semibold text-ink">2. Start time (UK · Europe/London)</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="booking-date" className="block text-xs font-medium text-ink-muted">
                  Date (UK)
                </label>
                <input
                  id="booking-date"
                  type="date"
                  value={date}
                  onChange={(e) => handleDateChange(e.target.value)}
                  required
                  className="min-h-11 w-full min-w-0 max-w-full rounded-xl border border-border-strong bg-canvas px-3 py-2 text-base font-medium text-ink tabular-nums focus:border-emerald-brand sm:text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="booking-time" className="block text-xs font-medium text-ink-muted">
                  Start time (UK, 24h)
                </label>
                <input
                  id="booking-time"
                  type="time"
                  step={60}
                  value={time}
                  onChange={(e) => handleTimeChange(e.target.value)}
                  required
                  className="min-h-11 w-full min-w-0 max-w-full rounded-xl border border-border-strong bg-canvas px-3 py-2 text-base font-medium text-ink tabular-nums focus:border-emerald-brand sm:text-sm"
                />
              </div>
            </div>

            {resolution.kind === 'nonexistent' && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs leading-relaxed text-danger-ink"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>{resolution.message}</p>
              </div>
            )}

            {resolution.kind === 'ambiguous' && (
              <fieldset className="space-y-2 rounded-xl border border-amber-border bg-amber-soft/75 p-3.5">
                <legend className="flex items-center gap-1.5 text-xs font-semibold text-amber-ink">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Autumn clock change: choose which {time} instant you mean
                </legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {resolution.options.map((opt) => {
                    const checked = ambiguousUtc === opt.utcIso
                    return (
                      <label
                        key={opt.utcIso}
                        className={cn(
                          'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors',
                          checked
                            ? 'border-emerald-brand bg-surface text-ink ring-1 ring-emerald-brand/30'
                            : 'border-amber-border bg-surface/70 text-ink-muted hover:text-ink',
                        )}
                      >
                        <input
                          type="radio"
                          name="dst-offset"
                          value={opt.utcIso}
                          checked={checked}
                          onChange={() => {
                            setAmbiguousUtc(opt.utcIso)
                            setClientError(null)
                          }}
                          className="accent-emerald-brand"
                        />
                        <span className="tabular-nums">{opt.label}</span>
                      </label>
                    )
                  })}
                </div>
              </fieldset>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-sm font-semibold text-ink">3. Duration (1–6 hours)</p>
            <DurationSelector value={durationHours} onChange={handleDurationChange} showSlots={false} />
          </div>

          {selectedStartUtc && endUtc && (
            <div className="rounded-xl border border-border bg-surface-subtle/60 px-3.5 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold tracking-wider text-ink-subtle uppercase">
                  Selected slot (UK time)
                </p>
                {isOvernight && (
                  <Badge variant="default">
                    <Moon className="h-3 w-3 text-emerald-brand" aria-hidden="true" />
                    Crosses midnight
                  </Badge>
                )}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-bold text-ink tabular-nums">
                {isOvernight ? (
                  <>
                    <span>
                      {formatUkDateFromInstant(selectedStartUtc)},{' '}
                      {formatUkTimeWithZone(selectedStartUtc)}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-emerald-brand" aria-hidden="true" />
                    <span>
                      {formatUkDateFromInstant(endUtc)}, {formatUkTimeWithZone(endUtc)}
                    </span>
                  </>
                ) : (
                  <>
                    <span>{formatUkDateFromInstant(selectedStartUtc)}</span>
                    <span className="text-ink-subtle" aria-hidden="true">·</span>
                    <span>{formatUkTimeWithZone(selectedStartUtc)}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-emerald-brand" aria-hidden="true" />
                    <span>{formatUkTimeWithZone(endUtc)}</span>
                  </>
                )}
              </div>
            </div>
          )}

          {clientError && (
            <AlertBanner variant="danger" title="Check your booking details" message={clientError} />
          )}

          {serverError && (
            <AlertBanner
              variant="danger"
              title={
                isConflict
                  ? 'Selected slot is already occupied'
                  : 'Could not complete your reservation'
              }
              message={getErrorMessage(
                serverError,
                'The reservation could not be saved. Please try again.',
              )}
            >
              {isConflict && (
                <p className="text-xs opacity-85">
                  The calendar has been refreshed with the latest bookings. Your form selections
                  have been kept so you can adjust the time or switch chargers.
                </p>
              )}
            </AlertBanner>
          )}

          {lastCreated && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-start gap-2.5 rounded-xl border border-emerald-border bg-emerald-soft/75 p-3.5 text-sm text-emerald-ink"
            >
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">Reservation confirmed</p>
                <p className="mt-0.5 text-xs tabular-nums">
                  {lastCreated.chargerName} · {formatUkDateTime(lastCreated.startAt)} →{' '}
                  {crossesUkMidnight(lastCreated.startAt, lastCreated.endAt)
                    ? `${formatUkDateFromInstant(lastCreated.endAt)}, `
                    : ''}
                  {formatUkTimeWithZone(lastCreated.endAt)} ({lastCreated.durationHours}h)
                </p>
              </div>
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={
              createReservation.isPending ||
              isLoadingChargers ||
              Boolean(chargersError) ||
              chargers.length === 0 ||
              resolution.kind === 'nonexistent' ||
              sessionRejected
            }
            className="w-full"
          >
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
            {createReservation.isPending ? 'Saving reservation…' : 'Confirm reservation'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
