import { useQuery } from '@tanstack/react-query'
import { apiGet, type DailyEnergyResponse, queryKeys } from '../../lib/api'

export function useDailyEnergy() {
  return useQuery({
    queryKey: queryKeys.dailyEnergy,
    queryFn: ({ signal }) => apiGet<DailyEnergyResponse>('/api/energy/daily', signal),
    refetchInterval: 5 * 60_000,
  })
}
