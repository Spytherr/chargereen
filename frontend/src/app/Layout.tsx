import { BarChart3, CalendarClock, Moon, Sun, Zap } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { RouteErrorBoundary } from '../components/RouteErrorBoundary'
import { cn } from '../lib/cn'
import { useTheme } from '../lib/theme'

const navItems = [
  { to: '/', label: 'Dashboard', icon: BarChart3, end: true },
  { to: '/smart-charging', label: 'Smart Charging', icon: Zap, end: false },
  { to: '/reservations', label: 'Reservations', icon: CalendarClock, end: false },
] as const

function getActiveNavIndex(pathname: string): number {
  if (pathname === '/') return 0
  if (pathname.startsWith('/smart-charging')) return 1
  if (pathname.startsWith('/reservations')) return 2
  return -1
}

interface IndicatorState {
  left: number
  width: number
  visible: boolean
  animate: boolean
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
  const itemRefs = useRef<Array<HTMLAnchorElement | null>>([])
  const hasMeasuredRef = useRef(false)
  const [indicator, setIndicator] = useState<IndicatorState>({
    left: 0,
    width: 0,
    visible: false,
    animate: false,
  })

  const measureIndicator = useCallback((index: number, animate: boolean) => {
    if (index < 0) {
      hasMeasuredRef.current = false
      setIndicator((prev) =>
        prev.visible ? { ...prev, visible: false, animate: false } : prev,
      )
      return
    }

    const container = containerRef.current
    const activeEl = itemRefs.current[index]
    if (!container || !activeEl) return

    const containerRect = container.getBoundingClientRect()
    const activeRect = activeEl.getBoundingClientRect()
    if (containerRect.width === 0 || activeRect.width === 0) {
      hasMeasuredRef.current = false
      return
    }

    const left = activeRect.left - containerRect.left - container.clientLeft
    const width = activeRect.width
    const shouldAnimate = animate && hasMeasuredRef.current
    hasMeasuredRef.current = true

    setIndicator((prev) => {
      if (
        prev.visible &&
        Math.abs(prev.left - left) < 0.5 &&
        Math.abs(prev.width - width) < 0.5 &&
        prev.animate === shouldAnimate
      ) {
        return prev
      }
      return { left, width, visible: true, animate: shouldAnimate }
    })
  }, [])

  useLayoutEffect(() => {
    activeIndexRef.current = activeIndex
    measureIndicator(activeIndex, true)
  }, [activeIndex, measureIndicator])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const resync = () => measureIndicator(activeIndexRef.current, false)

    let observer: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(resync)
      observer.observe(container)
      for (const item of itemRefs.current) {
        if (item) observer.observe(item)
      }
    }

    window.addEventListener('resize', resync)

    let cancelled = false
    const fonts = document.fonts
    if (fonts?.ready) {
      void fonts.ready.then(() => {
        if (!cancelled) resync()
      })
    }

    return () => {
      cancelled = true
      observer?.disconnect()
      window.removeEventListener('resize', resync)
    }
  }, [measureIndicator])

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
        aria-hidden="true"
        style={{
          width: `${indicator.width}px`,
          transform: `translate3d(${indicator.left}px, 0, 0)`,
          opacity: indicator.visible ? 1 : 0,
          transition: indicator.animate ? undefined : 'none',
        }}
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
              mobile
                ? 'min-h-10 gap-1 px-1.5 py-2 text-[11px] min-[400px]:gap-1.5 min-[400px]:px-2.5 min-[400px]:text-xs'
                : 'gap-2 px-4 py-2 text-sm',
              isActive ? 'text-white' : 'text-ink-muted hover:text-ink',
            )
          }
        >
          <Icon
            className={
              mobile ? 'hidden h-3.5 w-3.5 shrink-0 min-[380px]:block' : 'h-4 w-4 shrink-0'
            }
            aria-hidden="true"
          />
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
      className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-border bg-surface text-ink-muted transition-colors hover:border-border-strong hover:bg-surface-subtle hover:text-ink md:h-9 md:w-9"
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
  const { pathname, search } = useLocation()
  const isFirstRenderRef = useRef(true)

  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false
      return
    }
    try {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
    } catch {
      try {
        window.scrollTo(0, 0)
      } catch {
        // Ignore environments (e.g. jsdom) where window.scrollTo is not implemented.
      }
    }
  }, [pathname])

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-emerald-brand focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 bg-canvas/75 backdrop-blur-md">
        <div className="mx-auto flex max-w-[88rem] items-center justify-between gap-4 px-4 py-2 sm:px-6 md:grid md:grid-cols-[1fr_auto_1fr] md:py-3.5 lg:px-10">
          <Link
            to="/home"
            aria-label="Chargereen"
            className="group justify-self-start rounded-lg font-display text-xl font-extrabold tracking-tight sm:text-2xl"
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

          <SlidingNavTabs
            ariaLabel="Primary navigation"
            className="hidden justify-self-center md:flex"
          />

          <div className="flex items-center justify-self-end">
            <ThemeToggle />
          </div>
        </div>

        <div className="px-4 pb-2.5 md:hidden">
          <SlidingNavTabs
            ariaLabel="Mobile navigation"
            mobile
            className="mx-auto max-w-md"
          />
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto flex w-full max-w-[88rem] flex-1 flex-col px-4 py-6 sm:px-6 sm:py-8 lg:px-10"
      >
        <RouteErrorBoundary resetKey={`${pathname}${search}`}>
          <Outlet />
        </RouteErrorBoundary>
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
