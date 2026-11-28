import { useQuery } from '@tanstack/react-query'
import { apiGet, type OptimalChargingResponse, queryKeys } from '../../lib/api'

export function useOptimalCharging(hours: number) {
  return useQuery({
    queryKey: queryKeys.optimalCharging(hours),
    queryFn: ({ signal }) =>
      apiGet<OptimalChargingResponse>(`/api/charging/optimal?hours=${hours}`, signal),
  })
}
