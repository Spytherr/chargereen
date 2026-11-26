import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import App from './App'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('reads the health endpoint and shows the result', async () => {
  const fetchHealth = vi.fn().mockResolvedValue(Response.json({ status: 'healthy' }))
  vi.stubGlobal('fetch', fetchHealth)
  render(<App />)
  expect(screen.getByRole('status').textContent).toBe('Checking connection…')
  expect(await screen.findByText('Connected')).toBeDefined()
  expect(fetchHealth).toHaveBeenCalledWith(expect.stringMatching(/\/health$/), expect.any(Object))
})

it.each([
  ['network failure', () => Promise.reject(new TypeError('Offline'))],
  ['HTTP error', () => Promise.resolve(new Response(null, { status: 503 }))],
  ['unexpected payload', () => Promise.resolve(Response.json({}))],
])('can retry after %s', async (_label, fail) => {
  const fetchHealth = vi.fn().mockImplementationOnce(fail)
    .mockResolvedValueOnce(Response.json({ status: 'healthy' }))
  vi.stubGlobal('fetch', fetchHealth)
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
  expect(await screen.findByText('Connected')).toBeDefined()
})
