import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Card, Skeleton } from '../components/ui'
import { HomePage } from '../pages/HomePage'
import { Layout } from './Layout'

const DashboardPage = lazy(() =>
  import('../pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
)
const SmartChargingPage = lazy(() =>
  import('../pages/SmartChargingPage').then((m) => ({ default: m.SmartChargingPage })),
)
const ReservationsPage = lazy(() =>
  import('../pages/ReservationsPage').then((m) => ({ default: m.ReservationsPage })),
)

function RouteFallback() {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-6 pt-2">
      <div className="mx-auto flex w-full max-w-md flex-col items-center gap-2">
        <Skeleton className="h-8 w-52 max-w-full" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {[0, 1, 2].map((index) => (
          <Card key={index} className="space-y-3 p-6">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-10 w-32" />
            <Skeleton className="h-3 w-full rounded-full" />
          </Card>
        ))}
      </div>
    </div>
  )
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route
          index
          element={
            <Suspense fallback={<RouteFallback />}>
              <DashboardPage />
            </Suspense>
          }
        />
        <Route path="home" element={<HomePage />} />
        <Route
          path="smart-charging"
          element={
            <Suspense fallback={<RouteFallback />}>
              <SmartChargingPage />
            </Suspense>
          }
        />
        <Route
          path="reservations"
          element={
            <Suspense fallback={<RouteFallback />}>
              <ReservationsPage />
            </Suspense>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
