import {
  createContext,
  memo,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type MouseEvent,
} from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui'
import type { DailyEnergyMix } from '../../lib/api'
import { cn } from '../../lib/cn'
import { getFuelMeta } from '../../lib/fuels'
import {
  formatPercent,
  formatUkCalendarDate,
  formatUkShortCalendarDate,
  getRelativeDayLabel,
} from '../../lib/ukTime'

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

interface DailyComparisonChartProps {
  days: DailyEnergyMix[]
  orderedFuelKeys: string[]
  activeFuel?: string | null
  onHoverFuel?: (fuelKey: string | null) => void
}

interface ChartRow {
  label: string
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
    <div className="min-w-56 rounded-xl border border-border-strong bg-surface p-3.5 text-xs shadow-lg">
      <div className="flex items-center justify-between gap-4 border-b border-border pb-2">
        <div>
          <p className="font-bold text-ink">{row.label}</p>
          <p className="text-ink-subtle">{row.fullDate}</p>
        </div>
        <span className="font-semibold text-ink-muted tabular-nums">
          {day.availableSlots}/{day.expectedSlots} slots
        </span>
      </div>

      {day.status === 'unavailable' || !day.generationMix ? (
        <p className="pt-2.5 text-ink-subtle">No generation forecast data available.</p>
      ) : (
        <div className="mt-2.5 space-y-2">
          <div className="flex items-center justify-between rounded-lg bg-emerald-soft/70 px-2.5 py-1.5 font-semibold text-emerald-ink tabular-nums">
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
  yAxisMax: number
}

/**
 * Memoized Recharts BarChart so hovering fuel labels or bar segments never triggers
 * a Recharts re-render — keeping tooltips reliable and CSS opacity fades silky smooth.
 */
const StackedMixBarChart = memo(function StackedMixBarChart({
  chartData,
  orderedFuelKeys,
  yAxisMax,
}: StackedMixBarChartProps) {
  return (
    <ResponsiveContainer
      width="100%"
      height="100%"
      minWidth={0}
      minHeight={320}
      initialDimension={{ width: 640, height: 320 }}
    >
      <BarChart
        data={chartData}
        margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
        barCategoryGap="26%"
      >
        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fill: 'var(--color-ink-muted)', fontSize: 12, fontWeight: 600 }}
          axisLine={{ stroke: 'var(--color-border-strong)' }}
          tickLine={false}
        />
        <YAxis
          domain={[0, yAxisMax]}
          tickFormatter={(value: number) => `${value}%`}
          tick={{ fill: 'var(--color-ink-subtle)', fontSize: 12 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip
          cursor={{ fill: 'var(--color-chart-hover)' }}
          content={<MixTooltip orderedFuelKeys={orderedFuelKeys} />}
        />
        {orderedFuelKeys.map((fuelKey, idx) => {
          const meta = getFuelMeta(fuelKey)
          const isTop = idx === orderedFuelKeys.length - 1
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
}: DailyComparisonChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null)

  const chartData = useMemo<ChartRow[]>(
    () =>
      days.map((day, index) => {
        const row: ChartRow = {
          label: `${getRelativeDayLabel(index)} (${formatUkShortCalendarDate(day.date)})`,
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

  const cleanFuels = useMemo(
    () => orderedFuelKeys.filter((k) => getFuelMeta(k).isClean),
    [orderedFuelKeys],
  )
  const otherFuels = useMemo(
    () => orderedFuelKeys.filter((k) => !getFuelMeta(k).isClean),
    [orderedFuelKeys],
  )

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

  function handleChartMouseMove(event: MouseEvent<HTMLDivElement>) {
    const nextFuel = extractFuelFromTarget(event.target)
    if (nextFuel !== activeFuel) {
      onHoverFuel?.(nextFuel)
    }
  }

  function handleChartMouseLeave() {
    if (activeFuel !== null) {
      onHoverFuel?.(null)
    }
  }

  return (
    <Card>
      <CardHeader className="border-b border-border/70">
        <CardTitle>Generation Mix by Day</CardTitle>
        <CardDescription>
          Average share per fuel source across available 30-minute intervals, with clean sources
          stacked at the base.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        <div
          ref={chartContainerRef}
          onMouseMove={handleChartMouseMove}
          onMouseLeave={handleChartMouseLeave}
          className="daily-mix-chart h-80 w-full"
          role="img"
          aria-label="Stacked bar chart comparing the average UK electricity generation mix across today, tomorrow, and the day after tomorrow. Detailed numeric values are provided in the table below."
        >
          <ActiveFuelContext.Provider value={activeFuel}>
            <StackedMixBarChart
              chartData={chartData}
              orderedFuelKeys={orderedFuelKeys}
              yAxisMax={yAxisMax}
            />
          </ActiveFuelContext.Provider>
        </div>

        <div className="grid gap-3 rounded-xl border border-border/80 bg-canvas/60 p-3.5 text-xs sm:grid-cols-2">
          <div>
            <p className="mb-2 font-semibold tracking-wide text-emerald-ink uppercase">
              Clean energy sources
            </p>
            <div className="flex flex-wrap gap-1.5">
              {cleanFuels.map((key) => {
                const meta = getFuelMeta(key)
                const isHighlighted = activeFuel === key
                const isDimmed = activeFuel !== null && !isHighlighted
                return (
                  <button
                    key={key}
                    type="button"
                    onMouseEnter={() => onHoverFuel?.(key)}
                    onMouseLeave={() => onHoverFuel?.(null)}
                    onFocus={() => onHoverFuel?.(key)}
                    onBlur={() => onHoverFuel?.(null)}
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1 text-ink transition-all duration-200',
                      isHighlighted
                        ? 'bg-surface-subtle font-semibold'
                        : 'border-transparent hover:bg-surface-subtle/60',
                      isDimmed && 'opacity-35',
                    )}
                    style={
                      isHighlighted
                        ? { borderColor: meta.color, boxShadow: `0 0 0 1px ${meta.color}44` }
                        : undefined
                    }
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-xs"
                      style={{ backgroundColor: meta.color }}
                      aria-hidden="true"
                    />
                    {meta.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <p className="mb-2 font-semibold tracking-wide text-ink-subtle uppercase">
              Other generation
            </p>
            <div className="flex flex-wrap gap-1.5">
              {otherFuels.map((key) => {
                const meta = getFuelMeta(key)
                const isHighlighted = activeFuel === key
                const isDimmed = activeFuel !== null && !isHighlighted
                return (
                  <button
                    key={key}
                    type="button"
                    onMouseEnter={() => onHoverFuel?.(key)}
                    onMouseLeave={() => onHoverFuel?.(null)}
                    onFocus={() => onHoverFuel?.(key)}
                    onBlur={() => onHoverFuel?.(null)}
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1 transition-all duration-200',
                      isHighlighted
                        ? 'bg-surface-subtle font-semibold text-ink'
                        : 'border-transparent text-ink-muted hover:bg-surface-subtle/60 hover:text-ink',
                      isDimmed && 'opacity-35',
                    )}
                    style={
                      isHighlighted
                        ? { borderColor: meta.color, boxShadow: `0 0 0 1px ${meta.color}44` }
                        : undefined
                    }
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-xs"
                      style={{ backgroundColor: meta.color }}
                      aria-hidden="true"
                    />
                    {meta.label}
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-border/80">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">
              Exact average share of each electricity generation source by UK calendar day
            </caption>
            <thead>
              <tr className="border-b border-border bg-surface-subtle/70 text-xs font-semibold text-ink-muted">
                <th scope="col" className="px-4 py-3">
                  Energy source
                </th>
                {days.map((day, index) => (
                  <th scope="col" key={day.date} className="px-4 py-3 text-right">
                    <span className="block text-ink">{getRelativeDayLabel(index)}</span>
                    <span className="font-normal text-ink-subtle">
                      {formatUkShortCalendarDate(day.date)}
                    </span>
                  </th>
                ))}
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
                    onMouseEnter={() => onHoverFuel?.(key)}
                    onMouseLeave={() => onHoverFuel?.(null)}
                    className={cn(
                      'cursor-pointer transition-all duration-200',
                      isHighlighted ? 'bg-surface-subtle/85' : 'hover:bg-canvas/50',
                      isDimmed && 'opacity-45',
                    )}
                  >
                    <th scope="row" className="px-4 py-2.5 font-medium text-ink">
                      <span className="inline-flex items-center gap-2">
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
                      </span>
                    </th>
                    {days.map((day) => {
                      const share = day.generationMix?.[key] ?? null
                      return (
                        <td
                          key={day.date}
                          className={cn(
                            'px-4 py-2.5 text-right font-medium tabular-nums',
                            isHighlighted ? 'font-semibold text-ink' : 'text-ink-muted',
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
              <tr className="border-t-2 border-border bg-emerald-soft/45 font-bold text-emerald-ink">
                <th scope="row" className="px-4 py-3">
                  Total clean energy
                </th>
                {days.map((day) => (
                  <td key={day.date} className="px-4 py-3 text-right tabular-nums">
                    {formatPercent(day.cleanEnergyPercentage)}
                  </td>
                ))}
              </tr>
              <tr className="border-t border-border/70 bg-surface-subtle/40 text-xs text-ink-subtle">
                <th scope="row" className="px-4 py-2.5 font-medium">
                  Available intervals
                </th>
                {days.map((day) => (
                  <td key={day.date} className="px-4 py-2.5 text-right tabular-nums">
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
