import { Navigate, Route, Routes } from 'react-router-dom'
import { DashboardPage } from '../pages/DashboardPage'
import { ReservationsPage } from '../pages/ReservationsPage'
import { SmartChargingPage } from '../pages/SmartChargingPage'
import { Layout } from './Layout'

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<DashboardPage />} />
        <Route path="smart-charging" element={<SmartChargingPage />} />
        <Route path="reservations" element={<ReservationsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
