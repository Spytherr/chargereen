import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { ApiError, apiPost, type SessionResponse } from './api'

export const BOOKING_TOKEN_STORAGE_KEY = 'chargereen.bookingToken'

let inFlightSessionCreation: Promise<string> | null = null

export function readStoredBookingToken(): string | null {
  try {
    const token = window.localStorage.getItem(BOOKING_TOKEN_STORAGE_KEY)
    return token && token.trim().length > 0 ? token.trim() : null
  } catch {
    return null
  }
}

function saveStoredBookingToken(token: string) {
  try {
    window.localStorage.setItem(BOOKING_TOKEN_STORAGE_KEY, token)
  } catch {
    // Ignore storage errors in restricted browser modes.
  }
}

function removeStoredBookingToken() {
  try {
    window.localStorage.removeItem(BOOKING_TOKEN_STORAGE_KEY)
  } catch {
    // Ignore storage errors in restricted browser modes.
  }
}

export function resetBookingSessionInFlight() {
  inFlightSessionCreation = null
}

function requestNewSessionToken(): Promise<string> {
  if (!inFlightSessionCreation) {
    inFlightSessionCreation = apiPost<SessionResponse>('/api/sessions')
      .then((res) => {
        saveStoredBookingToken(res.token)
        return res.token
      })
      .finally(() => {
        inFlightSessionCreation = null
      })
  }
  return inFlightSessionCreation
}

interface BookingSessionContextValue {
  token: string | null
  sessionRejected: boolean
  isCreatingSession: boolean
  ensureSession: () => Promise<string>
  markSessionRejected: () => void
  startFreshSession: () => Promise<string>
}

const BookingSessionContext = createContext<BookingSessionContextValue | null>(null)

export function BookingSessionProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(readStoredBookingToken)
  const [sessionRejected, setSessionRejected] = useState(false)
  const [isCreatingSession, setIsCreatingSession] = useState(false)

  const ensureSession = useCallback(async () => {
    if (sessionRejected) {
      throw new ApiError({
        status: 401,
        code: 'session_rejected',
        message:
          'Your previous booking session was rejected. Start a new booking session to make new reservations.',
      })
    }

    const existing = readStoredBookingToken()
    if (existing) {
      setToken(existing)
      return existing
    }

    setIsCreatingSession(true)
    try {
      const created = await requestNewSessionToken()
      setToken(created)
      setSessionRejected(false)
      return created
    } finally {
      setIsCreatingSession(false)
    }
  }, [sessionRejected])

  const markSessionRejected = useCallback(() => {
    setSessionRejected(true)
  }, [])

  const startFreshSession = useCallback(async () => {
    removeStoredBookingToken()
    setToken(null)
    setIsCreatingSession(true)
    try {
      const created = await requestNewSessionToken()
      setToken(created)
      setSessionRejected(false)
      return created
    } finally {
      setIsCreatingSession(false)
    }
  }, [])

  return (
    <BookingSessionContext.Provider
      value={{
        token,
        sessionRejected,
        isCreatingSession,
        ensureSession,
        markSessionRejected,
        startFreshSession,
      }}
    >
      {children}
    </BookingSessionContext.Provider>
  )
}

export function useBookingSession(): BookingSessionContextValue {
  const ctx = useContext(BookingSessionContext)
  if (!ctx) {
    throw new Error('useBookingSession must be used within BookingSessionProvider.')
  }
  return ctx
}
