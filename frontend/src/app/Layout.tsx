import { BarChart3, CalendarClock, Clock, Zap } from 'lucide-react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { cn } from '../lib/cn'

const navItems = [
  { to: '/', label: 'Dashboard', icon: BarChart3, end: true },
  { to: '/smart-charging', label: 'Smart Charging', icon: Zap, end: false },
  { to: '/reservations', label: 'Reservations', icon: CalendarClock, end: false },
] as const

export function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-emerald-brand focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-border/90 bg-canvas/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <Link
            to="/"
            aria-label="Chargereen"
            className="rounded-lg font-[var(--font-display)] text-xl font-extrabold tracking-tight transition-opacity hover:opacity-85 sm:text-2xl"
          >
            <span aria-hidden="true">
              <span className="text-slate-900">Char</span>
              <span className="text-emerald-brand">g</span>
              <span className="text-slate-900">e</span>
              <span className="text-emerald-brand">reen</span>
            </span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1 rounded-full border border-border bg-surface p-1 shadow-[0_1px_2px_rgba(12,38,32,0.04)] md:flex"
          >
            {navItems.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    'inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors',
                    isActive
                      ? 'bg-emerald-brand text-white shadow-xs'
                      : 'text-ink-muted hover:bg-surface-subtle hover:text-ink',
                  )
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center">
            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-subtle px-2.5 py-1 text-xs font-medium text-ink-muted"
              title="All forecast dates and charging windows are displayed in UK time (Europe/London)"
            >
              <Clock className="h-3.5 w-3.5 text-emerald-brand" aria-hidden="true" />
              <span className="hidden sm:inline">UK Time (Europe/London)</span>
              <span className="sm:hidden">UK Time</span>
            </span>
          </div>
        </div>

        <nav
          aria-label="Mobile navigation"
          className="border-t border-border/70 bg-surface/90 px-2 py-1.5 md:hidden"
        >
          <div className="mx-auto grid max-w-md grid-cols-3 gap-1">
            {navItems.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-[11px] font-semibold transition-colors',
                    isActive
                      ? 'bg-emerald-brand text-white'
                      : 'text-ink-muted hover:bg-surface-subtle hover:text-ink',
                  )
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
        </nav>
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-9 lg:px-8"
      >
        <Outlet />
      </main>

      <footer className="mt-10 border-t border-border/80 bg-surface/70">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-ink-subtle sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p className="font-medium text-ink-muted">
            Chargereen · Charge smarter. Drive greener.
          </p>
          <p>
            GB generation mix data provided by the{' '}
            <a
              href="https://carbonintensity.org.uk/"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-emerald-brand underline decoration-emerald-border underline-offset-2 hover:text-emerald-brand-hover"
            >
              NESO Carbon Intensity API
            </a>
            . Displayed in UK time (Europe/London).
          </p>
        </div>
      </footer>
    </div>
  )
}
