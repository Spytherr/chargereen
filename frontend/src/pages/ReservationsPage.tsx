import { ArrowLeft, CalendarClock, Sparkles } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui'
import { formatUkDateTime } from '../lib/ukTime'

export function ReservationsPage() {
  const [searchParams] = useSearchParams()
  const preselectedStart = searchParams.get('startAt')
  const preselectedHours = searchParams.get('durationHours')
  const validStart =
    preselectedStart && !Number.isNaN(Date.parse(preselectedStart)) ? preselectedStart : null

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <Badge variant="default">
          <CalendarClock className="h-3.5 w-3.5 text-emerald-brand" aria-hidden="true" />
          EV Charger Booking
        </Badge>
        <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          Charger Reservations
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-ink-muted sm:text-base">
          Select a demo UK charger, reserve a 1–6 hour slot, inspect live occupancy on the
          calendar, and manage your bookings.
        </p>
      </section>

      {validStart && (
        <Card className="border-emerald-border bg-emerald-soft/45">
          <CardContent className="flex flex-col gap-2 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-emerald-brand-active uppercase">
                <Sparkles className="h-3.5 w-3.5 text-emerald-brand" aria-hidden="true" />
                Pre-selected from Smart Charging
              </p>
              <p className="text-sm font-semibold text-ink tabular-nums">
                Start: {formatUkDateTime(validStart)}
                {preselectedHours ? ` · Duration: ${preselectedHours}h` : ''}
              </p>
            </div>
            <Badge variant="emerald">Ready for booking form</Badge>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Booking form &amp; availability calendar coming in Stage 5</CardTitle>
          <CardDescription>
            The reservations API, anonymous booking sessions, and PostgreSQL overlap protection are
            ready on the backend. The interactive booking form, occupancy calendar, and reservation
            list will be connected here next.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Link
            to="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border-strong bg-surface px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-surface-subtle"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to UK Energy Mix
          </Link>
          <Link
            to="/smart-charging"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-brand px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-brand-hover"
          >
            Explore Smart Charging
          </Link>
        </CardContent>
      </Card>
    </div>
  )
}
