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
