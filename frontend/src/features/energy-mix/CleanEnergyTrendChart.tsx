import type { UseQueryResult } from '@tanstack/react-query'
import { RotateCcw } from 'lucide-react'
import { DateTime } from 'luxon'
import { useMemo, useState } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  AlertBanner,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
} from '../../components/ui'
import {
  type EnergyForecastResponse,
  type EnergyForecastSlot,
  getErrorMessage,
} from '../../lib/api'
import { getTopCleanSources } from '../../lib/fuels'
import {
  formatPercent,
  formatUkDateFromInstant,
  formatUkShortCalendarDate,
  formatUkTimeWithZone,
  getUkIsoDateFromInstant,
  UK_TIME_ZONE,
} from '../../lib/ukTime'
import { useIsCompactChart, useIsMobileViewport } from '../../lib/useMediaQuery'
import { useEnergyForecast } from './useEnergyForecast'

const THIRTY_MINUTES_MS = 30 * 60 * 1000

interface TimelinePoint {
  from: string
  to: string
  tickLabel: string
  ukTime: string
  dayKey: string
  cleanEnergyPercentage: number | null
  slot: EnergyForecastSlot | null
}

function buildTimeline(
  fromIso: string,
  toIso: string,
  slots: EnergyForecastSlot[],
): { points: TimelinePoint[]; midnightMarks: Array<{ from: string; label: string }> } {
  const byStartMs = new Map<number, EnergyForecastSlot>()
  for (const slot of slots) {
    byStartMs.set(Date.parse(slot.from), slot)
  }

  const startMs = Date.parse(fromIso)
  const endMs = Date.parse(toIso)
  const points: TimelinePoint[] = []
  const midnightMarks: Array<{ from: string; label: string }> = []
  let previousDayKey: string | null = null

  for (let ms = startMs; ms < endMs; ms += THIRTY_MINUTES_MS) {
    const slot = byStartMs.get(ms) ?? null
    const isoFrom = slot?.from ?? new Date(ms).toISOString()
    const isoTo = slot?.to ?? new Date(ms + THIRTY_MINUTES_MS).toISOString()
    const dayKey = getUkIsoDateFromInstant(isoFrom)

    if (previousDayKey !== null && dayKey !== previousDayKey) {
      midnightMarks.push({ from: isoFrom, label: formatUkShortCalendarDate(dayKey) })
    }
    previousDayKey = dayKey

    const timePart = DateTime.fromISO(isoFrom, { zone: UK_TIME_ZONE }).toFormat('HH:mm')
    points.push({
      from: isoFrom,
      to: isoTo,
      tickLabel:
        timePart === '00:00' ? formatUkShortCalendarDate(dayKey) : timePart,
      ukTime: timePart,
      dayKey,
      cleanEnergyPercentage: slot ? Number(slot.cleanEnergyPercentage.toFixed(1)) : null,
      slot,
    })
  }

  return { points, midnightMarks }
}

function parseTooltipIndex(index: unknown): number | null {
  if (typeof index === 'number' && Number.isInteger(index) && index >= 0) return index
  if (typeof index === 'string' && index.trim() !== '') {
    const parsed = Number(index)
    if (Number.isInteger(parsed) && parsed >= 0) return parsed
  }
  return null
}

function TrendTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: Array<{ payload: TimelinePoint }>
}) {
  const point = payload?.[0]?.payload
  if (!active || !point) return null

  const topClean = point.slot ? getTopCleanSources(point.slot.generationMix, 3) : []

  return (
    <div className="min-w-52 rounded-xl border border-border-strong bg-surface p-3.5 text-xs shadow-lg">
      <p className="font-bold text-ink">{formatUkDateFromInstant(point.from)}</p>
      <p className="mt-0.5 text-ink-subtle tabular-nums">
        {formatUkTimeWithZone(point.from)} → {formatUkTimeWithZone(point.to)}
      </p>

      {point.cleanEnergyPercentage === null ? (
        <p className="mt-2.5 text-ink-subtle">No forecast interval published.</p>
      ) : (
        <div className="mt-2.5 space-y-2">
          <div className="flex items-center justify-between rounded-lg bg-emerald-soft/75 px-2.5 py-1.5 font-semibold text-emerald-ink tabular-nums">
            <span>Clean energy</span>
            <span>{formatPercent(point.cleanEnergyPercentage)}</span>
          </div>
          {topClean.length > 0 && (
            <ul className="space-y-1">
              {topClean.map(({ meta, value }) => (
                <li
                  key={meta.key}
                  className="flex items-center justify-between gap-3 text-ink-muted tabular-nums"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: meta.color }}
                    />
                    {meta.label}
                  </span>
                  <span className="font-medium text-ink">{formatPercent(value)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

export function CleanEnergyTrendChart({
  query,
}: {
  query?: UseQueryResult<EnergyForecastResponse>
} = {}) {
  const internalQuery = useEnergyForecast({ enabled: !query })
  const { data, isPending, isError, error, refetch } = query ?? internalQuery
  const isMobileViewport = useIsMobileViewport()
  const isCompactChart = useIsCompactChart()
  const [selectedFrom, setSelectedFrom] = useState<string | null>(null)

  const timeline = useMemo(
    () => (data ? buildTimeline(data.from, data.to, data.slots) : null),
    [data],
  )
  const tickLabelsByFrom = useMemo(() => {
    const map = new Map<string, string>()
    if (timeline) {
      for (const point of timeline.points) {
        map.set(point.from, point.tickLabel)
      }
    }
    return map
  }, [timeline])

  const xTicks = useMemo(() => {
    if (!timeline) return []
    const allowedTimes = isMobileViewport
      ? new Set(['00:00', '12:00'])
      : new Set(['00:00', '06:00', '12:00', '18:00'])
    const ticks = timeline.points
      .filter((point) => allowedTimes.has(point.ukTime))
      .map((point) => point.from)
    return ticks.length > 0 ? ticks : undefined
  }, [timeline, isMobileViewport])

  if (isPending) {
    return (
      <Card className="p-6">
        <Skeleton className="h-6 w-64" />
        <Skeleton className="mt-4 h-64 w-full rounded-xl" />
      </Card>
    )
  }

  if (isError) {
    return (
      <AlertBanner
        variant="danger"
        title="Unable to load 30-minute clean energy trend"
        message={getErrorMessage(
          error,
          'The half-hourly generation forecast is temporarily unavailable.',
        )}
        onRetry={() => void refetch()}
      />
    )
  }

  if (!data || !timeline) return null

  const { points, midnightMarks } = timeline
  const peakSlot = data.slots.reduce<EnergyForecastSlot | null>(
    (best, slot) => (!best || slot.cleanEnergyPercentage > best.cleanEnergyPercentage ? slot : best),
    null,
  )
  const peakPoint = peakSlot
    ? points.find((point) => point.from === peakSlot.from) ?? null
    : null
  const selectedPoint = selectedFrom
    ? points.find((point) => point.from === selectedFrom) ?? null
    : null
  const dockedPoint = selectedPoint ?? peakPoint
  const dockedTopClean = dockedPoint?.slot
    ? getTopCleanSources(dockedPoint.slot.generationMix, 3)
    : []

  return (
    <Card>
      <CardHeader className="border-b border-border/70">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>30-Minute Clean Energy Trend</CardTitle>
            <CardDescription>
              Half-hourly UK clean energy share across the 3-day window. Gaps indicate unpublished
              intervals.
            </CardDescription>
          </div>
          <span className="text-xs font-medium text-ink-subtle tabular-nums">
            {data.availableSlots} / {data.expectedSlots} intervals
          </span>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {data.slots.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border-strong bg-canvas/60 p-6 text-center text-sm text-ink-muted">
            No half-hourly forecast intervals are currently available.
          </p>
        ) : (
          <>
            {isCompactChart && dockedPoint && (
              <div
                aria-live="polite"
                className="rounded-xl border border-border bg-canvas/75 px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold tracking-wide text-emerald-ink uppercase">
                        {selectedPoint ? 'Selected interval' : 'Peak half-hour'}
                      </span>
                      {!selectedPoint && (
                        <span className="text-ink-subtle">· Tap chart to inspect</span>
                      )}
                    </div>
                    <p className="mt-0.5 font-medium text-ink tabular-nums">
                      {formatUkDateFromInstant(dockedPoint.from)},{' '}
                      {formatUkTimeWithZone(dockedPoint.from)} →{' '}
                      {formatUkTimeWithZone(dockedPoint.to)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {dockedPoint.cleanEnergyPercentage !== null ? (
                      <span className="rounded-lg bg-emerald-soft px-2 py-1 font-bold text-emerald-ink tabular-nums">
                        {formatPercent(dockedPoint.cleanEnergyPercentage)}
                      </span>
                    ) : (
                      <span className="rounded-lg bg-surface-subtle px-2 py-1 font-medium text-ink-subtle">
                        No data
                      </span>
                    )}
                    {selectedPoint && (
                      <button
                        type="button"
                        onClick={() => setSelectedFrom(null)}
                        aria-label="Reset to peak interval"
                        title="Reset to peak interval"
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-border bg-surface text-ink-muted hover:text-ink"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                {dockedPoint.cleanEnergyPercentage === null ? (
                  <p className="mt-1.5 text-ink-subtle">No forecast interval published.</p>
                ) : (
                  dockedTopClean.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {dockedTopClean.map(({ meta, value }) => (
                        <span
                          key={meta.key}
                          className="inline-flex items-center gap-1.5 rounded-md bg-surface px-2 py-0.5 text-ink-muted tabular-nums"
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: meta.color }}
                            aria-hidden="true"
                          />
                          {meta.label}{' '}
                          <strong className="font-semibold text-ink">
                            {formatPercent(value)}
                          </strong>
                        </span>
                      ))}
                    </div>
                  )
                )}
              </div>
            )}

            <figure
              aria-label="Line chart of UK clean energy percentage in 30-minute intervals across three days."
              className="m-0"
            >
              <div className="h-56 w-full sm:h-64">
                <ResponsiveContainer
                  width="100%"
                  height="100%"
                  minWidth={0}
                  minHeight={isMobileViewport ? 224 : 256}
                  initialDimension={{ width: 640, height: isMobileViewport ? 224 : 256 }}
                >
                  <LineChart
                    data={points}
                    accessibilityLayer={!isCompactChart}
                    margin={{ top: 10, right: 12, left: -12, bottom: 4 }}
                    onClick={(state) => {
                      if (!isCompactChart) return
                      const label = state?.activeLabel
                      if (typeof label === 'string') {
                        setSelectedFrom((prev) => (prev === label ? null : label))
                        return
                      }
                      const idx = parseTooltipIndex(state?.activeTooltipIndex)
                      const tappedPoint = idx !== null ? points[idx] : undefined
                      if (tappedPoint) {
                        setSelectedFrom((prev) =>
                          prev === tappedPoint.from ? null : tappedPoint.from,
                        )
                      }
                    }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--color-border)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="from"
                      ticks={xTicks}
                      interval={xTicks ? 0 : 'preserveStartEnd'}
                      tickFormatter={(iso: string) => tickLabelsByFrom.get(iso) ?? ''}
                      tick={{ fill: 'var(--color-ink-subtle)', fontSize: 11 }}
                      axisLine={{ stroke: 'var(--color-border-strong)' }}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      ticks={[0, 25, 50, 75, 100]}
                      tickFormatter={(v: number) => `${Math.round(v)}%`}
                      tick={{ fill: 'var(--color-ink-subtle)', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    {!isCompactChart && (
                      <Tooltip
                        wrapperStyle={{ pointerEvents: 'none', zIndex: 20 }}
                        cursor={{
                          stroke: 'var(--color-border-strong)',
                          strokeWidth: 1.5,
                          strokeDasharray: '3 3',
                        }}
                        content={<TrendTooltip />}
                      />
                    )}
                    {midnightMarks.map((mark) => (
                      <ReferenceLine
                        key={mark.from}
                        x={mark.from}
                        stroke="var(--color-border-strong)"
                        strokeDasharray="4 4"
                        label={
                          isMobileViewport
                            ? undefined
                            : {
                                value: mark.label,
                                position: 'insideTopRight',
                                fill: 'var(--color-ink-subtle)',
                                fontSize: 11,
                              }
                        }
                      />
                    ))}
                    {isCompactChart && selectedPoint && (
                      <ReferenceLine
                        x={selectedPoint.from}
                        stroke="var(--color-emerald-brand)"
                        strokeWidth={1.5}
                      />
                    )}
                    <Line
                      type="monotone"
                      dataKey="cleanEnergyPercentage"
                      name="Clean energy"
                      stroke="var(--color-emerald-brand)"
                      strokeWidth={2.2}
                      dot={false}
                      activeDot={
                        isCompactChart
                          ? false
                          : { r: 4.5, fill: 'var(--color-emerald-brand)', strokeWidth: 0 }
                      }
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                    {isCompactChart &&
                      selectedPoint &&
                      selectedPoint.cleanEnergyPercentage !== null && (
                        <ReferenceDot
                          x={selectedPoint.from}
                          y={selectedPoint.cleanEnergyPercentage}
                          r={5}
                          fill="var(--color-emerald-brand)"
                          stroke="var(--color-surface)"
                          strokeWidth={2}
                        />
                      )}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </figure>

            {!isCompactChart && peakSlot && (
              <p className="text-xs text-ink-muted tabular-nums">
                Peak half-hour:{' '}
                <strong className="font-semibold text-ink">
                  {formatPercent(peakSlot.cleanEnergyPercentage)}
                </strong>{' '}
                ({formatUkDateFromInstant(peakSlot.from)}, {formatUkTimeWithZone(peakSlot.from)} →{' '}
                {formatUkTimeWithZone(peakSlot.to)}).
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
