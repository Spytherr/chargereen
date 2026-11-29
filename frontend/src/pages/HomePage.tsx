export function HomePage() {
  return (
    <section
      aria-label="Chargereen overview"
      className="flex flex-1 flex-col items-center justify-center py-12 text-center sm:py-20"
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col items-center">
        <h1 className="group cursor-default font-[var(--font-display)] text-5xl font-extrabold tracking-tight sm:text-7xl lg:text-8xl">
          <span className="sr-only">Chargereen</span>
          <span aria-hidden="true">
            <span className="text-ink transition-[color,text-shadow] duration-200 group-hover:[text-shadow:0_0_18px_rgba(27,125,90,0.28)] dark:group-hover:text-white dark:group-hover:[text-shadow:0_0_22px_rgba(248,250,252,0.4)]">
              Char
            </span>
            <span className="text-emerald-brand transition-[color,text-shadow] duration-200 group-hover:text-[#23a374] group-hover:[text-shadow:0_0_20px_rgba(34,168,120,0.55)] dark:group-hover:text-emerald-400 dark:group-hover:[text-shadow:0_0_26px_rgba(52,211,153,0.75)]">
              g
            </span>
            <span className="text-ink transition-[color,text-shadow] duration-200 group-hover:[text-shadow:0_0_18px_rgba(27,125,90,0.28)] dark:group-hover:text-white dark:group-hover:[text-shadow:0_0_22px_rgba(248,250,252,0.4)]">
              e
            </span>
            <span className="text-emerald-brand transition-[color,text-shadow] duration-200 group-hover:text-[#23a374] group-hover:[text-shadow:0_0_20px_rgba(34,168,120,0.55)] dark:group-hover:text-emerald-400 dark:group-hover:[text-shadow:0_0_26px_rgba(52,211,153,0.75)]">
              reen
            </span>
          </span>
        </h1>

        <p className="mt-5 text-base font-semibold tracking-tight text-emerald-brand sm:text-lg">
          Charge smarter. Drive greener.
        </p>

        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-muted sm:text-base">
          Check how clean Great Britain&apos;s electricity grid is over the next three days, find
          the greenest window to charge your EV, and reserve available chargers in UK time.
        </p>
      </div>
    </section>
  )
}
