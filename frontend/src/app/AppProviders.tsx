import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { ThemeProvider } from '../lib/theme'

export function createAppQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  })
}

export function AppProviders({
  children,
  client,
}: {
  children: ReactNode
  client?: QueryClient
}) {
  const [defaultClient] = useState(createAppQueryClient)
  return (
    <ThemeProvider>
      <QueryClientProvider client={client ?? defaultClient}>{children}</QueryClientProvider>
    </ThemeProvider>
  )
}
