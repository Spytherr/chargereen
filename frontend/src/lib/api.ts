export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5080'
).replace(/\/+$/, '')

export interface ProblemDetailsPayload {
  type?: string
  title?: string
  status?: number
  detail?: string
  code?: string
  errors?: Record<string, string[]>
}

export class ApiError extends Error {
  readonly status: number
  readonly code?: string
  readonly title?: string
  readonly detail?: string
  readonly fieldErrors?: Record<string, string[]>
  readonly isNetworkError: boolean

  constructor(options: {
    message: string
    status: number
    code?: string
    title?: string
    detail?: string
    fieldErrors?: Record<string, string[]>
    isNetworkError?: boolean
  }) {
    super(options.message)
    this.name = 'ApiError'
    this.status = options.status
    this.code = options.code
    this.title = options.title
    this.detail = options.detail
    this.fieldErrors = options.fieldErrors
    this.isNetworkError = options.isNetworkError ?? false
  }
}

export interface HealthResponse {
  status: string
}

export type DayCoverageStatus = 'complete' | 'partial' | 'unavailable'

export interface DailyEnergyMix {
  date: string
  generationMix: Record<string, number | null> | null
  cleanEnergyPercentage: number | null
  availableSlots: number
  expectedSlots: number
  status: DayCoverageStatus
}

export interface DailyEnergyResponse {
  timeZone: string
  fetchedAt: string
  isStale: boolean
  days: DailyEnergyMix[]
}

export interface EnergyForecastSlot {
  from: string
  to: string
  generationMix: Record<string, number>
  cleanEnergyPercentage: number
}

export interface EnergyForecastResponse {
  timeZone: string
  from: string
  to: string
  fetchedAt: string
  isStale: boolean
  availableSlots: number
  expectedSlots: number
  slots: EnergyForecastSlot[]
}

export type OptimalChargingStatus = 'found' | 'insufficientData' | 'noAvailableWindow'

export const SMART_AVAILABILITY_ANY = 'any-available'
export const SMART_AVAILABILITY_GRID_ONLY = 'grid-only'

export interface OptimalChargingResponse {
  status: OptimalChargingStatus
  durationHours: number
  startAt: string | null
  endAt: string | null
  cleanEnergyPercentage: number | null
  availableSlots: number
  expectedSlots: number
  isStale: boolean
  fetchedAt: string
  chargerId?: string | null
  chargerName?: string | null
}

export interface ChargerResponse {
  id: string
  name: string
  location: string
  powerKw: number
}

export interface OccupiedInterval {
  chargerId: string
  startAt: string
  endAt: string
}

export interface SessionResponse {
  token: string
}

export type ReservationStatus = 'upcoming' | 'inProgress' | 'completed' | 'cancelled'

export interface ReservationResponse {
  id: string
  chargerId: string
  chargerName: string
  startAt: string
  endAt: string
  durationHours: number
  status: ReservationStatus
}

export interface CreateReservationRequest {
  chargerId: string
  startAt: string
  durationHours: number
}

export const queryKeys = {
  health: ['health'] as const,
  dailyEnergy: ['energy', 'daily'] as const,
  energyForecast: ['energy', 'forecast'] as const,
  optimalChargingRoot: ['charging', 'optimal'] as const,
  optimalCharging: (hours: number, availabilityMode: string = SMART_AVAILABILITY_GRID_ONLY) =>
    ['charging', 'optimal', hours, availabilityMode] as const,
  chargers: ['chargers'] as const,
  chargerOccupancyRoot: (chargerId: string) => ['chargers', chargerId, 'occupancy'] as const,
  chargerOccupancy: (chargerId: string, from: string, to: string) =>
    ['chargers', chargerId, 'occupancy', from, to] as const,
  reservations: ['reservations'] as const,
}

async function parseErrorResponse(response: Response): Promise<ApiError> {
  let payload: ProblemDetailsPayload | null = null
  try {
    const contentType = response.headers.get('content-type') ?? ''
    if (contentType.includes('json')) {
      payload = (await response.json()) as ProblemDetailsPayload
    }
  } catch {
    payload = null
  }

  const firstFieldError = payload?.errors
    ? Object.values(payload.errors).flat().find(Boolean)
    : undefined

  const message =
    payload?.detail ??
    firstFieldError ??
    payload?.title ??
    (response.status === 401
      ? 'Your booking session is no longer valid.'
      : response.status === 409
        ? 'This charger is already reserved for the selected time.'
        : response.status === 429
          ? 'Too many requests. Please wait a moment and try again.'
          : response.status === 503
            ? 'The forecast service is temporarily unavailable. Please try again shortly.'
            : `Request failed with status ${response.status}.`)

  return new ApiError({
    message,
    status: response.status,
    code: payload?.code,
    title: payload?.title,
    detail: payload?.detail,
    fieldErrors: payload?.errors,
  })
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'DELETE'
  body?: unknown
  token?: string
  signal?: AbortSignal
}

async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, token, signal } = options
  const timeoutSignal =
    typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(15000)
      : undefined
  const combinedSignal =
    signal && timeoutSignal && typeof AbortSignal.any === 'function'
      ? AbortSignal.any([signal, timeoutSignal])
      : signal ?? timeoutSignal

  const headers: Record<string, string> = {
    Accept: 'application/json',
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: combinedSignal,
    })
  } catch (error) {
    if (signal?.aborted) {
      throw error
    }
    throw new ApiError({
      message: 'Unable to reach the Chargereen API. Check your connection and try again.',
      status: 0,
      isNetworkError: true,
    })
  }

  if (!response.ok) {
    throw await parseErrorResponse(response)
  }

  if (response.status === 204) {
    return undefined as T
  }

  try {
    return (await response.json()) as T
  } catch {
    throw new ApiError({
      message: 'Received an unexpected response from the server.',
      status: response.status,
    })
  }
}

export function apiGet<T>(path: string, signal?: AbortSignal, token?: string): Promise<T> {
  return apiRequest<T>(path, { method: 'GET', signal, token })
}

export function apiPost<T>(
  path: string,
  body?: unknown,
  options?: { token?: string; signal?: AbortSignal },
): Promise<T> {
  return apiRequest<T>(path, { method: 'POST', body, ...options })
}

export function apiDelete(
  path: string,
  options?: { token?: string; signal?: AbortSignal },
): Promise<void> {
  return apiRequest<void>(path, { method: 'DELETE', ...options })
}

export function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error && error.message) return error.message
  return fallback
}
