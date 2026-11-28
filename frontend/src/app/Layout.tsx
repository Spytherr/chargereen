import { BarChart3, CalendarClock, Clock, Moon, Sun, Zap } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { cn } from '../lib/cn'
import { useTheme } from '../lib/theme'

const navItems = [
  { to: '/', label: 'Dashboard', icon: BarChart3, end: true },
  { to: '/smart-charging', label: 'Smart Charging', icon: Zap, end: false },
  { to: '/reservations', label: 'Reservations', icon: CalendarClock, end: false },
] as const

function getActiveNavIndex(pathname: string): number {
  if (pathname.startsWith('/smart-charging')) return 1
  if (pathname.startsWith('/reservations')) return 2
  return 0
}

function SlidingNavTabs({
  ariaLabel,
  mobile = false,
  className,
}: {
  ariaLabel: string
  mobile?: boolean
  className?: string
}) {
  const { pathname } = useLocation()
  const activeIndex = getActiveNavIndex(pathname)
  const activeIndexRef = useRef(activeIndex)
  const containerRef = useRef<HTMLElement | null>(null)
  const indicatorRef = useRef<HTMLSpanElement | null>(null)
  const itemRefs = useRef<Array<HTMLAnchorElement | null>>([])
  const hasMeasuredRef = useRef(false)
  const lastContainerWidthRef = useRef(0)

  const positionIndicator = (index: number, animate: boolean) => {
    const indicator = indicatorRef.current
    const activeEl = itemRefs.current[index]
    if (!indicator || !activeEl || activeEl.offsetWidth === 0) return

    if (!animate) {
      indicator.style.transition = 'none'
      indicator.style.width = `${activeEl.offsetWidth}px`
      indicator.style.transform = `translate3d(${activeEl.offsetLeft}px, 0, 0)`
      indicator.style.opacity = '1'
      void indicator.offsetWidth
      indicator.style.transition = ''
      hasMeasuredRef.current = true
      return
    }

    indicator.style.transition = ''
    indicator.style.width = `${activeEl.offsetWidth}px`
    indicator.style.transform = `translate3d(${activeEl.offsetLeft}px, 0, 0)`
    indicator.style.opacity = '1'
  }

  useLayoutEffect(() => {
    activeIndexRef.current = activeIndex
    positionIndicator(activeIndex, hasMeasuredRef.current)
  }, [activeIndex])

  useEffect(() => {
    const container = containerRef.current
    if (!container || typeof ResizeObserver === 'undefined') return

    lastContainerWidthRef.current = container.clientWidth
    const observer = new ResizeObserver(() => {
      const nextWidth = container.clientWidth
      if (nextWidth === 0 || nextWidth === lastContainerWidthRef.current) return
      lastContainerWidthRef.current = nextWidth
      positionIndicator(activeIndexRef.current, false)
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  return (
    <nav
      ref={containerRef}
      aria-label={ariaLabel}
      className={cn(
        'relative rounded-full border border-border bg-surface p-1 shadow-[0_1px_2px_rgba(12,38,32,0.04)]',
        mobile ? 'grid grid-cols-3' : 'items-center gap-1',
        className,
      )}
    >
      <span
        ref={indicatorRef}
        aria-hidden="true"
        style={{ opacity: 0 }}
        className="pointer-events-none absolute top-1 bottom-1 left-0 rounded-full bg-emerald-brand shadow-xs transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
      />
      {navItems.map(({ to, label, icon: Icon, end }, index) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          ref={(el) => {
            itemRefs.current[index] = el
          }}
          className={({ isActive }) =>
            cn(
              'relative z-10 inline-flex items-center justify-center rounded-full font-semibold transition-colors duration-200',
              mobile ? 'min-h-10 gap-1.5 px-2.5 py-2 text-xs' : 'gap-2 px-4 py-2 text-sm',
              isActive ? 'text-white' : 'text-ink-muted hover:text-ink',
            )
          }
        >
          <Icon className={mobile ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0'} aria-hidden="true" />
          <span className="truncate">{label}</span>
        </NavLink>
      ))}
    </nav>
  )
}

function ThemeToggle() {
  const { resolvedTheme, toggleTheme } = useTheme()
  const isDark = resolvedTheme === 'dark'

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-border bg-surface text-ink-muted transition-colors hover:border-border-strong hover:bg-surface-subtle hover:text-ink"
    >
      {isDark ? (
        <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  )
}

export function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-emerald-brand focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 bg-canvas/75 backdrop-blur-md">
        <div className="mx-auto flex max-w-[88rem] items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-10">
          <Link
            to="/"
            aria-label="Chargereen"
            className="group rounded-lg font-[var(--font-display)] text-xl font-extrabold tracking-tight sm:text-2xl"
          >
            <span aria-hidden="true">
              <span className="text-ink transition-[color,text-shadow] duration-200 group-hover:[text-shadow:0_0_12px_rgba(27,125,90,0.28)] dark:group-hover:text-white dark:group-hover:[text-shadow:0_0_14px_rgba(248,250,252,0.45)]">
                Char
              </span>
              <span className="text-emerald-brand transition-[color,text-shadow] duration-200 group-hover:text-[#23a374] group-hover:[text-shadow:0_0_14px_rgba(34,168,120,0.55)] dark:group-hover:text-emerald-400 dark:group-hover:[text-shadow:0_0_18px_rgba(52,211,153,0.75)]">
                g
              </span>
              <span className="text-ink transition-[color,text-shadow] duration-200 group-hover:[text-shadow:0_0_12px_rgba(27,125,90,0.28)] dark:group-hover:text-white dark:group-hover:[text-shadow:0_0_14px_rgba(248,250,252,0.45)]">
                e
              </span>
              <span className="text-emerald-brand transition-[color,text-shadow] duration-200 group-hover:text-[#23a374] group-hover:[text-shadow:0_0_14px_rgba(34,168,120,0.55)] dark:group-hover:text-emerald-400 dark:group-hover:[text-shadow:0_0_18px_rgba(52,211,153,0.75)]">
                reen
              </span>
            </span>
          </Link>

          <SlidingNavTabs ariaLabel="Primary navigation" className="hidden md:flex" />

          <div className="flex items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-subtle px-2.5 py-1 text-xs font-medium text-ink-muted"
              title="All forecast dates and charging windows are displayed in UK time (Europe/London)"
            >
              <Clock className="h-3.5 w-3.5 text-emerald-brand" aria-hidden="true" />
              <span className="hidden sm:inline">UK Time (Europe/London)</span>
              <span className="sm:hidden">UK Time</span>
            </span>
            <ThemeToggle />
          </div>
        </div>

        <div className="px-4 pb-3 md:hidden">
          <SlidingNavTabs
            ariaLabel="Mobile navigation"
            mobile
            className="mx-auto max-w-md"
          />
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-[88rem] flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-10"
      >
        <Outlet />
      </main>

      <footer className="mt-10 bg-canvas">
        <div className="mx-auto flex max-w-[88rem] flex-col gap-2 px-4 py-6 text-xs text-ink-subtle sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-10">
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
