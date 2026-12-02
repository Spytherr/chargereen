import { DateTime } from 'luxon'
import type { ChargerResponse, ReservationResponse } from './api'
import { UK_TIME_ZONE } from './ukTime'

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
}

function formatIcsUtc(isoUtc: string): string {
  return DateTime.fromISO(isoUtc, { zone: 'utc' }).toFormat("yyyyMMdd'T'HHmmss'Z'")
}

function buildReservationVEventLines(
  reservation: ReservationResponse,
  options: { location?: string; dtStamp: string },
): string[] {
  const dtStart = formatIcsUtc(reservation.startAt)
  const dtEnd = formatIcsUtc(reservation.endAt)
  const summary = `EV Charging — ${reservation.chargerName}`
  const description = `Chargereen EV reservation (${reservation.durationHours}h) at ${reservation.chargerName}.`

  return [
    'BEGIN:VEVENT',
    `UID:chargereen-${reservation.id}@chargereen.app`,
    `DTSTAMP:${options.dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    ...(options.location ? [`LOCATION:${escapeIcsText(options.location)}`] : []),
    `DESCRIPTION:${escapeIcsText(description)}`,
    'END:VEVENT',
  ]
}

export function buildReservationIcs(
  reservation: ReservationResponse,
  options?: { location?: string; generatedAtIso?: string },
): string {
  const dtStamp = formatIcsUtc(options?.generatedAtIso ?? new Date().toISOString())
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Chargereen//EV Charging Reservations//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...buildReservationVEventLines(reservation, { location: options?.location, dtStamp }),
    'END:VCALENDAR',
  ]

  return `${lines.join('\r\n')}\r\n`
}

export function buildReservationsIcs(
  reservations: ReservationResponse[],
  options?: { locationsByChargerId?: Record<string, string>; generatedAtIso?: string },
): string {
  const dtStamp = formatIcsUtc(options?.generatedAtIso ?? new Date().toISOString())
  const exportable = reservations.filter((r) => r.status !== 'cancelled')
  const eventLines = exportable.flatMap((reservation) =>
    buildReservationVEventLines(reservation, {
      location: options?.locationsByChargerId?.[reservation.chargerId],
      dtStamp,
    }),
  )

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Chargereen//EV Charging Reservations//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Chargereen EV Reservations',
    ...eventLines,
    'END:VCALENDAR',
  ]

  return `${lines.join('\r\n')}\r\n`
}

function triggerIcsDownload(content: string, filename: string) {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadReservationIcs(reservation: ReservationResponse, location?: string) {
  const content = buildReservationIcs(reservation, { location })
  const datePart = DateTime.fromISO(reservation.startAt, { zone: UK_TIME_ZONE }).toFormat(
    'yyyy-MM-dd',
  )
  const slug = reservation.chargerName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

  triggerIcsDownload(content, `chargereen-${slug}-${datePart}.ics`)
}

export function downloadAllReservationsIcs(
  reservations: ReservationResponse[],
  chargers: ChargerResponse[],
) {
  const exportable = reservations.filter((r) => r.status !== 'cancelled')
  if (exportable.length === 0) return

  const locationsByChargerId = Object.fromEntries(chargers.map((c) => [c.id, c.location]))
  const content = buildReservationsIcs(exportable, { locationsByChargerId })
  const todayUk = DateTime.now().setZone(UK_TIME_ZONE).toFormat('yyyy-MM-dd')

  triggerIcsDownload(content, `chargereen-reservations-${todayUk}.ics`)
}
