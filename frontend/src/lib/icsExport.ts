import { DateTime } from 'luxon'
import type { ReservationResponse } from './api'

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

export function buildReservationIcs(
  reservation: ReservationResponse,
  options?: { location?: string; generatedAtIso?: string },
): string {
  const dtStamp = formatIcsUtc(options?.generatedAtIso ?? new Date().toISOString())
  const dtStart = formatIcsUtc(reservation.startAt)
  const dtEnd = formatIcsUtc(reservation.endAt)
  const summary = `EV Charging — ${reservation.chargerName}`
  const description = `Chargereen EV reservation (${reservation.durationHours}h) at ${reservation.chargerName}.`

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Chargereen//EV Charging Reservations//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:chargereen-${reservation.id}@chargereen.app`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    ...(options?.location ? [`LOCATION:${escapeIcsText(options.location)}`] : []),
    `DESCRIPTION:${escapeIcsText(description)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ]

  return `${lines.join('\r\n')}\r\n`
}

export function downloadReservationIcs(reservation: ReservationResponse, location?: string) {
  const content = buildReservationIcs(reservation, { location })
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const datePart = DateTime.fromISO(reservation.startAt, { zone: 'utc' }).toFormat('yyyy-MM-dd')
  const slug = reservation.chargerName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

  const link = document.createElement('a')
  link.href = url
  link.download = `chargereen-${slug}-${datePart}.ics`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
