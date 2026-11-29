import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  Moon,
  RefreshCw,
  Trash2,
  XCircle,
} from 'lucide-react'
import { useState } from 'react'
import {
  AlertBanner,
  Badge,
  type BadgeVariant,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
} from '../../components/ui'
import {
  type ChargerResponse,
  getErrorMessage,
  type ReservationResponse,
  type ReservationStatus,
} from '../../lib/api'
import { useBookingSession } from '../../lib/bookingSession'
import { cn } from '../../lib/cn'
import { downloadAllReservationsIcs, downloadReservationIcs } from '../../lib/icsExport'
import {
  crossesUkMidnight,
  formatUkDateFromInstant,
  formatUkTimeWithZone,
} from '../../lib/ukTime'
import {
  useCancelReservation,
  useDeleteReservation,
  useOwnReservations,
} from './useReservations'

const STATUS_META: Record<ReservationStatus, { label: string; variant: BadgeVariant }> = {
  upcoming: { label: 'Upcoming', variant: 'emerald' },
  inProgress: { label: 'In progress', variant: 'amber' },
  completed: { label: 'Completed', variant: 'default' },
  cancelled: { label: 'Cancelled', variant: 'default' },
}

type ConfirmAction = { id: string; kind: 'cancel' | 'delete' }

export function ReservationsList({ chargers = [] }: { chargers?: ChargerResponse[] }) {
  const { token, sessionRejected } = useBookingSession()
  const { data, isPending, isFetching, isError, error, refetch } = useOwnReservations()
  const cancelMutation = useCancelReservation()
  const deleteMutation = useDeleteReservation()

  const [confirming, setConfirming] = useState<ConfirmAction | null>(null)
  const [actionFeedback, setActionFeedback] = useState<string | null>(null)

  const exportableReservations = (data ?? []).filter((r) => r.status !== 'cancelled')

  async function handleConfirmCancel(reservation: ReservationResponse) {
    setActionFeedback(null)
    try {
      await cancelMutation.mutateAsync({ id: reservation.id, chargerId: reservation.chargerId })
      setConfirming(null)
      setActionFeedback(
        `Cancelled ${reservation.chargerName} (${formatUkDateFromInstant(reservation.startAt)}, ${formatUkTimeWithZone(reservation.startAt)}).`,
      )
    } catch {
      // Displayed via cancelMutation.error.
    }
  }

  async function handleConfirmDelete(reservation: ReservationResponse) {
    setActionFeedback(null)
    try {
      await deleteMutation.mutateAsync({ id: reservation.id, chargerId: reservation.chargerId })
      setConfirming(null)
      setActionFeedback(
        `Deleted ${reservation.chargerName} (${formatUkDateFromInstant(reservation.startAt)}, ${formatUkTimeWithZone(reservation.startAt)}) from your history.`,
      )
    } catch {
      // Displayed via deleteMutation.error.
    }
  }

  return (
    <Card>
      <CardHeader className="border-b border-border/70">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Your Reservations</CardTitle>
            <CardDescription>Bookings saved in this browser session.</CardDescription>
          </div>
          {token && !sessionRejected && (
            <div className="flex flex-wrap items-center gap-2">
              {exportableReservations.length > 0 && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => downloadAllReservationsIcs(exportableReservations, chargers)}
                  title={`Download ${exportableReservations.length} non-cancelled ${exportableReservations.length === 1 ? 'reservation' : 'reservations'} as a single .ics calendar file`}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export all (.ics)
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void refetch()}
                disabled={isFetching}
              >
                <RefreshCw
                  className={isFetching ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'}
                  aria-hidden="true"
                />
                Refresh
              </Button>
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {actionFeedback && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-start gap-2 rounded-xl border border-emerald-border bg-emerald-soft/75 px-3.5 py-2.5 text-xs font-medium text-emerald-ink"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>{actionFeedback}</p>
          </div>
        )}

        {cancelMutation.isError && (
          <AlertBanner
            variant="danger"
            title="Could not cancel reservation"
            message={getErrorMessage(
              cancelMutation.error,
              'The reservation could not be cancelled. Please refresh and try again.',
            )}
          />
        )}

        {deleteMutation.isError && (
          <AlertBanner
            variant="danger"
            title="Could not delete reservation"
            message={getErrorMessage(
              deleteMutation.error,
              'The reservation could not be removed. Please refresh and try again.',
            )}
          />
        )}

        {sessionRejected ? (
          <div className="rounded-xl border border-dashed border-border-strong bg-canvas/60 p-6 text-center">
            <p className="text-sm font-semibold text-ink">Booking session expired</p>
            <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-ink-muted">
              Start a new booking session using the notice at the top of this page to view or
              create reservations.
            </p>
          </div>
        ) : !token ? (
          <div className="rounded-xl border border-dashed border-border-strong bg-canvas/60 p-6 text-center">
            <CalendarClock className="mx-auto h-7 w-7 text-ink-subtle" aria-hidden="true" />
            <p className="mt-2.5 text-sm font-semibold text-ink">No reservations yet</p>
            <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-ink-muted">
              Create your first booking using the form. An anonymous booking session will be
              started automatically and remembered in this browser.
            </p>
          </div>
        ) : isPending ? (
          <div aria-busy="true" className="space-y-3">
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-20 w-full rounded-xl" />
          </div>
        ) : isError ? (
          <AlertBanner
            variant="danger"
            title="Unable to load your reservations"
            message={getErrorMessage(
              error,
              'Could not reach the reservations service. Please try again.',
            )}
            onRetry={() => void refetch()}
          />
        ) : !data || data.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border-strong bg-canvas/60 p-6 text-center">
            <p className="text-sm font-semibold text-ink">No bookings in this session</p>
            <p className="mt-1 text-xs text-ink-muted">
              Any reservation you create will appear here with its live status and cancellation
              controls.
            </p>
          </div>
        ) : (
          <ul aria-label="Your reservations list" className="space-y-3">
            {data.map((reservation) => {
              const meta = STATUS_META[reservation.status]
              const canCancel =
                reservation.status === 'upcoming' || reservation.status === 'inProgress'
              const canDelete =
                reservation.status === 'cancelled' || reservation.status === 'completed'
              const isConfirmingCancel =
                confirming?.id === reservation.id && confirming.kind === 'cancel'
              const isConfirmingDelete =
                confirming?.id === reservation.id && confirming.kind === 'delete'
              const isConfirming = isConfirmingCancel || isConfirmingDelete
              const isCancelled = reservation.status === 'cancelled'
              const isOvernight = crossesUkMidnight(reservation.startAt, reservation.endAt)

              return (
                <li
                  key={reservation.id}
                  className={cn(
                    'rounded-xl border border-border bg-canvas/70 p-4 transition-colors',
                    isCancelled && 'opacity-75',
                  )}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3
                          className={cn(
                            'text-sm font-bold text-ink',
                            isCancelled && 'line-through',
                          )}
                        >
                          {reservation.chargerName}
                        </h3>
                        <Badge variant={meta.variant}>{meta.label}</Badge>
                        {isOvernight && (
                          <Badge variant="default">
                            <Moon className="h-3 w-3 text-emerald-brand" aria-hidden="true" />
                            Overnight
                          </Badge>
                        )}
                      </div>

                      <p className="inline-flex flex-wrap items-center gap-1.5 text-xs font-medium text-ink-muted tabular-nums">
                        <Clock className="h-3.5 w-3.5 text-emerald-brand" aria-hidden="true" />
                        <span>
                          {formatUkDateFromInstant(reservation.startAt)},{' '}
                          {formatUkTimeWithZone(reservation.startAt)}
                        </span>
                        <span aria-hidden="true">→</span>
                        <span>
                          {isOvernight
                            ? `${formatUkDateFromInstant(reservation.endAt)}, `
                            : ''}
                          {formatUkTimeWithZone(reservation.endAt)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{reservation.durationHours}h</span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 self-start">
                      {!isCancelled && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            const location = chargers.find(
                              (c) => c.id === reservation.chargerId,
                            )?.location
                            downloadReservationIcs(reservation, location)
                          }}
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          Export .ics
                        </Button>
                      )}
                      {canCancel && !isConfirming && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setConfirming({ id: reservation.id, kind: 'cancel' })
                            cancelMutation.reset()
                            deleteMutation.reset()
                          }}
                          className="shrink-0"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Cancel
                        </Button>
                      )}
                      {canDelete && !isConfirming && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setConfirming({ id: reservation.id, kind: 'delete' })
                            cancelMutation.reset()
                            deleteMutation.reset()
                          }}
                          className="shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Delete
                        </Button>
                      )}
                    </div>
                  </div>

                  {isConfirmingCancel && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger-border bg-danger-soft/75 px-3 py-2 text-xs text-danger-ink">
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        Release this charging slot?
                      </span>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setConfirming(null)}
                          disabled={cancelMutation.isPending}
                        >
                          Keep
                        </Button>
                        <button
                          type="button"
                          disabled={cancelMutation.isPending}
                          onClick={() => void handleConfirmCancel(reservation)}
                          className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-lg bg-danger-solid px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-55"
                        >
                          {cancelMutation.isPending ? 'Cancelling…' : 'Confirm cancel'}
                        </button>
                      </div>
                    </div>
                  )}

                  {isConfirmingDelete && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger-border bg-danger-soft/75 px-3 py-2 text-xs text-danger-ink">
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        Permanently remove this reservation?
                      </span>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setConfirming(null)}
                          disabled={deleteMutation.isPending}
                        >
                          Keep
                        </Button>
                        <button
                          type="button"
                          disabled={deleteMutation.isPending}
                          onClick={() => void handleConfirmDelete(reservation)}
                          className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-lg bg-danger-solid px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-55"
                        >
                          {deleteMutation.isPending ? 'Deleting…' : 'Confirm delete'}
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
