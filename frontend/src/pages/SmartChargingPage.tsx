import { Info, Zap } from 'lucide-react'
import { useState } from 'react'
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui'
import { DurationSelector } from '../features/charging/DurationSelector'
import { OptimalWindowCard } from '../features/charging/OptimalWindowCard'
import { useOptimalCharging } from '../features/charging/useOptimalCharging'
import { CLEAN_FUEL_KEYS, getFuelMeta } from '../lib/fuels'

export function SmartChargingPage() {
  const [hours, setHours] = useState<number>(3)
  const { data, isPending, isFetching, isError, error, refetch } = useOptimalCharging(hours)

  return (
    <div className="space-y-6 sm:space-y-8">
      <section className="space-y-2">
        <Badge variant="emerald">
          <Zap className="h-3.5 w-3.5" aria-hidden="true" />
          Optimal Window Finder · Next 2 UK Days
        </Badge>
        <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          Smart Charging
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-ink-muted sm:text-base">
          Choose how long you want to charge your EV (1–6 whole hours) and find the continuous
          window across tomorrow and the day after tomorrow with the highest average clean energy
          share — including overnight stretches across midnight.
        </p>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[340px_1fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Charging duration</CardTitle>
              <CardDescription>
                Each hour combines two consecutive 30-minute GB generation forecast intervals.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <DurationSelector value={hours} onChange={setHours} />
            </CardContent>
          </Card>

          <Card className="bg-surface-subtle/50">
            <CardContent className="space-y-3 pt-5 text-xs leading-relaxed text-ink-muted">
              <div className="flex items-center gap-2 font-semibold text-ink">
                <Info className="h-4 w-4 text-emerald-brand" aria-hidden="true" />
                How recommendations are calculated
              </div>
              <ul className="list-disc space-y-1.5 pl-4">
                <li>
                  Analyses tomorrow and the day after tomorrow in <strong>Europe/London</strong>{' '}
                  time.
                </li>
                <li>
                  Requires continuous half-hour slots with no gaps; ties choose the earliest start.
                </li>
                <li>Clean share sums five sources:</li>
              </ul>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {CLEAN_FUEL_KEYS.map((key) => {
                  const meta = getFuelMeta(key)
                  return (
                    <span
                      key={key}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-medium text-ink"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: meta.color }}
                        aria-hidden="true"
                      />
                      {meta.label}
                    </span>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </div>

        <OptimalWindowCard
          hours={hours}
          data={data}
          isPending={isPending}
          isFetching={isFetching}
          isError={isError}
          error={error}
          onRetry={() => void refetch()}
          onSelectDuration={setHours}
        />
      </div>
    </div>
  )
}
