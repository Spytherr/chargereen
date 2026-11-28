import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { BookingForm } from '../features/reservations/BookingForm'
import { OccupancyCalendar } from '../features/reservations/OccupancyCalendar'
import { ReservationsList } from '../features/reservations/ReservationsList'
import { useChargers, useOwnReservations } from '../features/reservations/useReservations'
import { useBookingSession } from '../lib/bookingSession'
import { getUkIsoDateFromInstant } from '../lib/ukTime'

export function ReservationsPage() {
  const [searchParams] = useSearchParams()
  const rawStartAt = searchParams.get('startAt')
  const rawDuration = searchParams.get('durationHours')

  const preselectedStartAt =
    rawStartAt && !Number.isNaN(Date.parse(rawStartAt)) ? rawStartAt : null
  const parsedDuration = rawDuration ? Number(rawDuration) : null
  const preselectedDurationHours =
    parsedDuration !== null && Number.isInteger(parsedDuration) && parsedDuration >= 1 && parsedDuration <= 6
      ? parsedDuration
      : null

  const { sessionRejected } = useBookingSession()
  const {
    data: chargers = [],
    isPending: isLoadingChargers,
    error: chargersError,
    refetch: refetchChargers,
  } = useChargers()
  const { data: ownReservations = [] } = useOwnReservations()

  const [manualChargerId, setManualChargerId] = useState<string>('')
  const selectedChargerId =
    manualChargerId && chargers.some((c) => c.id === manualChargerId)
      ? manualChargerId
      : (chargers[0]?.id ?? '')

  const initialCalendarDate = preselectedStartAt
    ? getUkIsoDateFromInstant(preselectedStartAt)
    : undefined

  return (
    <div className="space-y-6 sm:space-y-7">
      <section className="space-y-1.5">
        <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          Charger Reservations
        </h1>
        <p className="max-w-2xl text-sm text-ink-muted sm:text-base">
          Reserve a demo UK charger for 1–6 whole hours, inspect live availability, and manage your
          bookings.
        </p>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[440px_1fr]">
        <BookingForm
          chargers={chargers}
          isLoadingChargers={isLoadingChargers}
          chargersError={chargersError}
          onRetryChargers={() => void refetchChargers()}
          selectedChargerId={selectedChargerId}
          onSelectCharger={setManualChargerId}
          preselectedStartAt={preselectedStartAt}
          preselectedDurationHours={preselectedDurationHours}
          sessionRejected={sessionRejected}
        />

        <OccupancyCalendar
          chargers={chargers}
          selectedChargerId={selectedChargerId}
          onSelectCharger={setManualChargerId}
          ownReservations={ownReservations}
          initialDate={initialCalendarDate}
        />
      </div>

      <ReservationsList />
    </div>
  )
}
