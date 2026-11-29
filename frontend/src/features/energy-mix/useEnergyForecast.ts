import { useQuery } from '@tanstack/react-query'
import { apiGet, type EnergyForecastResponse, queryKeys } from '../../lib/api'

export function useEnergyForecast() {
  return useQuery({
    queryKey: queryKeys.energyForecast,
    queryFn: ({ signal }) => apiGet<EnergyForecastResponse>('/api/energy/forecast', signal),
    refetchInterval: 5 * 60_000,
  })
}
