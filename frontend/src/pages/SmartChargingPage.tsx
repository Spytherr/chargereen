import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui'
import { DurationSelector } from '../features/charging/DurationSelector'
import { OptimalWindowCard } from '../features/charging/OptimalWindowCard'
import { useOptimalCharging } from '../features/charging/useOptimalCharging'
import { CLEAN_FUEL_KEYS, getFuelMeta } from '../lib/fuels'

export function SmartChargingPage() {
  const [hours, setHours] = useState<number>(3)
  const { data, isPending, isFetching, isError, error, refetch } = useOptimalCharging(hours)

  return (
    <div className="space-y-6 sm:space-y-7">
      <section className="space-y-1.5">
        <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          Smart Charging
        </h1>
        <p className="max-w-2xl text-sm text-ink-muted sm:text-base">
          Find the cleanest continuous 1–6 hour window across tomorrow and the day after tomorrow in
          UK time, including overnight stretches.
        </p>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[380px_1fr]">
        <Card>
          <CardHeader className="border-b border-border/70">
            <CardTitle>Charging duration</CardTitle>
            <CardDescription>
              Uses continuous 30-minute forecast intervals; ties pick the earliest start.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <DurationSelector value={hours} onChange={setHours} />

            <div className="border-t border-border/70 pt-4">
              <p className="text-[11px] font-semibold tracking-wide text-ink-subtle uppercase">
                Clean sources included
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {CLEAN_FUEL_KEYS.map((key) => {
                  const meta = getFuelMeta(key)
                  return (
                    <span
                      key={key}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-canvas/70 px-2.5 py-0.5 text-xs font-medium text-ink"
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
            </div>
          </CardContent>
        </Card>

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
