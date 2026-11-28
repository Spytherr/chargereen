import type { DailyEnergyMix } from './api'

export interface FuelMeta {
  key: string
  label: string
  color: string
  isClean: boolean
}

export const CLEAN_FUEL_KEYS = ['wind', 'solar', 'nuclear', 'hydro', 'biomass'] as const
export const OTHER_FUEL_KEYS = ['gas', 'imports', 'other', 'coal'] as const

const FUEL_META_MAP: Record<string, FuelMeta> = {
  wind: { key: 'wind', label: 'Wind', color: '#1b7d5a', isClean: true },
  solar: { key: 'solar', label: 'Solar', color: '#d99b1e', isClean: true },
  nuclear: { key: 'nuclear', label: 'Nuclear', color: '#2f6fa3', isClean: true },
  hydro: { key: 'hydro', label: 'Hydro', color: '#2b99b5', isClean: true },
  biomass: { key: 'biomass', label: 'Biomass', color: '#699f4c', isClean: true },
  gas: { key: 'gas', label: 'Gas', color: '#64748b', isClean: false },
  imports: { key: 'imports', label: 'Imports', color: '#8a82a6', isClean: false },
  other: { key: 'other', label: 'Other', color: '#9ca8b4', isClean: false },
  coal: { key: 'coal', label: 'Coal', color: '#3f3f46', isClean: false },
}

export function getFuelMeta(key: string): FuelMeta {
  const normalized = key.toLowerCase()
  if (FUEL_META_MAP[normalized]) {
    return FUEL_META_MAP[normalized]
  }
  const label = normalized.charAt(0).toUpperCase() + normalized.slice(1)
  return {
    key: normalized,
    label,
    color: '#0f766e',
    isClean: false,
  }
}

export interface DailyComparisonSummary {
  cleanestCompleteDate: string | null
  cleanestAvailableDate: string | null
  isPartialLeader: boolean
  orderedFuelKeys: string[]
}

export function summarizeDailyComparison(days: DailyEnergyMix[]): DailyComparisonSummary {
  let cleanestComplete: DailyEnergyMix | null = null
  let cleanestAvailable: DailyEnergyMix | null = null

  const seenFuels = new Set<string>()
  for (const day of days) {
    if (day.generationMix) {
      for (const key of Object.keys(day.generationMix)) {
        seenFuels.add(key)
      }
    }

    if (day.cleanEnergyPercentage === null) continue

    if (
      cleanestAvailable === null ||
      day.cleanEnergyPercentage > (cleanestAvailable.cleanEnergyPercentage ?? -1)
    ) {
      cleanestAvailable = day
    }

    if (
      day.status === 'complete' &&
      (cleanestComplete === null ||
        day.cleanEnergyPercentage > (cleanestComplete.cleanEnergyPercentage ?? -1))
    ) {
      cleanestComplete = day
    }
  }

  const knownOrder: string[] = [...CLEAN_FUEL_KEYS, ...OTHER_FUEL_KEYS]
  const orderedKnown = knownOrder.filter((key) => seenFuels.has(key))
  const extraFuels = [...seenFuels]
    .filter((key) => !knownOrder.includes(key))
    .sort((a, b) => a.localeCompare(b))

  const orderedFuelKeys =
    orderedKnown.length > 0 || extraFuels.length > 0
      ? [...orderedKnown, ...extraFuels]
      : [...knownOrder]

  const isPartialLeader =
    cleanestAvailable !== null &&
    cleanestAvailable.status === 'partial' &&
    (cleanestComplete === null || cleanestAvailable.date !== cleanestComplete.date)

  return {
    cleanestCompleteDate: cleanestComplete?.date ?? null,
    cleanestAvailableDate: cleanestAvailable?.date ?? null,
    isPartialLeader,
    orderedFuelKeys,
  }
}

export function getTopCleanSources(
  mix: Record<string, number | null> | null,
  limit = 3,
): Array<{ meta: FuelMeta; value: number }> {
  if (!mix) return []
  return CLEAN_FUEL_KEYS.map((key) => ({ meta: getFuelMeta(key), value: mix[key] }))
    .filter((entry): entry is { meta: FuelMeta; value: number } => entry.value !== null && entry.value !== undefined)
    .sort((a, b) => b.value - a.value)
    .slice(0, limit)
}
