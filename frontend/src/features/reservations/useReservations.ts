import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ApiError,
  apiDelete,
  apiGet,
  apiPost,
  type ChargerResponse,
  type CreateReservationRequest,
  type OccupiedInterval,
  queryKeys,
  type ReservationResponse,
} from '../../lib/api'
import { useBookingSession } from '../../lib/bookingSession'

export function useChargers() {
  return useQuery({
    queryKey: queryKeys.chargers,
    queryFn: ({ signal }) => apiGet<ChargerResponse[]>('/api/chargers', signal),
    staleTime: 5 * 60_000,
  })
}

export function useChargerOccupancy(
  chargerId: string | null,
  fromUtc: string | null,
  toUtc: string | null,
) {
  return useQuery({
    queryKey:
      chargerId && fromUtc && toUtc
        ? queryKeys.chargerOccupancy(chargerId, fromUtc, toUtc)
        : ['chargers', 'occupancy', 'idle'],
    enabled: Boolean(chargerId && fromUtc && toUtc),
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ from: fromUtc!, to: toUtc! })
      return apiGet<OccupiedInterval[]>(
        `/api/chargers/${chargerId}/reservations?${params.toString()}`,
        signal,
      )
    },
    staleTime: 15_000,
    refetchInterval: 60_000,
  })
}

export function useOwnReservations() {
  const { token, sessionRejected, markSessionRejected } = useBookingSession()

  return useQuery({
    queryKey: [...queryKeys.reservations, token],
    enabled: Boolean(token) && !sessionRejected,
    retry: (failureCount, error) => {
      if (error instanceof ApiError && error.status === 401) return false
      return failureCount < 1
    },
    queryFn: async ({ signal }) => {
      try {
        return await apiGet<ReservationResponse[]>('/api/reservations', signal, token!)
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          markSessionRejected()
        }
        throw error
      }
    },
  })
}

export function useCreateReservation() {
  const queryClient = useQueryClient()
  const { ensureSession, markSessionRejected } = useBookingSession()

  return useMutation({
    retry: false,
    mutationFn: async (request: CreateReservationRequest) => {
      const activeToken = await ensureSession()
      try {
        return await apiPost<ReservationResponse>('/api/reservations', request, {
          token: activeToken,
        })
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          markSessionRejected()
        } else if (error instanceof ApiError && error.status === 409) {
          void queryClient.invalidateQueries({
            queryKey: queryKeys.chargerOccupancyRoot(request.chargerId),
          })
          void queryClient.invalidateQueries({
            queryKey: queryKeys.optimalChargingRoot,
          })
        }
        throw error
      }
    },
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.reservations })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.chargerOccupancyRoot(created.chargerId),
      })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.optimalChargingRoot,
      })
    },
  })
}

export function useCancelReservation() {
  const queryClient = useQueryClient()
  const { token, sessionRejected, markSessionRejected } = useBookingSession()

  return useMutation({
    retry: false,
    mutationFn: async ({ id }: { id: string; chargerId: string }) => {
      if (!token || sessionRejected) {
        markSessionRejected()
        throw new ApiError({
          status: 401,
          code: 'session_rejected',
          message: 'Your booking session is no longer active.',
        })
      }
      try {
        await apiDelete(`/api/reservations/${id}`, { token })
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          markSessionRejected()
        }
        throw error
      }
    },
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.reservations })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.chargerOccupancyRoot(variables.chargerId),
      })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.optimalChargingRoot,
      })
    },
  })
}

export function useDeleteReservation() {
  const queryClient = useQueryClient()
  const { token, sessionRejected, markSessionRejected } = useBookingSession()

  return useMutation({
    retry: false,
    mutationFn: async ({ id }: { id: string; chargerId: string }) => {
      if (!token || sessionRejected) {
        markSessionRejected()
        throw new ApiError({
          status: 401,
          code: 'session_rejected',
          message: 'Your booking session is no longer active.',
        })
      }
      try {
        await apiDelete(`/api/reservations/${id}?permanent=true`, { token })
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          markSessionRejected()
        }
        throw error
      }
    },
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.reservations })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.chargerOccupancyRoot(variables.chargerId),
      })
    },
  })
}
