import { AlertTriangle, ArrowRight, Clock, Info, Leaf, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AlertBanner, Badge, Button, Card, Skeleton } from '../components/ui'
import { DailyComparisonChart } from '../features/energy-mix/DailyComparisonChart'
import { DayMixCard } from '../features/energy-mix/DayMixCard'
import { useDailyEnergy } from '../features/energy-mix/useDailyEnergy'
import { getErrorMessage } from '../lib/api'
import { summarizeDailyComparison } from '../lib/fuels'
import { formatUkUpdatedAt } from '../lib/ukTime'

export function DashboardPage() {
  const { data, isPending, isFetching, isError, error, refetch } = useDailyEnergy()
  const summary = data ? summarizeDailyComparison(data.days) : null

  return (
    <div className="space-y-6 sm:space-y-8">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Badge variant="emerald">
            <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
            GB Grid · 3-Day Clean Energy Outlook
          </Badge>
          <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            UK Energy Mix
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-ink-muted sm:text-base">
            Daily average share of clean electricity (<strong className="font-semibold text-ink">wind, solar, nuclear, hydro, and biomass</strong>) across today, tomorrow, and the day after tomorrow in UK time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {data && (
            <Button
              variant="secondary"
              size="md"
              onClick={() => void refetch()}
              disabled={isFetching}
            >
              <RefreshCw
                className={isFetching ? 'h-4 w-4 animate-spin' : 'h-4 w-4'}
                aria-hidden="true"
              />
              Refresh
            </Button>
          )}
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
            <Skeleton className="h-6 w-56" />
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
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-subtle">
            <p className="inline-flex items-center gap-1.5 tabular-nums">
              <Clock className="h-3.5 w-3.5 text-emerald-brand" aria-hidden="true" />
              Updated {formatUkUpdatedAt(data.fetchedAt)} · Time zone: {data.timeZone}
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
              className="flex items-start gap-2.5 rounded-xl border border-amber-border bg-amber-soft/75 px-4 py-3 text-xs leading-relaxed text-amber-ink"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>
                A day with partial forecast coverage currently has the highest clean share among
                published slots, so it is marked as <strong>Highest so far (partial)</strong>{' '}
                rather than an unconditional cleanest full day.
              </p>
            </div>
          )}

          <section aria-label="Three-day clean energy summary" className="grid gap-4 md:grid-cols-3">
            {data.days.map((day, index) => (
              <DayMixCard key={day.date} day={day} index={index} summary={summary} />
            ))}
          </section>

          <DailyComparisonChart days={data.days} orderedFuelKeys={summary.orderedFuelKeys} />
        </div>
      )}
    </div>
  )
}
