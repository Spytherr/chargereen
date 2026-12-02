import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { RouteErrorBoundary } from './components/RouteErrorBoundary'
import { API_BASE_URL, type DailyEnergyResponse, type OptimalChargingResponse } from './lib/api'
import { crossesUkMidnight, formatUkTimeWithZone } from './lib/ukTime'
import { renderApp } from './test/renderApp'
import { sampleChargers, sampleDailyEnergy, server } from './test/server'

describe('Home — Landing Page', () => {
  it('renders the centered Chargereen hero at /home and navigates to Dashboard via the navbar', async () => {
    const user = userEvent.setup()
    renderApp(['/home'])

    const hero = screen.getByRole('region', { name: /chargereen overview/i })
    expect(within(hero).getByRole('heading', { level: 1, name: 'Chargereen' })).toBeInTheDocument()
    expect(within(hero).getByText(/Charge smarter\. Drive greener\./i)).toBeInTheDocument()

    const primaryNav = screen.getByRole('navigation', { name: /primary navigation/i })
    await user.click(within(primaryNav).getByRole('link', { name: /dashboard/i }))

    const summary = await screen.findByRole(
      'region',
      { name: /three-day clean energy summary/i },
      { timeout: 5000 },
    )
    expect(within(summary).getByText('78.4%')).toBeInTheDocument()
  })
})

describe('Dashboard — UK Energy Mix', () => {
  it('displays three days, highlights the cleanest full day, and works without creating a session', async () => {
    renderApp(['/'])

    const summary = await screen.findByRole('region', { name: /three-day clean energy summary/i })
    expect(within(summary).getByText('78.4%')).toBeInTheDocument()
    expect(within(summary).getByText('66.0%')).toBeInTheDocument()
    expect(within(summary).getByText('68.4%')).toBeInTheDocument()
    expect(within(summary).getByText('Cleanest full day')).toBeInTheDocument()
    expect(within(summary).getByText('38 / 48 slots')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Chargereen' })).toBeInTheDocument()

    // Breakdown table acts as both precision view and chart text alternative.
    const table = screen.getByRole('table')
    expect(within(table).getByText('Wind')).toBeInTheDocument()
    expect(within(table).getByText('48.2%')).toBeInTheDocument()
    expect(within(table).getByText('Total clean energy')).toBeInTheDocument()

    // 30-minute clean energy trend chart loads from /api/energy/forecast.
    expect(await screen.findByText('30-Minute Clean Energy Trend')).toBeInTheDocument()
    expect(screen.getByText('81.0%')).toBeInTheDocument()
    expect(screen.getByText('3 / 144 intervals')).toBeInTheDocument()
  })

  it('shows N/A for unavailable days and marks a higher partial day without crowning it a full-day winner', async () => {
    const partialLeaderPayload: DailyEnergyResponse = {
      timeZone: 'Europe/London',
      fetchedAt: '2026-11-26T12:00:00Z',
      isStale: true,
      days: [
        sampleDailyEnergy.days[0], // complete, 66.0%
        {
          date: '2026-11-27',
          generationMix: {
            ...sampleDailyEnergy.days[1].generationMix!,
            tidal: null,
          },
          cleanEnergyPercentage: 82.5,
          availableSlots: 20,
          expectedSlots: 48,
          status: 'partial',
        },
        {
          date: '2026-11-28',
          generationMix: null,
          cleanEnergyPercentage: null,
          availableSlots: 0,
          expectedSlots: 48,
          status: 'unavailable',
        },
      ],
    }

    server.use(
      http.get(`${API_BASE_URL}/api/energy/daily`, () => HttpResponse.json(partialLeaderPayload)),
    )

    renderApp(['/'])

    const summary = await screen.findByRole('region', { name: /three-day clean energy summary/i })
    expect(within(summary).getByText('82.5%')).toBeInTheDocument()
    expect(within(summary).getByText('Cleanest full day')).toBeInTheDocument()
    expect(within(summary).getByText('Highest so far (partial)')).toBeInTheDocument()
    expect(screen.getByText('Showing cached forecast (stale)')).toBeInTheDocument()
    expect(within(summary).getByText('Unavailable')).toBeInTheDocument()
    expect(within(summary).getByText('N/A')).toBeInTheDocument()
    expect(within(summary).getByText('0 / 48 slots')).toBeInTheDocument()
    const table = screen.getByRole('table')
    const tidalRow = within(table).getByText('Tidal').closest('tr')!
    expect(within(tidalRow).getAllByText('N/A')).toHaveLength(3)
  })

  it('renders an error alert on provider failure and recovers when retrying', async () => {
    let attempts = 0
    server.use(
      http.get(`${API_BASE_URL}/api/energy/daily`, () => {
        attempts += 1
        if (attempts === 1) {
          return HttpResponse.json(
            {
              status: 503,
              detail: 'Generation data is unavailable.',
              code: 'forecast_unavailable',
            },
            { status: 503, headers: { 'content-type': 'application/problem+json' } },
          )
        }
        return HttpResponse.json(sampleDailyEnergy)
      }),
    )

    const user = userEvent.setup()
    renderApp(['/'])

    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText('Generation data is unavailable.')).toBeInTheDocument()

    await user.click(within(alert).getByRole('button', { name: /try again/i }))
    const summary = await screen.findByRole('region', { name: /three-day clean energy summary/i })
    expect(within(summary).getByText('78.4%')).toBeInTheDocument()
    expect(attempts).toBe(2)
  })

  it('cross-highlights fuel slices on DayMixCard bars (left for clean, right for non-clean) when hovering sources', async () => {
    const user = userEvent.setup()
    renderApp(['/'])

    const summary = await screen.findByRole('region', { name: /three-day clean energy summary/i })

    // Hover a clean source pill in DayMixCard -> highlights Wind segment on the left of all 3 cards.
    const windPills = within(summary).getAllByRole('button', { name: /wind/i })
    await user.hover(windPills[0])

    const windSegments = summary.querySelectorAll<HTMLElement>('[data-highlighted-fuel="wind"]')
    expect(windSegments).toHaveLength(3)
    expect(windSegments[0].style.left).toBe('0%')
    expect(windSegments[0].style.width).toBe('38.5%')

    // Hover a non-clean source row in the table ("Gas") -> highlights Gas segment on the right side of all 3 cards.
    const table = screen.getByRole('table')
    const gasRow = within(table).getByText('Gas').closest('tr')!
    await user.hover(gasRow)

    const gasSegments = summary.querySelectorAll<HTMLElement>('[data-highlighted-fuel="gas"]')
    expect(gasSegments).toHaveLength(3)
    // Day 0 has clean=66.0%, gas=30.0% -> right-anchored from 70% to 100%.
    expect(gasSegments[0].style.left).toBe('70%')
    expect(gasSegments[0].style.width).toBe('30%')

    // Unhover restores default unhighlighted progress bars.
    await user.unhover(gasRow)
    expect(summary.querySelectorAll('[data-highlighted-fuel]')).toHaveLength(0)
  })

  it('uses docked readouts instead of floating tooltips on mobile/touch charts and supports tap-to-toggle fuel highlighting', async () => {
    const matchMediaMock = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('max-width: 767px') || query.includes('pointer: coarse'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    vi.stubGlobal('matchMedia', matchMediaMock)

    try {
      const user = userEvent.setup()
      renderApp(['/'])

      const summary = await screen.findByRole('region', { name: /three-day clean energy summary/i })

      // Docked readouts appear on compact/touch charts instead of floating Recharts tooltip wrappers.
      expect(
        screen.getByText(/tap a bar to inspect a day, or tap a fuel row below to highlight it\./i),
      ).toBeInTheDocument()
      expect(await screen.findByText(/tap chart to inspect/i)).toBeInTheDocument()
      expect(document.querySelector('.recharts-tooltip-wrapper')).not.toBeInTheDocument()

      // Clicking/tapping a fuel pill toggles cross-highlighting on and off cleanly.
      const windPills = within(summary).getAllByRole('button', { name: /wind/i })
      await user.click(windPills[0])
      expect(windPills[0]).toHaveAttribute('aria-pressed', 'true')
      expect(summary.querySelectorAll('[data-highlighted-fuel="wind"]')).toHaveLength(3)

      await user.click(windPills[0])
      expect(windPills[0]).toHaveAttribute('aria-pressed', 'false')
      expect(summary.querySelectorAll('[data-highlighted-fuel]')).toHaveLength(0)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('Smart Charging — Optimal Window', () => {
  it('loads the default 3-hour window, formats UK overnight times, and links to booking', async () => {
    const user = userEvent.setup()
    renderApp(['/smart-charging'])

    expect(await screen.findByText('84.6%')).toBeInTheDocument()
    expect(screen.getByText('Crosses midnight')).toBeInTheDocument()
    expect(screen.getByText('23:30 GMT')).toBeInTheDocument()
    expect(screen.getByText('02:30 GMT')).toBeInTheDocument()
    expect(screen.getByText(/86 \/ 96 slots/)).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: /book this window/i }))
    expect(await screen.findByText(/this slot was available when checked/i)).toBeInTheDocument()
    expect(screen.queryByText(/Verify charger availability/i)).not.toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /london central/i })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    expect(screen.getByLabelText(/date \(uk\)/i)).toHaveValue('2026-11-27')
    expect(screen.getByLabelText(/start time \(uk, 24h\)/i)).toHaveValue('23:30')
    expect(screen.getByRole('radio', { name: /3h/i })).toHaveAttribute('aria-checked', 'true')
  })

  it('fetches a new optimal window when the user changes charging hours', async () => {
    server.use(
      http.get(`${API_BASE_URL}/api/charging/optimal`, ({ request }) => {
        const hours = Number(new URL(request.url).searchParams.get('hours'))
        const response: OptimalChargingResponse =
          hours === 5
            ? {
                status: 'found',
                durationHours: 5,
                startAt: '2026-11-27T01:00:00Z',
                endAt: '2026-11-27T06:00:00Z',
                cleanEnergyPercentage: 79.2,
                availableSlots: 96,
                expectedSlots: 96,
                isStale: false,
                fetchedAt: '2026-11-26T12:00:00Z',
              }
            : {
                status: 'found',
                durationHours: hours,
                startAt: '2026-11-27T23:30:00Z',
                endAt: '2026-11-28T02:30:00Z',
                cleanEnergyPercentage: 84.6,
                availableSlots: 86,
                expectedSlots: 96,
                isStale: false,
                fetchedAt: '2026-11-26T12:00:00Z',
              }
        return HttpResponse.json(response)
      }),
    )

    const user = userEvent.setup()
    renderApp(['/smart-charging'])

    expect(await screen.findByText('84.6%')).toBeInTheDocument()

    await user.click(screen.getByRole('radio', { name: /5h/i }))
    expect(await screen.findByText('79.2%')).toBeInTheDocument()
    expect(screen.getByText('01:00 GMT')).toBeInTheDocument()
    expect(screen.getByText('06:00 GMT')).toBeInTheDocument()
    expect(screen.queryByText('Crosses midnight')).not.toBeInTheDocument()
  })

  it('handles insufficient continuous forecast data and lets the user try a shorter duration', async () => {
    server.use(
      http.get(`${API_BASE_URL}/api/charging/optimal`, ({ request }) => {
        const hours = Number(new URL(request.url).searchParams.get('hours'))
        if (hours === 3) {
          return HttpResponse.json<OptimalChargingResponse>({
            status: 'insufficientData',
            durationHours: 3,
            startAt: null,
            endAt: null,
            cleanEnergyPercentage: null,
            availableSlots: 4,
            expectedSlots: 96,
            isStale: false,
            fetchedAt: '2026-11-26T12:00:00Z',
          })
        }
        return HttpResponse.json<OptimalChargingResponse>({
          status: 'found',
          durationHours: hours,
          startAt: '2026-11-27T02:00:00Z',
          endAt: '2026-11-27T04:00:00Z',
          cleanEnergyPercentage: 74.5,
          availableSlots: 4,
          expectedSlots: 96,
          isStale: false,
          fetchedAt: '2026-11-26T12:00:00Z',
        })
      }),
    )

    const user = userEvent.setup()
    renderApp(['/smart-charging'])

    expect(await screen.findByText('No continuous 3-hour window available')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /try 2 hours instead/i }))
    expect(await screen.findByText('74.5%')).toBeInTheDocument()
  })

  it('shows a clear alert when the optimal charging request fails and allows retry', async () => {
    let attempts = 0
    server.use(
      http.get(`${API_BASE_URL}/api/charging/optimal`, () => {
        attempts += 1
        if (attempts === 1) {
          return HttpResponse.json(
            { status: 503, detail: 'Generation data is unavailable.', code: 'forecast_unavailable' },
            { status: 503, headers: { 'content-type': 'application/problem+json' } },
          )
        }
        return HttpResponse.json<OptimalChargingResponse>({
          status: 'found',
          durationHours: 3,
          startAt: '2026-11-27T23:30:00Z',
          endAt: '2026-11-28T02:30:00Z',
          cleanEnergyPercentage: 84.6,
          availableSlots: 86,
          expectedSlots: 96,
          isStale: false,
          fetchedAt: '2026-11-26T12:00:00Z',
        })
      }),
    )

    const user = userEvent.setup()
    renderApp(['/smart-charging'])

    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText('Generation data is unavailable.')).toBeInTheDocument()

    await user.click(within(alert).getByRole('button', { name: /try again/i }))
    expect(await screen.findByText('84.6%')).toBeInTheDocument()
  })

  it('supports Smart Availability any-free-charger, per-charger filtering, noAvailableWindow, grid-only mode, and verified prefill', async () => {
    const london = sampleChargers[1]
    const manchester = sampleChargers[2]

    server.use(
      http.get(`${API_BASE_URL}/api/charging/optimal`, ({ request }) => {
        const url = new URL(request.url)
        const chargerId = url.searchParams.get('chargerId')
        const availableOnly = url.searchParams.get('availableOnly') === 'true'
        if (availableOnly) {
          return HttpResponse.json<OptimalChargingResponse>({
            status: 'found',
            durationHours: 3,
            startAt: '2026-11-27T23:30:00Z',
            endAt: '2026-11-28T02:30:00Z',
            cleanEnergyPercentage: 84.6,
            availableSlots: 86,
            expectedSlots: 96,
            isStale: false,
            fetchedAt: '2026-11-26T12:00:00Z',
            chargerId: london.id,
            chargerName: london.name,
          })
        }
        if (chargerId === london.id) {
          return HttpResponse.json<OptimalChargingResponse>({
            status: 'noAvailableWindow',
            durationHours: 3,
            startAt: null,
            endAt: null,
            cleanEnergyPercentage: null,
            availableSlots: 86,
            expectedSlots: 96,
            isStale: false,
            fetchedAt: '2026-11-26T12:00:00Z',
            chargerId: london.id,
            chargerName: london.name,
          })
        }
        if (chargerId === manchester.id) {
          return HttpResponse.json<OptimalChargingResponse>({
            status: 'found',
            durationHours: 3,
            startAt: '2026-11-27T14:00:00Z',
            endAt: '2026-11-27T17:00:00Z',
            cleanEnergyPercentage: 76.5,
            availableSlots: 86,
            expectedSlots: 96,
            isStale: false,
            fetchedAt: '2026-11-26T12:00:00Z',
            chargerId: manchester.id,
            chargerName: manchester.name,
          })
        }
        return HttpResponse.json<OptimalChargingResponse>({
          status: 'found',
          durationHours: 3,
          startAt: '2026-11-27T23:30:00Z',
          endAt: '2026-11-28T02:30:00Z',
          cleanEnergyPercentage: 84.6,
          availableSlots: 86,
          expectedSlots: 96,
          isStale: false,
          fetchedAt: '2026-11-26T12:00:00Z',
        })
      }),
    )

    const user = userEvent.setup()
    renderApp(['/smart-charging'])

    // Default "Any free charger" highlights the free charger returned by the backend.
    expect(await screen.findByText(/Cleanest free 3h window · London Central/i)).toBeInTheDocument()
    const select = await screen.findByLabelText(/charger availability/i)

    // Switch to UK grid only (ignore bookings).
    await user.selectOptions(select, 'grid-only')
    expect(await screen.findByText(/UK grid optimum only/i)).toBeInTheDocument()

    // Switch to a fully booked charger -> noAvailableWindow.
    await user.selectOptions(select, london.id)
    expect(await screen.findByText(/No free 3-hour window on London Central/i)).toBeInTheDocument()

    // Switch to a charger with a free alternative slot -> pre-fills that charger and shows verified notice.
    await user.selectOptions(select, manchester.id)
    expect(await screen.findByText('76.5%')).toBeInTheDocument()
    expect(screen.getByText(/Cleanest free 3h window · Manchester Hub/i)).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: /book this window/i }))
    expect(await screen.findByRole('radio', { name: /manchester hub/i })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    expect(screen.getByText(/this slot was available when checked/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/start time \(uk, 24h\)/i)).toHaveValue('14:00')
  })
})

describe('UK time zone formatting', () => {
  it('formats summer instants in BST and detects midnight crossing in Europe/London', () => {
    // 22:30 UTC in July is 23:30 BST; 00:30 UTC next day is 01:30 BST -> crosses UK midnight.
    expect(formatUkTimeWithZone('2026-07-10T22:30:00Z')).toBe('23:30 BST')
    expect(formatUkTimeWithZone('2026-07-11T00:30:00Z')).toBe('01:30 BST')
    expect(crossesUkMidnight('2026-07-10T22:30:00Z', '2026-07-11T00:30:00Z')).toBe(true)
    // 23:30 UTC in July is already 00:30 BST the next UK day -> same UK day as 01:30 UTC (02:30 BST).
    expect(crossesUkMidnight('2026-07-10T23:30:00Z', '2026-07-11T01:30:00Z')).toBe(false)
  })
})

describe('Theme switching', () => {
  it('follows system dark preference by default and persists manual toggles', async () => {
    const matchMediaMock = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-color-scheme: dark)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    vi.stubGlobal('matchMedia', matchMediaMock)

    try {
      const user = userEvent.setup()
      renderApp(['/'])

      expect(document.documentElement).toHaveClass('dark')
      const toLight = screen.getByRole('button', { name: /switch to light mode/i })

      await user.click(toLight)
      expect(document.documentElement).not.toHaveClass('dark')
      expect(window.localStorage.getItem('chargereen.theme')).toBe('light')

      const toDark = screen.getByRole('button', { name: /switch to dark mode/i })
      await user.click(toDark)
      expect(document.documentElement).toHaveClass('dark')
      expect(window.localStorage.getItem('chargereen.theme')).toBe('dark')
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('RouteErrorBoundary', () => {
  it('renders a chunk-load recovery banner when a lazy route fails to load', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    function BrokenRoute(): never {
      throw new Error('Failed to fetch dynamically imported module: DashboardPage.js')
    }

    try {
      render(
        <RouteErrorBoundary resetKey="/dashboard">
          <BrokenRoute />
        </RouteErrorBoundary>,
      )

      const alert = screen.getByRole('alert')
      expect(within(alert).getByText('This view could not be loaded')).toBeInTheDocument()
      expect(within(alert).getByRole('button', { name: /reload page/i })).toBeInTheDocument()
      expect(within(alert).getByRole('button', { name: /try again/i })).toBeInTheDocument()
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })
})
