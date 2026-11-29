import { useQuery } from '@tanstack/react-query'
import {
  apiGet,
  type OptimalChargingResponse,
  queryKeys,
  SMART_AVAILABILITY_ANY,
  SMART_AVAILABILITY_GRID_ONLY,
} from '../../lib/api'

export function useOptimalCharging(hours: number, availabilityMode: string) {
  const checksAvailability = availabilityMode !== SMART_AVAILABILITY_GRID_ONLY

  return useQuery({
    queryKey: queryKeys.optimalCharging(hours, availabilityMode),
    staleTime: checksAvailability ? 0 : 60_000,
    refetchOnMount: checksAvailability ? 'always' : true,
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ hours: String(hours) })
      if (availabilityMode === SMART_AVAILABILITY_ANY) {
        params.set('availableOnly', 'true')
      } else if (availabilityMode !== SMART_AVAILABILITY_GRID_ONLY) {
        params.set('chargerId', availabilityMode)
      }
      return apiGet<OptimalChargingResponse>(`/api/charging/optimal?${params.toString()}`, signal)
    },
  })
}
