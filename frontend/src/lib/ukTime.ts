import { DateTime } from 'luxon'

export const UK_TIME_ZONE = 'Europe/London'

function parseIsoDateToUtcNoon(isoDate: string): Date {
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1, 12, 0, 0))
}

const ukDateHeadingFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: UK_TIME_ZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})

const ukShortDateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: UK_TIME_ZONE,
  day: 'numeric',
  month: 'short',
})

const ukDateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: UK_TIME_ZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZoneName: 'short',
})

const ukTimeWithZoneFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: UK_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZoneName: 'short',
})

const ukUpdatedFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: UK_TIME_ZONE,
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZoneName: 'short',
})

const ukIsoDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: UK_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export function formatUkCalendarDate(isoDate: string): string {
  return ukDateHeadingFormatter.format(parseIsoDateToUtcNoon(isoDate))
}

export function formatUkShortCalendarDate(isoDate: string): string {
  return ukShortDateFormatter.format(parseIsoDateToUtcNoon(isoDate))
}

export function getRelativeDayLabel(index: number): string {
  if (index === 0) return 'Today'
  if (index === 1) return 'Tomorrow'
  if (index === 2) return 'Day after tomorrow'
  return `Day ${index + 1}`
}

export function formatUkDateTime(isoUtc: string): string {
  return ukDateTimeFormatter.format(new Date(isoUtc))
}

export function formatUkTimeWithZone(isoUtc: string): string {
  return ukTimeWithZoneFormatter.format(new Date(isoUtc))
}

export function formatUkDateFromInstant(isoUtc: string): string {
  return ukDateHeadingFormatter.format(new Date(isoUtc))
}

export function formatUkUpdatedAt(isoUtc: string): string {
  return ukUpdatedFormatter.format(new Date(isoUtc))
}

export function getUkIsoDateFromInstant(isoUtc: string): string {
  return ukIsoDateFormatter.format(new Date(isoUtc))
}

export function crossesUkMidnight(startIsoUtc: string, endIsoUtc: string): boolean {
  return getUkIsoDateFromInstant(startIsoUtc) !== getUkIsoDateFromInstant(endIsoUtc)
}

export function formatPercent(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return 'N/A'
  }
  return `${value.toFixed(digits)}%`
}

export interface UkWallClockOption {
  utcIso: string
  offset: '+00:00' | '+01:00'
  zoneAbbr: 'GMT' | 'BST'
  label: string
}

export type UkWallClockResolution =
  | { kind: 'invalid' }
  | { kind: 'nonexistent'; message: string }
  | { kind: 'exact'; option: UkWallClockOption }
  | { kind: 'ambiguous'; options: [UkWallClockOption, UkWallClockOption] }

/**
 * Resolves a UK wall-clock date (YYYY-MM-DD) and time (HH:mm) in Europe/London.
 * Rejects nonexistent spring-forward DST times and returns both UTC instants
 * for ambiguous autumn fall-back times so the user can choose explicitly.
 */
export function resolveUkWallClock(dateStr: string, timeStr: string): UkWallClockResolution {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr)
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(timeStr)
  if (!dateMatch || !timeMatch) return { kind: 'invalid' }

  const year = Number(dateMatch[1])
  const month = Number(dateMatch[2])
  const day = Number(dateMatch[3])
  const hour = Number(timeMatch[1])
  const minute = Number(timeMatch[2])

  const matchesWallClock = (dt: DateTime) =>
    dt.isValid &&
    dt.year === year &&
    dt.month === month &&
    dt.day === day &&
    dt.hour === hour &&
    dt.minute === minute

  const candidates: UkWallClockOption[] = []
  const offsets: Array<{ offset: '+01:00' | '+00:00'; zoneAbbr: 'BST' | 'GMT' }> = [
    { offset: '+01:00', zoneAbbr: 'BST' },
    { offset: '+00:00', zoneAbbr: 'GMT' },
  ]

  for (const { offset, zoneAbbr } of offsets) {
    const dt = DateTime.fromISO(`${dateStr}T${timeStr}:00${offset}`, { zone: UK_TIME_ZONE })
    if (matchesWallClock(dt)) {
      const utcIso = dt.toUTC().toISO({ suppressMilliseconds: true })
      if (utcIso) {
        candidates.push({
          utcIso,
          offset,
          zoneAbbr,
          label: `${timeStr} ${zoneAbbr} (UTC${offset})`,
        })
      }
    }
  }

  if (candidates.length === 0) {
    // Check if the calendar date itself is invalid (e.g. Feb 30) vs a DST spring-forward gap.
    const dateOnly = DateTime.fromObject({ year, month, day }, { zone: UK_TIME_ZONE })
    if (!dateOnly.isValid || hour > 23 || minute > 59) {
      return { kind: 'invalid' }
    }
    return {
      kind: 'nonexistent',
      message: `${timeStr} on ${formatUkCalendarDate(dateStr)} does not exist in UK time due to the spring clock change (clocks move forward from 01:00 GMT to 02:00 BST).`,
    }
  }

  if (candidates.length === 2) {
    return {
      kind: 'ambiguous',
      options: [candidates[0], candidates[1]],
    }
  }

  return { kind: 'exact', option: candidates[0] }
}

export function addHoursUtc(startUtcIso: string, durationHours: number): string {
  const end = DateTime.fromISO(startUtcIso, { zone: 'utc' }).plus({ hours: durationHours })
  return end.toISO({ suppressMilliseconds: true }) ?? startUtcIso
}

export function utcInstantToUkFormFields(isoUtc: string): {
  date: string
  time: string
  utcIso: string
} | null {
  const dt = DateTime.fromISO(isoUtc, { zone: 'utc' })
  if (!dt.isValid) return null
  const london = dt.setZone(UK_TIME_ZONE)
  const utcIso = dt.toISO({ suppressMilliseconds: true })
  if (!utcIso) return null
  return {
    date: london.toFormat('yyyy-MM-dd'),
    time: london.toFormat('HH:mm'),
    utcIso,
  }
}

export function getDefaultUkBookingStart(nowMs: number = Date.now()): {
  date: string
  time: string
  utcIso: string
} {
  const nowLondon = DateTime.fromMillis(nowMs, { zone: UK_TIME_ZONE })
  // Round up to the next half-hour slot with a small buffer so the default start is always in the future.
  const minutesPastHalf = nowLondon.minute % 30
  const addMinutes = minutesPastHalf === 0 ? 30 : 30 - minutesPastHalf
  const rounded = nowLondon
    .plus({ minutes: addMinutes })
    .set({ second: 0, millisecond: 0 })
  return {
    date: rounded.toFormat('yyyy-MM-dd'),
    time: rounded.toFormat('HH:mm'),
    utcIso: rounded.toUTC().toISO({ suppressMilliseconds: true }) ?? new Date(nowMs).toISOString(),
  }
}
