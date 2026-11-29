import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui'
import { DurationSelector } from '../features/charging/DurationSelector'
import { OptimalWindowCard } from '../features/charging/OptimalWindowCard'
import { useOptimalCharging } from '../features/charging/useOptimalCharging'
import { useChargers } from '../features/reservations/useReservations'
import { SMART_AVAILABILITY_ANY, SMART_AVAILABILITY_GRID_ONLY } from '../lib/api'
import { CLEAN_FUEL_KEYS, getFuelMeta } from '../lib/fuels'

export function SmartChargingPage() {
  const [hours, setHours] = useState<number>(3)
  const [availabilityMode, setAvailabilityMode] = useState<string>(SMART_AVAILABILITY_ANY)
  const { data: chargers = [], isError: chargersError } = useChargers()

  const effectiveMode =
    chargersError && availabilityMode === SMART_AVAILABILITY_ANY
      ? SMART_AVAILABILITY_GRID_ONLY
      : availabilityMode

  const { data, isPending, isFetching, isError, error, refetch } = useOptimalCharging(
    hours,
    effectiveMode,
  )

  const selectedCharger = chargers.find((c) => c.id === effectiveMode) ?? null

  return (
    <div className="space-y-6 sm:space-y-7">
      <section className="space-y-1.5 pt-1 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          Smart Charging
        </h1>
        <p className="mx-auto max-w-2xl text-sm text-ink-muted sm:text-base">
          Find the cleanest available 1–6 hour charging window across tomorrow and the day after
          tomorrow in UK time.
        </p>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[380px_1fr]">
        <Card>
          <CardHeader className="border-b border-border/70">
            <CardTitle>Charging options</CardTitle>
            <CardDescription>
              Uses continuous 30-minute forecast intervals; ties pick the earliest start.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-semibold tracking-wide text-ink-subtle uppercase">
                Duration
              </p>
              <DurationSelector value={hours} onChange={setHours} />
            </div>

            {!chargersError && (
              <div className="space-y-2 border-t border-border/70 pt-4">
                <label
                  htmlFor="smart-charger-select"
                  className="block text-xs font-semibold tracking-wide text-ink-subtle uppercase"
                >
                  Charger availability
                </label>
                <select
                  id="smart-charger-select"
                  value={effectiveMode}
                  onChange={(e) => setAvailabilityMode(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-border-strong bg-canvas px-3 py-2 text-sm font-medium text-ink focus:border-emerald-brand"
                >
                  <option value={SMART_AVAILABILITY_ANY}>Any free charger (recommended)</option>
                  {chargers.map((charger) => (
                    <option key={charger.id} value={charger.id}>
                      {charger.name} — {charger.powerKw} kW
                    </option>
                  ))}
                  <option value={SMART_AVAILABILITY_GRID_ONLY}>UK grid only (ignore bookings)</option>
                </select>
                <p className="text-xs text-ink-subtle">
                  {effectiveMode === SMART_AVAILABILITY_ANY
                    ? 'Skips times when all bays are booked and picks a free charger automatically.'
                    : effectiveMode === SMART_AVAILABILITY_GRID_ONLY
                      ? 'Shows the cleanest UK grid forecast regardless of existing reservations.'
                      : `Skips already-booked slots on ${selectedCharger?.name ?? 'this charger'}.`}
                </p>
              </div>
            )}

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
          availabilityMode={effectiveMode}
          chargers={chargers}
          selectedChargerName={selectedCharger?.name ?? null}
          data={data}
          isPending={isPending}
          isFetching={isFetching}
          isError={isError}
          error={error}
          onRetry={() => void refetch()}
          onSelectDuration={setHours}
          onSwitchToGridOnly={
            effectiveMode !== SMART_AVAILABILITY_GRID_ONLY
              ? () => setAvailabilityMode(SMART_AVAILABILITY_GRID_ONLY)
              : undefined
          }
        />
      </div>
    </div>
  )
}
