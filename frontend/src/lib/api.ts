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

export type OptimalChargingStatus = 'found' | 'insufficientData'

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
}

export const queryKeys = {
  health: ['health'] as const,
  dailyEnergy: ['energy', 'daily'] as const,
  optimalCharging: (hours: number) => ['charging', 'optimal', hours] as const,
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

  const message =
    payload?.detail ??
    payload?.title ??
    (response.status === 503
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

export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  const timeoutSignal =
    typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(10000)
      : undefined
  const combinedSignal =
    signal && timeoutSignal && typeof AbortSignal.any === 'function'
      ? AbortSignal.any([signal, timeoutSignal])
      : signal ?? timeoutSignal

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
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

  try {
    return (await response.json()) as T
  } catch {
    throw new ApiError({
      message: 'Received an unexpected response from the server.',
      status: response.status,
    })
  }
}

export function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error && error.message) return error.message
  return fallback
}
