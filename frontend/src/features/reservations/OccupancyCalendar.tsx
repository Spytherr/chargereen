import type { DatesSetArg, EventInput } from '@fullcalendar/core'
import listPlugin from '@fullcalendar/list'
import luxonPlugin from '@fullcalendar/luxon3'
import FullCalendar from '@fullcalendar/react'
import timeGridPlugin from '@fullcalendar/timegrid'
import { Info, RefreshCw } from 'lucide-react'
import { DateTime } from 'luxon'
import { useCallback, useMemo, useState } from 'react'
import {
  AlertBanner,
  Badge,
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
import { useChargerOccupancy } from './useReservations'

interface OccupancyCalendarProps {
  chargers: ChargerResponse[]
  selectedChargerId: string
  onSelectCharger: (id: string) => void
  ownReservations: ReservationResponse[]
  initialDate?: string
}

function getInitialCalendarView(): 'timeGridWeek' | 'listWeek' {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(max-width: 767px)').matches ? 'listWeek' : 'timeGridWeek'
  }
  return 'timeGridWeek'
}

export function OccupancyCalendar({
  chargers,
  selectedChargerId,
  onSelectCharger,
  ownReservations,
  initialDate,
}: OccupancyCalendarProps) {
  const [visibleRange, setVisibleRange] = useState<{ from: string; to: string } | null>(null)
  const [initialView] = useState(getInitialCalendarView)

  const selectedCharger = chargers.find((c) => c.id === selectedChargerId) ?? null

  const { data: occupied = [], isFetching, isError, error, refetch } = useChargerOccupancy(
    selectedChargerId || null,
    visibleRange?.from ?? null,
    visibleRange?.to ?? null,
  )

  const handleDatesSet = useCallback((arg: DatesSetArg) => {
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

  return (
    <Card>
      <CardHeader className="border-b border-border/70">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <CardTitle>Charger Occupancy Calendar</CardTitle>
            <CardDescription>
              Booked intervals in UK time (Europe/London). Only your own bookings are highlighted;
              other drivers&apos; details stay private.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {chargers.length > 0 && (
              <div className="flex items-center gap-2">
                <label htmlFor="calendar-charger-filter" className="text-xs font-medium text-ink-muted">
                  Charger
                </label>
                <select
                  id="calendar-charger-filter"
                  value={selectedChargerId}
                  onChange={(e) => onSelectCharger(e.target.value)}
                  className="min-h-9 rounded-lg border border-border-strong bg-canvas px-2.5 py-1.5 text-xs font-semibold text-ink focus:border-emerald-brand"
                >
                  {chargers.map((charger) => (
                    <option key={charger.id} value={charger.id}>
                      {charger.name} ({charger.powerKw} kW)
                    </option>
                  ))}
                </select>
              </div>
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

      <CardContent className="space-y-4 pt-5">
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

          {selectedCharger && (
            <Badge variant="default" className="tabular-nums">
              {selectedCharger.name} · {occupied.length} booked{' '}
              {occupied.length === 1 ? 'slot' : 'slots'} in view
            </Badge>
          )}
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
            plugins={[timeGridPlugin, listPlugin, luxonPlugin]}
            timeZone={UK_TIME_ZONE}
            locale="en-gb"
            firstDay={1}
            initialView={initialView}
            initialDate={initialDate}
            headerToolbar={{
              left: 'prev,next today',
              center: 'title',
              right: 'timeGridWeek,listWeek',
            }}
            buttonText={{
              today: 'Today',
              week: 'Week',
              list: 'List',
            }}
            allDaySlot={false}
            slotDuration="00:30:00"
            slotLabelFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
            eventTimeFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
            nowIndicator
            height={540}
            events={events}
            datesSet={handleDatesSet}
            noEventsContent="No reservations in this period."
          />
        </div>

        <p className="flex items-start gap-1.5 text-xs text-ink-subtle">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-brand" aria-hidden="true" />
          <span>
            Calendar availability is a snapshot — a slot is only guaranteed once your reservation
            is confirmed by the server.
          </span>
        </p>
      </CardContent>
    </Card>
  )
}
