import type { DatesSetArg, EventInput } from '@fullcalendar/core'
import listPlugin from '@fullcalendar/list'
import luxonPlugin from '@fullcalendar/luxon3'
import FullCalendar from '@fullcalendar/react'
import timeGridPlugin from '@fullcalendar/timegrid'
import { Info, RefreshCw } from 'lucide-react'
import { DateTime } from 'luxon'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertBanner,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui'
import {
  type ChargerResponse,
  getErrorMessage,
  type ReservationResponse,
} from '../../lib/api'
import { UK_TIME_ZONE } from '../../lib/ukTime'
import { useIsMobileViewport } from '../../lib/useMediaQuery'
import { useChargerOccupancy } from './useReservations'

interface OccupancyCalendarProps {
  chargers: ChargerResponse[]
  isLoadingChargers?: boolean
  selectedChargerId: string
  onSelectCharger: (id: string) => void
  ownReservations: ReservationResponse[]
  initialDate?: string
  initialScrollTime?: string
  focusTarget?: { date: string; scrollTime?: string; key: number } | null
}

export function OccupancyCalendar({
  chargers,
  isLoadingChargers = false,
  selectedChargerId,
  onSelectCharger,
  ownReservations,
  initialDate,
  initialScrollTime = '08:00:00',
  focusTarget = null,
}: OccupancyCalendarProps) {
  const calendarRef = useRef<FullCalendar | null>(null)
  const isMobileViewport = useIsMobileViewport()
  const [visibleRange, setVisibleRange] = useState<{ from: string; to: string } | null>(null)
  const [initialView] = useState<'timeGridWeek' | 'listWeek'>(() =>
    isMobileViewport ? 'listWeek' : 'timeGridWeek',
  )
  const [activeView, setActiveView] = useState<string>(initialView)

  const {
    data: occupied = [],
    isPending,
    isFetching,
    isError,
    error,
    refetch,
  } = useChargerOccupancy(
    selectedChargerId || null,
    visibleRange?.from ?? null,
    visibleRange?.to ?? null,
  )

  useEffect(() => {
    const api = calendarRef.current?.getApi()
    if (!api) return
    if (isMobileViewport && api.view.type === 'timeGridWeek') {
      api.changeView('listWeek')
    } else if (!isMobileViewport && api.view.type === 'timeGridDay') {
      api.changeView('timeGridWeek')
    }
  }, [isMobileViewport])

  useEffect(() => {
    if (!focusTarget) return
    const api = calendarRef.current?.getApi()
    if (!api) return
    api.gotoDate(focusTarget.date)
    if (focusTarget.scrollTime && typeof api.scrollToTime === 'function') {
      api.scrollToTime(focusTarget.scrollTime)
    }
  }, [focusTarget])

  const handleDatesSet = useCallback((arg: DatesSetArg) => {
    setActiveView(arg.view.type)
    const startUtc = DateTime.fromISO(arg.startStr).toUTC().toISO({ suppressMilliseconds: true })
    const endUtc = DateTime.fromISO(arg.endStr).toUTC().toISO({ suppressMilliseconds: true })
    if (!startUtc || !endUtc) return

    setVisibleRange((prev) =>
      prev && prev.from === startUtc && prev.to === endUtc
        ? prev
        : { from: startUtc, to: endUtc },
    )
  }, [])

  const ownActiveSlotKeys = useMemo(() => {
    const set = new Set<string>()
    for (const r of ownReservations) {
      if (r.status === 'cancelled' || r.chargerId !== selectedChargerId) continue
      set.add(`${Date.parse(r.startAt)}-${Date.parse(r.endAt)}`)
    }
    return set
  }, [ownReservations, selectedChargerId])

  const events: EventInput[] = useMemo(
    () =>
      occupied.map((interval) => {
        const key = `${Date.parse(interval.startAt)}-${Date.parse(interval.endAt)}`
        const isOwn = ownActiveSlotKeys.has(key)
        return {
          id: `${interval.chargerId}-${interval.startAt}`,
          title: isOwn ? 'Your booking' : 'Reserved',
          start: interval.startAt,
          end: interval.endAt,
          classNames: [isOwn ? 'fc-event-own' : 'fc-event-occupied'],
        }
      }),
    [occupied, ownActiveSlotKeys],
  )

  const isInitialLoading =
    isLoadingChargers || (Boolean(selectedChargerId && visibleRange) && isPending)

  return (
    <Card>
      <CardHeader className="border-b border-border/70">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Charger Occupancy Calendar</CardTitle>
            <CardDescription>Booked intervals in UK time (Europe/London).</CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {chargers.length > 0 && (
              <select
                aria-label="Filter calendar by charger"
                value={selectedChargerId}
                onChange={(e) => onSelectCharger(e.target.value)}
                className="min-h-11 rounded-lg border border-border-strong bg-canvas px-3 py-1.5 text-base font-semibold text-ink focus:border-emerald-brand sm:min-h-9 sm:text-xs"
              >
                {chargers.map((charger) => (
                  <option key={charger.id} value={charger.id}>
                    {charger.name} ({charger.powerKw} kW)
                  </option>
                ))}
              </select>
            )}

            <Button
              variant="secondary"
              size="sm"
              onClick={() => void refetch()}
              disabled={isFetching || !selectedChargerId}
            >
              <RefreshCw
                className={isFetching ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'}
                aria-hidden="true"
              />
              Refresh
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-medium text-ink">
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-brand" aria-hidden="true" />
              Your booking
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-ink-muted">
              <span className="h-2.5 w-2.5 rounded-xs bg-slate-500" aria-hidden="true" />
              Reserved (other driver)
            </span>
          </div>

          <span className="text-ink-subtle tabular-nums" aria-live="polite">
            {isInitialLoading
              ? 'Loading availability…'
              : `${occupied.length} ${occupied.length === 1 ? 'booking' : 'bookings'} in view`}
          </span>
        </div>

        {isError && (
          <AlertBanner
            variant="danger"
            title="Could not load charger occupancy"
            message={getErrorMessage(
              error,
              'Unable to fetch occupied slots for this charger. Please try again.',
            )}
            onRetry={() => void refetch()}
          />
        )}

        <div className="chargereen-calendar">
          <FullCalendar
            ref={calendarRef}
            plugins={[timeGridPlugin, listPlugin, luxonPlugin]}
            timeZone={UK_TIME_ZONE}
            locale="en-gb"
            firstDay={1}
            initialView={initialView}
            initialDate={initialDate}
            headerToolbar={{
              left: 'prev,next today',
              center: 'title',
              right: isMobileViewport ? 'listWeek,timeGridDay' : 'timeGridWeek,listWeek',
            }}
            buttonText={{
              today: 'Today',
              week: 'Week',
              day: 'Day',
              list: 'List',
            }}
            allDaySlot={false}
            slotDuration="00:30:00"
            scrollTime={initialScrollTime}
            dayHeaderFormat={{ weekday: 'short', day: 'numeric', month: 'numeric' }}
            slotLabelFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
            eventTimeFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
            nowIndicator
            height={activeView === 'listWeek' ? 'auto' : isMobileViewport ? 480 : 575}
            events={events}
            datesSet={handleDatesSet}
            noEventsContent="No reservations in this period."
          />
        </div>

        <p className="flex items-center gap-1.5 text-xs text-ink-subtle">
          <Info className="h-3.5 w-3.5 shrink-0 text-emerald-brand" aria-hidden="true" />
          <span>Availability is confirmed by the server when you submit a booking.</span>
        </p>
      </CardContent>
    </Card>
  )
}
