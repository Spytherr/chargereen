import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import {
  API_BASE_URL,
  type ChargerResponse,
  type DailyEnergyResponse,
  type EnergyForecastResponse,
  type OptimalChargingResponse,
} from '../lib/api'

export const sampleChargers: ChargerResponse[] = [
  {
    id: '00000000-0000-4000-8000-000000000003',
    name: 'Birmingham Station',
    location: 'Birmingham',
    powerKw: 22,
  },
  {
    id: '00000000-0000-4000-8000-000000000001',
    name: 'London Central',
    location: 'London',
    powerKw: 150,
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    name: 'Manchester Hub',
    location: 'Manchester',
    powerKw: 50,
  },
]

export const sampleDailyEnergy: DailyEnergyResponse = {
  timeZone: 'Europe/London',
  fetchedAt: '2026-11-26T12:00:00Z',
  isStale: false,
  days: [
    {
      date: '2026-11-26',
      generationMix: {
        wind: 38.5,
        solar: 2.5,
        nuclear: 15.0,
        hydro: 1.5,
        biomass: 8.5,
        gas: 30.0,
        imports: 2.5,
        other: 1.5,
        coal: 0,
      },
      cleanEnergyPercentage: 66.0,
      availableSlots: 48,
      expectedSlots: 48,
      status: 'complete',
    },
    {
      date: '2026-11-27',
      generationMix: {
        wind: 48.2,
        solar: 3.1,
        nuclear: 16.0,
        hydro: 2.0,
        biomass: 9.1,
        gas: 18.6,
        imports: 2.0,
        other: 1.0,
        coal: 0,
      },
      cleanEnergyPercentage: 78.4,
      availableSlots: 48,
      expectedSlots: 48,
      status: 'complete',
    },
    {
      date: '2026-11-28',
      generationMix: {
        wind: 42.0,
        solar: 1.8,
        nuclear: 15.2,
        hydro: 1.4,
        biomass: 8.0,
        gas: 28.0,
        imports: 2.4,
        other: 1.2,
        coal: 0,
      },
      cleanEnergyPercentage: 68.4,
      availableSlots: 38,
      expectedSlots: 48,
      status: 'partial',
    },
  ],
}

export const sampleOptimal3h: OptimalChargingResponse = {
  status: 'found',
  durationHours: 3,
  startAt: '2026-11-27T23:30:00Z',
  endAt: '2026-11-28T02:30:00Z',
  cleanEnergyPercentage: 84.6,
  availableSlots: 86,
  expectedSlots: 96,
  isStale: false,
  fetchedAt: '2026-11-26T12:00:00Z',
}

export const sampleEnergyForecast: EnergyForecastResponse = {
  timeZone: 'Europe/London',
  from: '2026-11-26T00:00:00Z',
  to: '2026-11-29T00:00:00Z',
  fetchedAt: '2026-11-26T12:00:00Z',
  isStale: false,
  availableSlots: 3,
  expectedSlots: 144,
  slots: [
    {
      from: '2026-11-26T00:00:00Z',
      to: '2026-11-26T00:30:00Z',
      generationMix: { wind: 42, solar: 0, nuclear: 16, hydro: 2, biomass: 8, gas: 32, imports: 0, other: 0, coal: 0 },
      cleanEnergyPercentage: 68.0,
    },
    {
      from: '2026-11-26T00:30:00Z',
      to: '2026-11-26T01:00:00Z',
      generationMix: { wind: 54, solar: 0, nuclear: 16, hydro: 2, biomass: 9, gas: 19, imports: 0, other: 0, coal: 0 },
      cleanEnergyPercentage: 81.0,
    },
    {
      from: '2026-11-26T02:00:00Z',
      to: '2026-11-26T02:30:00Z',
      generationMix: { wind: 45, solar: 0, nuclear: 15, hydro: 2, biomass: 8, gas: 30, imports: 0, other: 0, coal: 0 },
      cleanEnergyPercentage: 70.0,
    },
  ],
}

export const defaultHandlers = [
  http.get(`${API_BASE_URL}/health`, () => HttpResponse.json({ status: 'healthy' })),
  http.get(`${API_BASE_URL}/api/energy/daily`, () => HttpResponse.json(sampleDailyEnergy)),
  http.get(`${API_BASE_URL}/api/energy/forecast`, () => HttpResponse.json(sampleEnergyForecast)),
  http.get(`${API_BASE_URL}/api/charging/optimal`, ({ request }) => {
    const url = new URL(request.url)
    const hours = Number(url.searchParams.get('hours') ?? '3')
    const chargerId = url.searchParams.get('chargerId')
    const availableOnly = url.searchParams.get('availableOnly') === 'true'
    const fastestCharger = [...sampleChargers].sort(
      (a, b) => b.powerKw - a.powerKw || a.name.localeCompare(b.name),
    )[0]
    const resolvedCharger = chargerId
      ? sampleChargers.find((c) => c.id === chargerId) ?? null
      : availableOnly
        ? fastestCharger
        : null
    return HttpResponse.json({
      ...sampleOptimal3h,
      durationHours: hours,
      chargerId: resolvedCharger?.id ?? chargerId,
      chargerName: resolvedCharger?.name ?? null,
      endAt: new Date(
        Date.parse(sampleOptimal3h.startAt!) + hours * 60 * 60 * 1000,
      ).toISOString(),
    })
  }),
  http.get(`${API_BASE_URL}/api/chargers`, () => HttpResponse.json(sampleChargers)),
  http.get(`${API_BASE_URL}/api/chargers/:id/reservations`, () => HttpResponse.json([])),
  http.post(`${API_BASE_URL}/api/sessions`, () =>
    HttpResponse.json({ token: 'A'.repeat(64) }, { status: 201 }),
  ),
  http.get(`${API_BASE_URL}/api/reservations`, () => HttpResponse.json([])),
]

export const server = setupServer(...defaultHandlers)
