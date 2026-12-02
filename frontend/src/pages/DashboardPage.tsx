import { AlertTriangle, ArrowRight, Clock, Info } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertBanner, Badge, Card, Skeleton } from '../components/ui'
import { CleanEnergyTrendChart } from '../features/energy-mix/CleanEnergyTrendChart'
import { DailyComparisonChart } from '../features/energy-mix/DailyComparisonChart'
import { DayMixCard } from '../features/energy-mix/DayMixCard'
import { useDailyEnergy } from '../features/energy-mix/useDailyEnergy'
import { useEnergyForecast } from '../features/energy-mix/useEnergyForecast'
import { getErrorMessage } from '../lib/api'
import { summarizeDailyComparison } from '../lib/fuels'
import { formatUkUpdatedAt } from '../lib/ukTime'

export function DashboardPage() {
  const { data, isPending, isError, error, refetch } = useDailyEnergy()
  const forecastQuery = useEnergyForecast()
  const [hoveredFuel, setHoveredFuel] = useState<string | null>(null)
  const [pinnedFuel, setPinnedFuel] = useState<string | null>(null)
  const activeFuel = hoveredFuel ?? pinnedFuel
  const summary = useMemo(() => (data ? summarizeDailyComparison(data.days) : null), [data])

  function handleToggleFuel(fuelKey: string) {
    setPinnedFuel((prev) => {
      const next = prev === fuelKey ? null : fuelKey
      if (next === null) {
        setHoveredFuel(null)
      }
      return next
    })
  }

  return (
    <div className="space-y-6 sm:space-y-7">
      <section className="flex flex-col items-center gap-4 pt-1 text-center">
        <div className="space-y-1.5">
          <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            UK Energy Mix
          </h1>
          <p className="mx-auto max-w-2xl text-sm text-ink-muted sm:text-base">
            3-day GB clean electricity outlook (wind, solar, nuclear, hydro, and biomass) in UK
            time.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <Link
            to="/smart-charging"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-brand px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-brand-hover"
          >
            Find best charging window
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {isPending && (
        <div aria-busy="true" aria-live="polite" className="space-y-6">
          <div className="grid gap-4 md:grid-cols-3">
            {[0, 1, 2].map((index) => (
              <Card key={index} className="space-y-4 p-6">
                <div className="flex items-center justify-between">
                  <Skeleton className="h-5 w-28" />
                  <Skeleton className="h-5 w-20 rounded-full" />
                </div>
                <Skeleton className="h-12 w-32" />
                <Skeleton className="h-2.5 w-full rounded-full" />
                <Skeleton className="h-10 w-full" />
              </Card>
            ))}
          </div>
          <Card className="p-6">
            <Skeleton className="h-6 w-56 max-w-full" />
            <Skeleton className="mt-4 h-72 w-full rounded-xl" />
          </Card>
        </div>
      )}

      {isError && (
        <AlertBanner
          variant="danger"
          title="Unable to load UK energy mix"
          message={getErrorMessage(
            error,
            'The generation forecast could not be loaded right now. Please try again.',
          )}
          onRetry={() => void refetch()}
        />
      )}

      {data && summary && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2.5 text-ink-subtle">
              <p className="inline-flex items-center gap-1.5 tabular-nums">
                <Clock className="h-3.5 w-3.5 text-emerald-brand" aria-hidden="true" />
                Updated {formatUkUpdatedAt(data.fetchedAt)}
              </p>
              {data.isStale && (
                <Badge variant="amber">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  Showing cached forecast (stale)
                </Badge>
              )}
            </div>

            {summary.isPartialLeader && (
              <div
                role="status"
                className="inline-flex items-center gap-2 rounded-xl border border-amber-border/80 bg-amber-soft/75 px-3.5 py-1.5 text-xs leading-snug text-amber-ink sm:rounded-full"
              >
                <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <p>
                  Partial day leads published slots — labeled{' '}
                  <strong>Highest so far (partial)</strong> until complete.
                </p>
              </div>
            )}
          </div>

          <section aria-label="Three-day clean energy summary" className="grid gap-4 md:grid-cols-3">
            {data.days.map((day, index) => (
              <DayMixCard
                key={day.date}
                day={day}
                index={index}
                summary={summary}
                activeFuel={activeFuel}
                onHoverFuel={setHoveredFuel}
                onToggleFuel={handleToggleFuel}
              />
            ))}
          </section>

          <DailyComparisonChart
            days={data.days}
            orderedFuelKeys={summary.orderedFuelKeys}
            activeFuel={activeFuel}
            onHoverFuel={setHoveredFuel}
            onToggleFuel={handleToggleFuel}
          />
          <CleanEnergyTrendChart query={forecastQuery} />
        </div>
      )}
    </div>
  )
}
