import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { resetBookingSessionInFlight } from '../lib/bookingSession'
import { server } from './server'

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = ResizeObserverStub
}

if (typeof window !== 'undefined') {
  window.scrollTo = () => {}
}

const originalConsoleWarn = console.warn
console.warn = (...args: unknown[]) => {
  if (
    typeof args[0] === 'string' &&
    args[0].includes('The width(0) and height(0) of chart should be greater than 0')
  ) {
    return
  }
  originalConsoleWarn(...args)
}

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
})

afterEach(() => {
  cleanup()
  server.resetHandlers()
  resetBookingSessionInFlight()
  document.documentElement.classList.remove('dark')
  window.localStorage.clear()
})

afterAll(() => {
  server.close()
})
