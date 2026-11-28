import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui'
import type { DailyEnergyMix } from '../../lib/api'
import { getFuelMeta } from '../../lib/fuels'
import {
  formatPercent,
  formatUkCalendarDate,
  formatUkShortCalendarDate,
  getRelativeDayLabel,
} from '../../lib/ukTime'

interface DailyComparisonChartProps {
  days: DailyEnergyMix[]
  orderedFuelKeys: string[]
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
          <ul className="space-y-1">
            {orderedFuelKeys.map((key) => {
              const meta = getFuelMeta(key)
              const raw = day.generationMix?.[key]
              return (
                <li
                  key={key}
                  className="flex items-center justify-between gap-4 text-ink-muted tabular-nums"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: meta.color }}
                    />
                    {meta.label}
                  </span>
                  <span className="font-medium text-ink">{formatPercent(raw)}</span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}

export function DailyComparisonChart({ days, orderedFuelKeys }: DailyComparisonChartProps) {
  const chartData: ChartRow[] = days.map((day, index) => {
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
  })

  const maxStackTotal = days.reduce((max, day) => {
    if (!day.generationMix) return max
    const sum = Object.values(day.generationMix).reduce<number>(
      (acc, val) => acc + (typeof val === 'number' ? val : 0),
      0,
    )
    return Math.max(max, sum)
  }, 100)

  const yAxisMax = Math.max(100, Math.ceil(maxStackTotal / 5) * 5)
  const cleanFuels = orderedFuelKeys.filter((k) => getFuelMeta(k).isClean)
  const otherFuels = orderedFuelKeys.filter((k) => !getFuelMeta(k).isClean)

  return (
    <Card>
      <CardHeader className="border-b border-border/70">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <CardTitle>3-Day Generation Mix Breakdown</CardTitle>
            <CardDescription>
              Unnormalized average share per fuel source across available 30-minute intervals.
              Clean sources sit at the bottom of each bar for quick visual comparison.
            </CardDescription>
          </div>
          <p className="text-xs text-ink-subtle">
            Totals may vary slightly around 100% due to NESO rounding.
          </p>
        </div>
      </CardHeader>

      <CardContent className="space-y-6 pt-6">
        <div
          className="h-80 w-full"
          role="img"
          aria-label="Stacked bar chart comparing the average UK electricity generation mix across today, tomorrow, and the day after tomorrow. Detailed numeric values are provided in the table below."
        >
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
                    radius={isTop ? [6, 6, 0, 0] : [0, 0, 0, 0]}
                    isAnimationActive={false}
                  />
                )
              })}
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="grid gap-3 rounded-xl border border-border/80 bg-canvas/60 p-3.5 text-xs sm:grid-cols-2">
          <div>
            <p className="mb-2 font-semibold tracking-wide text-emerald-ink uppercase">
              Clean energy sources
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {cleanFuels.map((key) => {
                const meta = getFuelMeta(key)
                return (
                  <span key={key} className="inline-flex items-center gap-1.5 text-ink">
                    <span
                      className="h-2.5 w-2.5 rounded-xs"
                      style={{ backgroundColor: meta.color }}
                      aria-hidden="true"
                    />
                    {meta.label}
                  </span>
                )
              })}
            </div>
          </div>

          <div>
            <p className="mb-2 font-semibold tracking-wide text-ink-subtle uppercase">
              Other generation
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {otherFuels.map((key) => {
                const meta = getFuelMeta(key)
                return (
                  <span key={key} className="inline-flex items-center gap-1.5 text-ink-muted">
                    <span
                      className="h-2.5 w-2.5 rounded-xs"
                      style={{ backgroundColor: meta.color }}
                      aria-hidden="true"
                    />
                    {meta.label}
                  </span>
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
                return (
                  <tr key={key} className="hover:bg-canvas/50">
                    <th scope="row" className="px-4 py-2.5 font-medium text-ink">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: meta.color }}
                          aria-hidden="true"
                        />
                        <span>{meta.label}</span>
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
                          className="px-4 py-2.5 text-right font-medium text-ink-muted tabular-nums"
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
      </CardContent>
    </Card>
  )
}
