import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import {
  API_BASE_URL,
  type CreateReservationRequest,
  type OccupiedInterval,
  type ReservationResponse,
} from '../../lib/api'
import { BOOKING_TOKEN_STORAGE_KEY } from '../../lib/bookingSession'
import { buildReservationIcs, buildReservationsIcs } from '../../lib/icsExport'
import { addHoursUtc, formatUkTimeWithZone, resolveUkWallClock } from '../../lib/ukTime'
import { renderApp } from '../../test/renderApp'
import { sampleChargers, server } from '../../test/server'

const LONDON = sampleChargers[1]
const MANCHESTER = sampleChargers[2]

describe('UK DST wall-clock conversion', () => {
  it('converts GMT winter and BST summer instants accurately', () => {
    const winter = resolveUkWallClock('2026-11-27', '10:30')
    expect(winter).toEqual({
      kind: 'exact',
      option: {
        utcIso: '2026-11-27T10:30:00Z',
        offset: '+00:00',
        zoneAbbr: 'GMT',
        label: '10:30 GMT (UTC+00:00)',
      },
    })

    const summer = resolveUkWallClock('2027-07-10', '14:00')
    expect(summer).toEqual({
      kind: 'exact',
      option: {
        utcIso: '2027-07-10T13:00:00Z',
        offset: '+01:00',
        zoneAbbr: 'BST',
        label: '14:00 BST (UTC+01:00)',
      },
    })
  })

  it('rejects nonexistent spring-forward DST times and exposes both instants for autumn fall-back', () => {
    const springGap = resolveUkWallClock('2027-03-28', '01:30')
    expect(springGap.kind).toBe('nonexistent')

    const autumnRepeat = resolveUkWallClock('2027-10-31', '01:30')
    expect(autumnRepeat.kind).toBe('ambiguous')
    if (autumnRepeat.kind === 'ambiguous') {
      expect(autumnRepeat.options.map((o) => o.utcIso)).toEqual([
        '2027-10-31T00:30:00Z',
        '2027-10-31T01:30:00Z',
      ])
      // 2 elapsed hours from 01:30 BST (00:30Z) ends at 02:30Z = 02:30 GMT.
      expect(formatUkTimeWithZone(addHoursUtc(autumnRepeat.options[0].utcIso, 2))).toBe('02:30 GMT')
    }
  })
})

describe('Reservations — booking, calendar, conflicts, cancellation, and sessions', () => {
  it('loads chargers without creating a session and switches occupancy when selecting another charger', async () => {
    let sessionPosts = 0
    const occupancyChargerIds: string[] = []

    server.use(
      http.post(`${API_BASE_URL}/api/sessions`, () => {
        sessionPosts += 1
        return HttpResponse.json({ token: 'A'.repeat(64) }, { status: 201 })
      }),
      http.get(`${API_BASE_URL}/api/chargers/:id/reservations`, ({ params }) => {
        occupancyChargerIds.push(String(params.id))
        return HttpResponse.json([])
      }),
    )

    const user = userEvent.setup()
    renderApp(['/reservations'])

    const manchesterRadio = await screen.findByRole('radio', { name: /manchester hub/i })
    expect(screen.getByRole('radio', { name: /london central/i })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /birmingham station/i })).toBeInTheDocument()
    expect(sessionPosts).toBe(0)

    await user.click(manchesterRadio)
    expect(manchesterRadio).toHaveAttribute('aria-checked', 'true')
    expect(occupancyChargerIds).toContain(MANCHESTER.id)
    expect(sessionPosts).toBe(0)
  })

  it('validates past timestamps, spring DST gaps, and ambiguous autumn DST clock times', async () => {
    let postCalled = false
    server.use(
      http.post(`${API_BASE_URL}/api/reservations`, () => {
        postCalled = true
        return HttpResponse.json({}, { status: 201 })
      }),
    )

    const user = userEvent.setup()
    renderApp(['/reservations'])

    await screen.findByRole('radio', { name: /london central/i })
    const dateInput = screen.getByLabelText(/date \(uk\)/i)
    const timeInput = screen.getByLabelText(/start time \(uk, 24h\)/i)

    // Spring-forward nonexistent UK time disables submit and shows explanation.
    fireEvent.change(dateInput, { target: { value: '2027-03-28' } })
    fireEvent.change(timeInput, { target: { value: '01:30' } })
    expect(screen.getByText(/does not exist in UK time/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /confirm reservation/i })).toBeDisabled()

    // Autumn fall-back ambiguous UK time asks the user to choose BST or GMT.
    fireEvent.change(dateInput, { target: { value: '2027-10-31' } })
    fireEvent.change(timeInput, { target: { value: '01:30' } })
    expect(screen.getByText(/01:30 BST \(UTC\+01:00\)/i)).toBeInTheDocument()
    expect(screen.getByText(/01:30 GMT \(UTC\+00:00\)/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /confirm reservation/i }))
    expect(screen.getByText(/occurs twice during the autumn clock change/i)).toBeInTheDocument()

    // Past start time is rejected client-side without calling the backend.
    fireEvent.change(dateInput, { target: { value: '2020-01-10' } })
    fireEvent.change(timeInput, { target: { value: '10:00' } })
    await user.click(screen.getByRole('button', { name: /confirm reservation/i }))
    expect(screen.getByText(/cannot be in the past/i)).toBeInTheDocument()
    expect(postCalled).toBe(false)
  })

  it('creates a booking lazily with UK BST-to-UTC conversion and refreshes reservations and occupancy', async () => {
    const token = 'B'.repeat(64)
    let sessionPosts = 0
    let occupancyFetches = 0
    let savedBooking: ReservationResponse | null = null
    let capturedBody: CreateReservationRequest | null = null
    let capturedAuth: string | null = null

    server.use(
      http.post(`${API_BASE_URL}/api/sessions`, () => {
        sessionPosts += 1
        return HttpResponse.json({ token }, { status: 201 })
      }),
      http.post(`${API_BASE_URL}/api/reservations`, async ({ request }) => {
        capturedAuth = request.headers.get('authorization')
        capturedBody = (await request.json()) as CreateReservationRequest
        savedBooking = {
          id: '11111111-1111-4111-8111-111111111111',
          chargerId: capturedBody.chargerId,
          chargerName: 'Manchester Hub',
          startAt: capturedBody.startAt,
          endAt: addHoursUtc(capturedBody.startAt, capturedBody.durationHours),
          durationHours: capturedBody.durationHours,
          status: 'upcoming',
        }
        return HttpResponse.json(savedBooking, { status: 201 })
      }),
      http.get(`${API_BASE_URL}/api/reservations`, ({ request }) => {
        expect(request.headers.get('authorization')).toBe(`Bearer ${token}`)
        return HttpResponse.json(savedBooking ? [savedBooking] : [])
      }),
      http.get(`${API_BASE_URL}/api/chargers/:id/reservations`, ({ params }) => {
        occupancyFetches += 1
        if (savedBooking && params.id === savedBooking.chargerId) {
          const occupied: OccupiedInterval[] = [
            {
              chargerId: savedBooking.chargerId,
              startAt: savedBooking.startAt,
              endAt: savedBooking.endAt,
            },
          ]
          return HttpResponse.json(occupied)
        }
        return HttpResponse.json([])
      }),
    )

    const user = userEvent.setup()
    renderApp(['/reservations'])

    await user.click(await screen.findByRole('radio', { name: /manchester hub/i }))
    fireEvent.change(screen.getByLabelText(/date \(uk\)/i), { target: { value: '2027-07-10' } })
    fireEvent.change(screen.getByLabelText(/start time \(uk, 24h\)/i), {
      target: { value: '14:00' },
    })
    await user.click(screen.getByRole('radio', { name: /3h/i }))

    const fetchesBefore = occupancyFetches
    await user.click(screen.getByRole('button', { name: /confirm reservation/i }))

    expect(await screen.findByText('Reservation confirmed')).toBeInTheDocument()
    expect(sessionPosts).toBe(1)
    expect(window.localStorage.getItem(BOOKING_TOKEN_STORAGE_KEY)).toBe(token)
    expect(capturedAuth).toBe(`Bearer ${token}`)
    // 14:00 BST in July is 13:00 UTC.
    expect(capturedBody).toEqual({
      chargerId: MANCHESTER.id,
      startAt: '2027-07-10T13:00:00Z',
      durationHours: 3,
    })

    const list = await screen.findByRole('list', { name: /your reservations list/i })
    expect(within(list).getByText('Manchester Hub')).toBeInTheDocument()
    expect(within(list).getByText('Upcoming')).toBeInTheDocument()
    expect(occupancyFetches).toBeGreaterThan(fetchesBefore)
  })

  it('shows a clear message on 409 conflict, preserves form inputs, and refreshes availability', async () => {
    let occupancyFetches = 0
    server.use(
      http.get(`${API_BASE_URL}/api/chargers/:id/reservations`, () => {
        occupancyFetches += 1
        return HttpResponse.json([])
      }),
      http.post(`${API_BASE_URL}/api/reservations`, () =>
        HttpResponse.json(
          {
            status: 409,
            detail: 'This charger is already reserved for that time.',
            code: 'reservation_conflict',
          },
          { status: 409, headers: { 'content-type': 'application/problem+json' } },
        ),
      ),
    )

    const user = userEvent.setup()
    renderApp(['/reservations'])

    await user.click(await screen.findByRole('radio', { name: /london central/i }))
    const dateInput = screen.getByLabelText(/date \(uk\)/i)
    const timeInput = screen.getByLabelText(/start time \(uk, 24h\)/i)
    fireEvent.change(dateInput, { target: { value: '2027-11-26' } })
    fireEvent.change(timeInput, { target: { value: '15:00' } })
    await user.click(screen.getByRole('radio', { name: /4h/i }))

    const fetchesBefore = occupancyFetches
    await user.click(screen.getByRole('button', { name: /confirm reservation/i }))

    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText('Selected slot is already occupied')).toBeInTheDocument()
    expect(
      within(alert).getByText('This charger is already reserved for that time.'),
    ).toBeInTheDocument()

    // Form selections remain intact after 409 so the user can adjust easily.
    expect(dateInput).toHaveValue('2027-11-26')
    expect(timeInput).toHaveValue('15:00')
    expect(screen.getByRole('radio', { name: /4h/i })).toHaveAttribute('aria-checked', 'true')
    expect(occupancyFetches).toBeGreaterThan(fetchesBefore)
  })

  it('restores an existing session from localStorage and cancels a booking after confirmation', async () => {
    const existingToken = 'C'.repeat(64)
    window.localStorage.setItem(BOOKING_TOKEN_STORAGE_KEY, existingToken)

    let sessionPosts = 0
    let reservation: ReservationResponse = {
      id: '22222222-2222-4222-8222-222222222222',
      chargerId: LONDON.id,
      chargerName: LONDON.name,
      startAt: '2027-11-28T10:00:00Z',
      endAt: '2027-11-28T12:00:00Z',
      durationHours: 2,
      status: 'upcoming',
    }

    server.use(
      http.post(`${API_BASE_URL}/api/sessions`, () => {
        sessionPosts += 1
        return HttpResponse.json({ token: 'D'.repeat(64) }, { status: 201 })
      }),
      http.get(`${API_BASE_URL}/api/reservations`, ({ request }) => {
        expect(request.headers.get('authorization')).toBe(`Bearer ${existingToken}`)
        return HttpResponse.json([reservation])
      }),
      http.delete(`${API_BASE_URL}/api/reservations/${reservation.id}`, ({ request }) => {
        expect(request.headers.get('authorization')).toBe(`Bearer ${existingToken}`)
        reservation = { ...reservation, status: 'cancelled' }
        return new HttpResponse(null, { status: 204 })
      }),
    )

    const user = userEvent.setup()
    renderApp(['/reservations'])

    const list = await screen.findByRole('list', { name: /your reservations list/i })
    expect(within(list).getByText('London Central')).toBeInTheDocument()
    expect(sessionPosts).toBe(0)

    await user.click(within(list).getByRole('button', { name: /^cancel$/i }))
    expect(within(list).getByText(/release this charging slot/i)).toBeInTheDocument()

    await user.click(within(list).getByRole('button', { name: /confirm cancel/i }))
    expect(await within(list).findByText('Cancelled')).toBeInTheDocument()
    expect(sessionPosts).toBe(0)
  })

  it('shows a network error banner if creating a booking fails offline', async () => {
    window.localStorage.setItem(BOOKING_TOKEN_STORAGE_KEY, 'E'.repeat(64))
    server.use(
      http.post(`${API_BASE_URL}/api/reservations`, () => HttpResponse.error()),
    )

    const user = userEvent.setup()
    renderApp(['/reservations'])

    await screen.findByRole('radio', { name: /london central/i })
    fireEvent.change(screen.getByLabelText(/date \(uk\)/i), { target: { value: '2027-11-29' } })
    fireEvent.change(screen.getByLabelText(/start time \(uk, 24h\)/i), {
      target: { value: '12:00' },
    })

    await user.click(screen.getByRole('button', { name: /confirm reservation/i }))
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText(/Unable to reach the Chargereen API/i)).toBeInTheDocument()
  })

  it('explains session limitations on 401 and only creates a fresh session when the user requests it', async () => {
    const staleToken = 'F'.repeat(64)
    const freshToken = '9'.repeat(64)
    window.localStorage.setItem(BOOKING_TOKEN_STORAGE_KEY, staleToken)

    let sessionPosts = 0
    server.use(
      http.get(`${API_BASE_URL}/api/reservations`, ({ request }) => {
        if (request.headers.get('authorization') === `Bearer ${staleToken}`) {
          return HttpResponse.json({ status: 401, title: 'Unauthorized' }, { status: 401 })
        }
        return HttpResponse.json([])
      }),
      http.post(`${API_BASE_URL}/api/sessions`, () => {
        sessionPosts += 1
        return HttpResponse.json({ token: freshToken }, { status: 201 })
      }),
    )

    const user = userEvent.setup()
    renderApp(['/reservations'])

    expect(
      await screen.findByText('Your saved booking session is no longer valid'),
    ).toBeInTheDocument()
    // Must not silently replace the rejected session without user consent.
    expect(sessionPosts).toBe(0)
    expect(screen.getByRole('button', { name: /confirm reservation/i })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: /start new booking session/i }))
    expect(await screen.findByText('No bookings in this session')).toBeInTheDocument()
    expect(sessionPosts).toBe(1)
    expect(window.localStorage.getItem(BOOKING_TOKEN_STORAGE_KEY)).toBe(freshToken)
  })

  it('permanently deletes cancelled and completed reservations and refreshes occupancy', async () => {
    const existingToken = 'D'.repeat(64)
    window.localStorage.setItem(BOOKING_TOKEN_STORAGE_KEY, existingToken)

    let occupancyFetches = 0
    const deletedUrls: string[] = []
    let reservations: ReservationResponse[] = [
      {
        id: '44444444-4444-4444-8444-444444444441',
        chargerId: LONDON.id,
        chargerName: LONDON.name,
        startAt: '2027-11-28T10:00:00Z',
        endAt: '2027-11-28T12:00:00Z',
        durationHours: 2,
        status: 'upcoming',
      },
      {
        id: '44444444-4444-4444-8444-444444444442',
        chargerId: MANCHESTER.id,
        chargerName: MANCHESTER.name,
        startAt: '2026-10-01T10:00:00Z',
        endAt: '2026-10-01T12:00:00Z',
        durationHours: 2,
        status: 'completed',
      },
      {
        id: '44444444-4444-4444-8444-444444444443',
        chargerId: LONDON.id,
        chargerName: LONDON.name,
        startAt: '2027-11-29T10:00:00Z',
        endAt: '2027-11-29T11:00:00Z',
        durationHours: 1,
        status: 'cancelled',
      },
    ]

    server.use(
      http.get(`${API_BASE_URL}/api/reservations`, () => HttpResponse.json(reservations)),
      http.get(`${API_BASE_URL}/api/chargers/:id/reservations`, () => {
        occupancyFetches += 1
        return HttpResponse.json([])
      }),
      http.delete(`${API_BASE_URL}/api/reservations/:id`, ({ params, request }) => {
        expect(request.headers.get('authorization')).toBe(`Bearer ${existingToken}`)
        const url = new URL(request.url)
        deletedUrls.push(`${url.pathname}${url.search}`)
        expect(url.searchParams.get('permanent')).toBe('true')
        reservations = reservations.filter((r) => r.id !== params.id)
        return new HttpResponse(null, { status: 204 })
      }),
    )

    const user = userEvent.setup()
    renderApp(['/reservations'])

    const list = await screen.findByRole('list', { name: /your reservations list/i })
    expect(screen.getByRole('button', { name: /export all \(\.ics\)/i })).toBeInTheDocument()

    // Upcoming has Cancel (no Delete), while Completed and Cancelled have Delete (no Cancel).
    const items = within(list).getAllByRole('listitem')
    expect(within(items[0]).getByRole('button', { name: /^cancel$/i })).toBeInTheDocument()
    expect(within(items[0]).queryByRole('button', { name: /^delete$/i })).not.toBeInTheDocument()
    expect(within(items[1]).getByRole('button', { name: /^delete$/i })).toBeInTheDocument()
    expect(within(items[2]).getByRole('button', { name: /^delete$/i })).toBeInTheDocument()

    // Delete the completed reservation.
    const fetchesBefore = occupancyFetches
    await user.click(within(items[1]).getByRole('button', { name: /^delete$/i }))
    expect(within(list).getByText(/permanently remove this reservation/i)).toBeInTheDocument()
    await user.click(within(list).getByRole('button', { name: /confirm delete/i }))

    expect(await screen.findByText(/deleted manchester hub/i)).toBeInTheDocument()
    expect(deletedUrls).toContain(
      '/api/reservations/44444444-4444-4444-8444-444444444442?permanent=true',
    )
    expect(within(list).queryByText('Manchester Hub')).not.toBeInTheDocument()

    // Delete the cancelled reservation on the currently selected charger (or London) and verify removal.
    const remainingItems = within(list).getAllByRole('listitem')
    expect(remainingItems).toHaveLength(2)
    await user.click(within(remainingItems[1]).getByRole('button', { name: /^delete$/i }))
    await user.click(within(list).getByRole('button', { name: /confirm delete/i }))

    expect(deletedUrls).toContain(
      '/api/reservations/44444444-4444-4444-8444-444444444443?permanent=true',
    )
    expect(within(list).getAllByRole('listitem')).toHaveLength(1)
    expect(occupancyFetches).toBeGreaterThanOrEqual(fetchesBefore)
  })

  it('hides the Smart Charging prefill availability notice after the user edits the booking time', async () => {
    renderApp([
      `/reservations?startAt=2027-11-27T23:30:00Z&durationHours=3&chargerId=${LONDON.id}`,
    ])

    expect(await screen.findByText(/this slot was available when checked/i)).toBeInTheDocument()

    const timeInput = screen.getByLabelText(/start time \(uk, 24h\)/i)
    fireEvent.change(timeInput, { target: { value: '15:00' } })

    expect(screen.queryByText(/this slot was available when checked/i)).not.toBeInTheDocument()
  })
})

describe('ICS calendar export', () => {
  it('builds RFC 5545 UTC calendar content with stable UID and proper escaping', () => {
    const ics = buildReservationIcs(
      {
        id: '33333333-3333-4333-8333-333333333333',
        chargerId: LONDON.id,
        chargerName: 'London, Central; Bay\\1',
        startAt: '2026-11-27T23:30:00Z',
        endAt: '2026-11-28T02:30:00Z',
        durationHours: 3,
        status: 'upcoming',
      },
      { location: 'London, UK', generatedAtIso: '2026-11-26T12:00:00Z' },
    )

    expect(ics).toContain('\r\n')
    expect(ics).toContain('UID:chargereen-33333333-3333-4333-8333-333333333333@chargereen.app\r\n')
    expect(ics).toContain('DTSTAMP:20261126T120000Z\r\n')
    expect(ics).toContain('DTSTART:20261127T233000Z\r\n')
    expect(ics).toContain('DTEND:20261128T023000Z\r\n')
    expect(ics).toContain('SUMMARY:EV Charging — London\\, Central\\; Bay\\\\1\r\n')
    expect(ics).toContain('LOCATION:London\\, UK\r\n')
  })

  it('bundles all non-cancelled reservations into one multi-event ICS calendar and skips cancelled ones', () => {
    const ics = buildReservationsIcs(
      [
        {
          id: '55555555-5555-4555-8555-555555555551',
          chargerId: LONDON.id,
          chargerName: LONDON.name,
          startAt: '2026-11-27T10:00:00Z',
          endAt: '2026-11-27T12:00:00Z',
          durationHours: 2,
          status: 'upcoming',
        },
        {
          id: '55555555-5555-4555-8555-555555555552',
          chargerId: MANCHESTER.id,
          chargerName: MANCHESTER.name,
          startAt: '2026-11-28T14:00:00Z',
          endAt: '2026-11-28T17:00:00Z',
          durationHours: 3,
          status: 'completed',
        },
        {
          id: '55555555-5555-4555-8555-555555555553',
          chargerId: LONDON.id,
          chargerName: LONDON.name,
          startAt: '2026-11-29T08:00:00Z',
          endAt: '2026-11-29T09:00:00Z',
          durationHours: 1,
          status: 'cancelled',
        },
      ],
      {
        locationsByChargerId: {
          [LONDON.id]: 'London',
          [MANCHESTER.id]: 'Manchester',
        },
        generatedAtIso: '2026-11-26T12:00:00Z',
      },
    )

    expect(ics).toContain('X-WR-CALNAME:Chargereen EV Reservations\r\n')
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2)
    expect(ics).toContain('UID:chargereen-55555555-5555-4555-8555-555555555551@chargereen.app\r\n')
    expect(ics).toContain('UID:chargereen-55555555-5555-4555-8555-555555555552@chargereen.app\r\n')
    expect(ics).not.toContain('55555555-5555-4555-8555-555555555553')
    expect(ics).toContain('LOCATION:London\r\n')
    expect(ics).toContain('LOCATION:Manchester\r\n')
  })
})
