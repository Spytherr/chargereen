import { X } from 'lucide-react'
import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui'
import type { DailyEnergyMix } from '../../lib/api'
import { cn } from '../../lib/cn'
import { getFuelMeta, getTopCleanSources } from '../../lib/fuels'
import {
  formatPercent,
  formatUkCalendarDate,
  formatUkShortCalendarDate,
  getRelativeDayLabel,
} from '../../lib/ukTime'
import { useIsCompactChart, useIsMobileViewport } from '../../lib/useMediaQuery'

const FUEL_BAR_CLASS_PREFIX = 'fuel-bar-'
const ActiveFuelContext = createContext<string | null>(null)

function extractFuelFromTarget(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null
  const barLayer = target.closest('.recharts-bar')
  if (!barLayer) return null
  for (const token of barLayer.classList) {
    if (token.startsWith(FUEL_BAR_CLASS_PREFIX)) {
      return token.slice(FUEL_BAR_CLASS_PREFIX.length)
    }
  }
  return null
}

function parseTooltipIndex(index: unknown): number | null {
  if (typeof index === 'number' && Number.isInteger(index) && index >= 0) return index
  if (typeof index === 'string' && index.trim() !== '') {
    const parsed = Number(index)
    if (Number.isInteger(parsed) && parsed >= 0) return parsed
  }
  return null
}

interface DailyComparisonChartProps {
  days: DailyEnergyMix[]
  orderedFuelKeys: string[]
  activeFuel?: string | null
  onHoverFuel?: (fuelKey: string | null) => void
  onToggleFuel?: (fuelKey: string) => void
}

interface ChartRow {
  label: string
  shortLabel: string
  fullDate: string
  day: DailyEnergyMix
  [fuelKey: string]: string | number | DailyEnergyMix | undefined
}

interface CustomTooltipProps {
  active?: boolean
  payload?: Array<{ payload: ChartRow }>
  orderedFuelKeys: string[]
}

function MixTooltip({ active, payload, orderedFuelKeys }: CustomTooltipProps) {
  const activeFuel = useContext(ActiveFuelContext)
  const row = payload?.[0]?.payload
  if (!active || !row) return null
  const { day } = row

  return (
    <div className="min-w-52 max-w-[264px] rounded-xl border border-border-strong bg-surface p-3 text-xs shadow-lg">
      <div className="flex items-center justify-between gap-3 border-b border-border pb-1.5">
        <div className="min-w-0">
          <p className="truncate font-bold text-ink">{row.label}</p>
          <p className="text-ink-subtle">{row.fullDate}</p>
        </div>
        <span className="shrink-0 font-semibold text-ink-muted tabular-nums">
          {day.availableSlots}/{day.expectedSlots} slots
        </span>
      </div>

      {day.status === 'unavailable' || !day.generationMix ? (
        <p className="pt-2 text-ink-subtle">No generation forecast data available.</p>
      ) : (
        <div className="mt-2 space-y-1.5">
          <div className="flex items-center justify-between rounded-lg bg-emerald-soft/70 px-2.5 py-1 font-semibold text-emerald-ink tabular-nums">
            <span>Clean energy total</span>
            <span>{formatPercent(day.cleanEnergyPercentage)}</span>
          </div>
          <ul className="space-y-0.5">
            {orderedFuelKeys.map((key) => {
              const meta = getFuelMeta(key)
              const raw = day.generationMix?.[key]
              const isHighlighted = activeFuel === key
              const isDimmed = activeFuel !== null && !isHighlighted
              return (
                <li
                  key={key}
                  className={cn(
                    'flex items-center justify-between gap-4 rounded-md px-2 py-0.5 tabular-nums transition-all duration-150',
                    isHighlighted ? 'bg-surface-subtle font-semibold text-ink' : 'text-ink-muted',
                    isDimmed && 'opacity-40',
                  )}
                  style={
                    isHighlighted
                      ? { boxShadow: `inset 2.5px 0 0 ${meta.color}` }
                      : undefined
                  }
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full transition-transform duration-150"
                      style={{
                        backgroundColor: meta.color,
                        transform: isHighlighted ? 'scale(1.25)' : undefined,
                      }}
                    />
                    {meta.label}
                  </span>
                  <span className={cn(isHighlighted ? 'font-bold text-ink' : 'font-medium text-ink')}>
                    {formatPercent(raw)}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}

interface StackedMixBarChartProps {
  chartData: ChartRow[]
  orderedFuelKeys: string[]
  topRoundedFuelKey: string | null
  yAxisMax: number
  isMobileViewport: boolean
  isCompactChart: boolean
  onSelectDayIndex?: (index: number) => void
}

/**
 * Memoized Recharts BarChart so hovering fuel labels or bar segments never triggers
 * a Recharts re-render — keeping tooltips reliable and CSS opacity fades silky smooth.
 */
const StackedMixBarChart = memo(function StackedMixBarChart({
  chartData,
  orderedFuelKeys,
  topRoundedFuelKey,
  yAxisMax,
  isMobileViewport,
  isCompactChart,
  onSelectDayIndex,
}: StackedMixBarChartProps) {
  return (
    <ResponsiveContainer
      width="100%"
      height="100%"
      minWidth={0}
      minHeight={isMobileViewport ? 256 : 320}
      initialDimension={{ width: 640, height: isMobileViewport ? 256 : 320 }}
    >
      <BarChart
        data={chartData}
        accessibilityLayer={!isCompactChart}
        margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
        barCategoryGap={isMobileViewport ? '22%' : '26%'}
        onClick={(state) => {
          if (!isCompactChart || !onSelectDayIndex) return
          const index = parseTooltipIndex(state?.activeTooltipIndex)
          if (index !== null && index < chartData.length) {
            onSelectDayIndex(index)
          }
        }}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
        <XAxis
          dataKey={isMobileViewport ? 'shortLabel' : 'label'}
          interval={0}
          tick={{
            fill: 'var(--color-ink-muted)',
            fontSize: isMobileViewport ? 11 : 12,
            fontWeight: 600,
          }}
          axisLine={{ stroke: 'var(--color-border-strong)' }}
          tickLine={false}
        />
        <YAxis
          domain={[0, yAxisMax]}
          ticks={[0, 25, 50, 75, 100]}
          tickFormatter={(value: number) => `${Math.round(value)}%`}
          tick={{ fill: 'var(--color-ink-subtle)', fontSize: 12 }}
          axisLine={false}
          tickLine={false}
        />
        {!isCompactChart && (
          <Tooltip
            offset={{ x: 16, y: 12 }}
            wrapperStyle={{ pointerEvents: 'none', zIndex: 20 }}
            cursor={{ fill: 'var(--color-chart-hover)' }}
            content={<MixTooltip orderedFuelKeys={orderedFuelKeys} />}
          />
        )}
        {orderedFuelKeys.map((fuelKey) => {
          const meta = getFuelMeta(fuelKey)
          const isTop = fuelKey === topRoundedFuelKey
          return (
            <Bar
              key={fuelKey}
              dataKey={fuelKey}
              name={meta.label}
              stackId="mix"
              fill={meta.color}
              className={`${FUEL_BAR_CLASS_PREFIX}${fuelKey}`}
              radius={isTop ? [6, 6, 0, 0] : [0, 0, 0, 0]}
              isAnimationActive={false}
            />
          )
        })}
      </BarChart>
    </ResponsiveContainer>
  )
})

export function DailyComparisonChart({
  days,
  orderedFuelKeys,
  activeFuel = null,
  onHoverFuel,
  onToggleFuel,
}: DailyComparisonChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null)
  const isMobileViewport = useIsMobileViewport()
  const isCompactChart = useIsCompactChart()
  const [selectedDayIndex, setSelectedDayIndex] = useState<number | null>(null)

  const chartData = useMemo<ChartRow[]>(
    () =>
      days.map((day, index) => {
        const shortDate = formatUkShortCalendarDate(day.date)
        const shortLabel =
          index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : shortDate
        const row: ChartRow = {
          label: `${getRelativeDayLabel(index)} (${shortDate})`,
          shortLabel,
          fullDate: formatUkCalendarDate(day.date),
          day,
        }
        if (day.generationMix) {
          for (const fuel of orderedFuelKeys) {
            const value = day.generationMix[fuel]
            if (typeof value === 'number') {
              row[fuel] = Number(value.toFixed(2))
            }
          }
        }
        return row
      }),
    [days, orderedFuelKeys],
  )

  const topRoundedFuelKey = useMemo(() => {
    for (let i = orderedFuelKeys.length - 1; i >= 0; i -= 1) {
      const key = orderedFuelKeys[i]
      if (days.some((day) => (day.generationMix?.[key] ?? 0) > 0)) {
        return key
      }
    }
    return orderedFuelKeys[orderedFuelKeys.length - 1] ?? null
  }, [days, orderedFuelKeys])

  const yAxisMax = useMemo(() => {
    const maxStackTotal = days.reduce((max, day) => {
      if (!day.generationMix) return max
      const sum = Object.values(day.generationMix).reduce<number>(
        (acc, val) => acc + (typeof val === 'number' ? val : 0),
        0,
      )
      return Math.max(max, sum)
    }, 100)
    return Math.max(100, Math.ceil(maxStackTotal / 5) * 5)
  }, [days])

  // Apply CSS highlight/dim classes directly to Recharts SVG bar layers so
  // transitions animate smoothly without re-rendering the chart or breaking tooltips.
  useEffect(() => {
    const container = chartContainerRef.current
    if (!container) return
    const barLayers = container.querySelectorAll<SVGGElement>('.recharts-bar')
    barLayers.forEach((layer) => {
      const isMatch =
        activeFuel !== null && layer.classList.contains(`${FUEL_BAR_CLASS_PREFIX}${activeFuel}`)
      layer.classList.toggle('is-fuel-active', isMatch)
      layer.classList.toggle('is-fuel-dimmed', activeFuel !== null && !isMatch)
    })
  }, [activeFuel, chartData, orderedFuelKeys])

  const handleSelectDayIndex = useCallback((index: number) => {
    setSelectedDayIndex((prev) => (prev === index ? null : index))
  }, [])

  function handleChartPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'touch' || isCompactChart) return
    const nextFuel = extractFuelFromTarget(event.target)
    if (nextFuel !== activeFuel) {
      onHoverFuel?.(nextFuel)
    }
  }

  function handleChartPointerLeave(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'touch' || isCompactChart) return
    if (activeFuel !== null) {
      onHoverFuel?.(null)
    }
  }

  const activeSelectedRow =
    isCompactChart && selectedDayIndex !== null ? chartData[selectedDayIndex] ?? null : null
  const activeSelectedTopClean = useMemo(
    () => (activeSelectedRow?.day.generationMix ? getTopCleanSources(activeSelectedRow.day.generationMix, 3) : []),
    [activeSelectedRow],
  )
  const activeFuelMeta = activeFuel ? getFuelMeta(activeFuel) : null

  return (
    <Card>
      <CardHeader className="border-b border-border/70">
        <CardTitle>Generation Mix by Day</CardTitle>
        <CardDescription>
          Average share per fuel source across available 30-minute intervals, with clean sources
          stacked at the base.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5 sm:space-y-6">
        {isCompactChart && (
          <div
            aria-live="polite"
            className="rounded-xl border border-border bg-canvas/75 px-3.5 py-2.5 text-xs"
          >
            {activeSelectedRow ? (
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-ink">{activeSelectedRow.label}</p>
                    <p className="text-ink-subtle tabular-nums">
                      {activeSelectedRow.fullDate} · {activeSelectedRow.day.availableSlots}/
                      {activeSelectedRow.day.expectedSlots} slots
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="rounded-lg bg-emerald-soft px-2 py-1 font-bold text-emerald-ink tabular-nums">
                      {formatPercent(activeSelectedRow.day.cleanEnergyPercentage)} clean
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedDayIndex(null)}
                      aria-label="Clear selected day"
                      className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-border bg-surface text-ink-muted hover:text-ink"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {activeSelectedRow.day.status === 'unavailable' ||
                !activeSelectedRow.day.generationMix ? (
                  <p className="text-ink-subtle">No generation forecast data available.</p>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeFuelMeta && (
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-border-strong bg-surface px-2 py-0.5 font-semibold text-ink tabular-nums">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: activeFuelMeta.color }}
                          aria-hidden="true"
                        />
                        {activeFuelMeta.label}:{' '}
                        {formatPercent(activeSelectedRow.day.generationMix[activeFuelMeta.key])}
                      </span>
                    )}
                    {activeSelectedTopClean
                      .filter(({ meta }) => meta.key !== activeFuelMeta?.key)
                      .map(({ meta, value }) => (
                        <span
                          key={meta.key}
                          className="inline-flex items-center gap-1.5 rounded-md bg-surface px-2 py-0.5 text-ink-muted tabular-nums"
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: meta.color }}
                            aria-hidden="true"
                          />
                          {meta.label} <strong className="font-semibold text-ink">{formatPercent(value)}</strong>
                        </span>
                      ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 text-ink-subtle">
                <span>Tap a bar to inspect a day, or tap a fuel row below to highlight it.</span>
                {activeFuelMeta && (
                  <button
                    type="button"
                    onClick={() => onToggleFuel?.(activeFuelMeta.key)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-2 py-1 font-semibold text-ink"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: activeFuelMeta.color }}
                      aria-hidden="true"
                    />
                    {activeFuelMeta.label}
                    <X className="h-3 w-3 text-ink-subtle" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <figure
          aria-label="Stacked bar chart comparing the average UK electricity generation mix across today, tomorrow, and the day after tomorrow. Detailed numeric values are provided in the table below."
          className="m-0"
        >
          <div
            ref={chartContainerRef}
            onPointerMove={handleChartPointerMove}
            onPointerLeave={handleChartPointerLeave}
            className="daily-mix-chart h-64 w-full sm:h-80"
          >
            <ActiveFuelContext.Provider value={activeFuel}>
              <StackedMixBarChart
                chartData={chartData}
                orderedFuelKeys={orderedFuelKeys}
                topRoundedFuelKey={topRoundedFuelKey}
                yAxisMax={yAxisMax}
                isMobileViewport={isMobileViewport}
                isCompactChart={isCompactChart}
                onSelectDayIndex={handleSelectDayIndex}
              />
            </ActiveFuelContext.Provider>
          </div>
        </figure>

        <div className="overflow-x-auto rounded-xl border border-border/80">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">
              Exact average share of each electricity generation source by UK calendar day
            </caption>
            <thead>
              <tr className="border-b border-border bg-surface-subtle text-xs font-semibold text-ink-muted">
                <th
                  scope="col"
                  className="sticky left-0 z-10 bg-surface-subtle px-3 py-3 sm:px-4"
                >
                  Energy source
                </th>
                {days.map((day, index) => {
                  const isSelectedDay = isCompactChart && selectedDayIndex === index
                  return (
                    <th
                      scope="col"
                      key={day.date}
                      className={cn(
                        'px-3 py-3 text-right whitespace-nowrap sm:px-4',
                        isSelectedDay && 'bg-emerald-soft/65',
                      )}
                    >
                      <span className="block text-ink">{getRelativeDayLabel(index)}</span>
                      <span className="font-normal text-ink-subtle">
                        {formatUkShortCalendarDate(day.date)}
                      </span>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {orderedFuelKeys.map((key) => {
                const meta = getFuelMeta(key)
                const isHighlighted = activeFuel === key
                const isDimmed = activeFuel !== null && !isHighlighted
                return (
                  <tr
                    key={key}
                    onPointerEnter={(e) => {
                      if (e.pointerType !== 'touch') onHoverFuel?.(key)
                    }}
                    onPointerLeave={(e) => {
                      if (e.pointerType !== 'touch') onHoverFuel?.(null)
                    }}
                    onClick={() => onToggleFuel?.(key)}
                    className={cn(
                      'cursor-pointer transition-all duration-200',
                      isHighlighted ? 'bg-surface-subtle' : 'bg-surface hover:bg-canvas/50',
                      isDimmed && 'opacity-45',
                    )}
                  >
                    <th
                      scope="row"
                      className={cn(
                        'sticky left-0 z-10 px-3 py-2.5 font-medium text-ink whitespace-nowrap sm:px-4',
                        isHighlighted ? 'bg-surface-subtle' : 'bg-surface',
                      )}
                    >
                      <button
                        type="button"
                        aria-pressed={isHighlighted}
                        onClick={(e) => {
                          e.stopPropagation()
                          onToggleFuel?.(key)
                        }}
                        className="inline-flex cursor-pointer items-center gap-2 text-left"
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full transition-transform duration-200"
                          style={{
                            backgroundColor: meta.color,
                            transform: isHighlighted ? 'scale(1.25)' : undefined,
                          }}
                          aria-hidden="true"
                        />
                        <span className={isHighlighted ? 'font-semibold' : undefined}>
                          {meta.label}
                        </span>
                        {meta.isClean && (
                          <span className="rounded bg-emerald-soft px-1.5 py-0.5 text-[10px] font-semibold text-emerald-ink">
                            Clean
                          </span>
                        )}
                      </button>
                    </th>
                    {days.map((day, index) => {
                      const share = day.generationMix?.[key] ?? null
                      const isSelectedDay = isCompactChart && selectedDayIndex === index
                      return (
                        <td
                          key={day.date}
                          className={cn(
                            'px-3 py-2.5 text-right font-medium whitespace-nowrap tabular-nums sm:px-4',
                            isHighlighted ? 'font-semibold text-ink' : 'text-ink-muted',
                            isSelectedDay && 'bg-emerald-soft/35',
                          )}
                        >
                          {formatPercent(share)}
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-border bg-emerald-soft font-bold text-emerald-ink">
                <th
                  scope="row"
                  className="sticky left-0 z-10 bg-emerald-soft px-3 py-3 whitespace-nowrap sm:px-4"
                >
                  Total clean energy
                </th>
                {days.map((day) => (
                  <td
                    key={day.date}
                    className="px-3 py-3 text-right whitespace-nowrap tabular-nums sm:px-4"
                  >
                    {formatPercent(day.cleanEnergyPercentage)}
                  </td>
                ))}
              </tr>
              <tr className="border-t border-border/70 bg-surface-subtle text-xs text-ink-subtle">
                <th
                  scope="row"
                  className="sticky left-0 z-10 bg-surface-subtle px-3 py-2.5 font-medium whitespace-nowrap sm:px-4"
                >
                  Available intervals
                </th>
                {days.map((day) => (
                  <td
                    key={day.date}
                    className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums sm:px-4"
                  >
                    {day.availableSlots} / {day.expectedSlots} ({day.status})
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>

        <p className="text-xs text-ink-subtle">
          Values reflect unnormalized provider averages; totals may vary slightly around 100% due
          to NESO rounding.
        </p>
      </CardContent>
    </Card>
  )
}
