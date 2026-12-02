import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertBanner, Button } from '../components/ui'
import { BookingForm } from '../features/reservations/BookingForm'
import { OccupancyCalendar } from '../features/reservations/OccupancyCalendar'
import { ReservationsList } from '../features/reservations/ReservationsList'
import { useChargers, useOwnReservations } from '../features/reservations/useReservations'
import { getErrorMessage } from '../lib/api'
import { useBookingSession } from '../lib/bookingSession'
import { getUkIsoDateFromInstant, utcInstantToUkFormFields } from '../lib/ukTime'

function getInitialCalendarScrollTime(isoUtc: string | null): string {
  if (!isoUtc) return '08:00:00'
  const fields = utcInstantToUkFormFields(isoUtc)
  if (!fields) return '08:00:00'
  const hour = Number(fields.time.split(':')[0])
  if (!Number.isFinite(hour)) return '08:00:00'
  const targetHour = Math.max(0, Math.min(18, hour - 1))
  return `${String(targetHour).padStart(2, '0')}:00:00`
}

export function ReservationsPage() {
  const [searchParams] = useSearchParams()
  const rawStartAt = searchParams.get('startAt')
  const rawDuration = searchParams.get('durationHours')
  const rawChargerId = searchParams.get('chargerId')

  const preselectedStartAt =
    rawStartAt && !Number.isNaN(Date.parse(rawStartAt)) ? rawStartAt : null
  const parsedDuration = rawDuration ? Number(rawDuration) : null
  const preselectedDurationHours =
    parsedDuration !== null &&
    Number.isInteger(parsedDuration) &&
    parsedDuration >= 1 &&
    parsedDuration <= 6
      ? parsedDuration
      : null

  const { sessionRejected, isCreatingSession, startFreshSession } = useBookingSession()
  const [freshSessionError, setFreshSessionError] = useState<string | null>(null)
  const [calendarFocus, setCalendarFocus] = useState<{
    date: string
    scrollTime?: string
    key: number
  } | null>(null)

  const {
    data: chargers = [],
    isPending: isLoadingChargers,
    error: chargersError,
    refetch: refetchChargers,
  } = useChargers()
  const { data: ownReservations = [] } = useOwnReservations()

  const [manualChargerId, setManualChargerId] = useState<string>(rawChargerId ?? '')
  useEffect(() => {
    setManualChargerId(rawChargerId ?? '')
  }, [rawChargerId])

  const selectedChargerId =
    manualChargerId && chargers.some((c) => c.id === manualChargerId)
      ? manualChargerId
      : (chargers[0]?.id ?? '')

  const prefillKey = `${preselectedStartAt ?? ''}|${preselectedDurationHours ?? ''}|${rawChargerId ?? ''}`

  const initialCalendarDate = preselectedStartAt
    ? getUkIsoDateFromInstant(preselectedStartAt)
    : undefined
  const initialCalendarScrollTime = getInitialCalendarScrollTime(preselectedStartAt)

  async function handleStartFreshSession() {
    setFreshSessionError(null)
    try {
      await startFreshSession()
    } catch (err) {
      setFreshSessionError(
        getErrorMessage(err, 'Could not start a new booking session. Please try again.'),
      )
    }
  }

  return (
    <div className="space-y-6 sm:space-y-7">
      <section className="space-y-1.5 pt-1 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          Charger Reservations
        </h1>
        <p className="mx-auto max-w-2xl text-sm text-ink-muted sm:text-base">
          Reserve a demo UK charger for 1–6 whole hours, inspect live availability, and manage your
          bookings.
        </p>
      </section>

      {sessionRejected && (
        <AlertBanner
          variant="amber"
          title="Your saved booking session is no longer valid"
          message="Chargereen uses an anonymous session token stored in this browser without user accounts. Previously saved bookings cannot be recovered if the token was cleared or invalidated on the server."
        >
          <div className="pt-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => void handleStartFreshSession()}
              disabled={isCreatingSession}
            >
              {isCreatingSession ? 'Starting session…' : 'Start new booking session'}
            </Button>
          </div>
          {freshSessionError && (
            <p className="pt-1 text-xs font-medium text-danger-ink">{freshSessionError}</p>
          )}
        </AlertBanner>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[440px_1fr]">
        <BookingForm
          key={prefillKey}
          chargers={chargers}
          isLoadingChargers={isLoadingChargers}
          chargersError={chargersError}
          onRetryChargers={() => void refetchChargers()}
          selectedChargerId={selectedChargerId}
          onSelectCharger={setManualChargerId}
          preselectedStartAt={preselectedStartAt}
          preselectedDurationHours={preselectedDurationHours}
          preselectedChargerId={rawChargerId}
          sessionRejected={sessionRejected}
          onBookingCreated={(created) =>
            setCalendarFocus({
              date: getUkIsoDateFromInstant(created.startAt),
              scrollTime: getInitialCalendarScrollTime(created.startAt),
              key: Date.now(),
            })
          }
        />

        <OccupancyCalendar
          chargers={chargers}
          isLoadingChargers={isLoadingChargers}
          selectedChargerId={selectedChargerId}
          onSelectCharger={setManualChargerId}
          ownReservations={ownReservations}
          initialDate={initialCalendarDate}
          initialScrollTime={initialCalendarScrollTime}
          focusTarget={calendarFocus}
        />
      </div>

      <ReservationsList chargers={chargers} />
    </div>
  )
}
