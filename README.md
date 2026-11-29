# Chargereen

> **Charge smarter. Drive greener.**  
> Web application for UK electric vehicle drivers to inspect Great Britain's 3-day electricity generation mix, find the cleanest charging window, and book demo EV chargers.

## Live Deployment

- **Frontend (Vercel):** https://chargereen-kjpe.vercel.app/
- **Backend API (Azure Web App):** https://chargereen-h5dvene9f8abcnhe.swedencentral-01.azurewebsites.net/health
- **API Reference (Scalar):** https://chargereen-h5dvene9f8abcnhe.swedencentral-01.azurewebsites.net/scalar/v1

---

## Overview & Features

1. **UK Energy Mix Dashboard (`/`)**
   - Displays today, tomorrow, and the day after tomorrow in **UK time (`Europe/London`)** using 30-minute data from the [NESO Carbon Intensity API](https://carbon-intensity.github.io/api-definitions/?shell#get-generation-from-to).
   - Calculates average share per fuel source and total clean energy share (`biomass`, `nuclear`, `hydro`, `wind`, `solar`).
   - Clearly highlights the cleanest **complete** day while transparently marking partial or unavailable days.
   - Includes a stacked bar comparison chart, exact breakdown table, 30-minute clean energy trend chart, and interactive fuel cross-highlighting.

2. **Smart Charging Window (`/smart-charging`)**
   - Finds the cleanest continuous **1–6 whole-hour** window (`2–12` half-hour intervals) across tomorrow and the day after tomorrow, including windows that cross midnight.
   - Supports **Smart Availability**: filters out already-booked slots across all chargers (preferring the fastest available bay) or a specific charger, with one-click prefill into the reservation form.

3. **Charger Reservations (`/reservations`)**
   - Lists 3 seeded UK chargers (`London Central — 150 kW`, `Manchester Hub — 50 kW`, `Birmingham Station — 22 kW`).
   - Allows creating 1–6 whole-hour future bookings, viewing live per-charger occupancy in an interactive calendar (`Europe/London`), cancelling active bookings, permanently deleting cancelled/completed entries, and exporting individual or all non-cancelled bookings to `.ics`.

---

## Tech Stack & Repository Structure

This is a monorepo with clearly separated backend and frontend applications:

```text
chargereen/
├── backend/
│   ├── Chargereen.Api/        # .NET 10 Minimal API, EF Core 10, Npgsql, FluentValidation, HybridCache
│   ├── Chargereen.Tests/      # xUnit unit & integration tests (WebApplicationFactory + Testcontainers)
│   └── Dockerfile             # Multi-stage Linux container build (--locked-mode)
├── frontend/
│   └── src/                   # React 19, TypeScript, Vite 8, Tailwind CSS v4, TanStack Query,
│                              # React Router v7, Recharts, FullCalendar, Luxon, Vitest + RTL + MSW
├── .github/workflows/
│   ├── ci.yml                 # Backend tests, Docker build check, frontend lint/typecheck/tests/build
│   └── deploy-backend.yml     # Automated tests, EF Core migrations, Docker Hub push & Azure refresh
├── docker-compose.yml         # Local PostgreSQL 17 database
└── .env.example               # Local environment template
```

**Cloud hosting:** Frontend on **Vercel**, Backend Docker container on **Azure Web App**, relational database on **Supabase (PostgreSQL)**.

---

## Local Setup

### Prerequisites
- [.NET 10 SDK](https://dotnet.microsoft.com/) (pinned in `backend/global.json`)
- [Node.js](https://nodejs.org/) `22.13+` or `24+`
- [Docker Desktop](https://www.docker.com/) (for local PostgreSQL and backend PostgreSQL integration tests)

### 1. Environment & Database
From the repository root:

```bash
cp .env.example .env
docker compose up -d --wait
```

### 2. Backend API (`http://localhost:5080`)
From `backend/`:

```powershell
# Store the local Postgres connection string in dotnet user-secrets (one-time)
dotnet user-secrets set "ConnectionStrings:Chargereen" "Host=localhost;Port=5432;Database=chargereen;Username=chargereen;Password=chargereen_local_demo" --project Chargereen.Api

# Restore local EF Core CLI tool and apply migrations (also seeds the 3 demo chargers)
dotnet tool restore
dotnet ef database update --project Chargereen.Api

# Run the API (OpenAPI / Scalar UI available at http://localhost:5080/scalar/v1)
dotnet run --project Chargereen.Api
```

*(Alternatively, export `PGPASSWORD=chargereen_local_demo` as shown in `.env.example`.)*

### 3. Frontend (`http://localhost:5173`)
From `frontend/`:

```bash
npm ci
npm run dev
```

`frontend/vite.config.ts` reads `VITE_API_BASE_URL` from the root `.env` (defaults to `http://localhost:5080`).

---

## API Overview

All error responses follow RFC 9457 `application/problem+json` with machine-readable `code` extensions.

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Lightweight API liveness check |
| `GET` | `/api/energy/daily` | Public | 3-day UK generation mix averages, clean share, slot coverage, and `isStale` flag |
| `GET` | `/api/energy/forecast` | Public | Half-hourly UK generation intervals across the 3-day window |
| `GET` | `/api/charging/optimal` | Public | Best 1–6h window (`?hours=1..6`, optional `availableOnly=true` or `chargerId=<guid>`) |
| `GET` | `/api/chargers` | Public | List of available chargers |
| `GET` | `/api/chargers/{id}/reservations` | Public | Occupied `[startAt, endAt)` intervals (`?from=...&to=...`, max 43 days, no owner metadata) |
| `POST` | `/api/sessions` | Public | Creates an anonymous booking session and returns a 64-hex Bearer token (`Cache-Control: no-store`) |
| `GET` | `/api/reservations` | Bearer | Lists reservations belonging to the current booking session |
| `GET` | `/api/reservations/{id}` | Bearer | Fetches a single reservation owned by the current session |
| `POST` | `/api/reservations` | Bearer | Creates a 1–6h non-overlapping future reservation |
| `DELETE` | `/api/reservations/{id}` | Bearer | Cancels an `upcoming`/`inProgress` reservation (idempotent; `409` on `completed`) |
| `DELETE` | `/api/reservations/{id}?permanent=true` | Bearer | Permanently removes a `cancelled` or `completed` reservation (`409` if still active) |

---

## Key Design Decisions

- **UK Calendar Days (`Europe/London`) & Full DST Support:** Because the generation data covers Great Britain, days are grouped by consecutive London midnights (handling 46-slot spring-forward and 50-slot autumn fall-back days). Optimal windows are computed on contiguous elapsed UTC 30-minute slots. On the frontend, nonexistent spring DST clock times (`01:00–01:59`) are blocked and ambiguous autumn fall-back times prompt the user to choose explicitly between `BST (+01:00)` and `GMT (+00:00)`.
- **Handling Partial & Unreliable External Forecasts:** The public Carbon Intensity API typically publishes ~48 hours ahead (so day 3 is often partial) and includes the preceding half-hour (`23:30Z–00:00Z`) at day boundaries. `GenerationNormalizer` filters strictly to `[fromUtc, toUtc)` and validates each interval independently so one malformed record cannot discard an entire day. The optimal window sliding algorithm resets on any gap rather than bridging missing slots, and the Dashboard never crowns a partial day as `"Cleanest full day"`.
- **Shared Cache Stampede Protection & Stale Fallback:** All three energy/charging endpoints share a single 3-day `HybridCache` entry (10-minute TTL) so concurrent callers trigger only one upstream request. If NESO is temporarily unreachable after a valid non-empty forecast was cached, `StaleForecastStore` serves the last known snapshot (up to 6 hours) flagged with `isStale: true` instead of failing immediately.
- **Database-Enforced Anti-Overlap Integrity:** Relying solely on application-level overlap checks fails under concurrent bookings. Overlap prevention is enforced directly in PostgreSQL using a partial GiST exclusion constraint (`EXCLUDE USING gist (charger_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&) WHERE (cancelled_at IS NULL)`), serialized per charger via `SELECT ... FOR NO KEY UPDATE`. Half-open `[)` ranges naturally permit adjacent back-to-back bookings, and a `CHECK` constraint backs up FluentValidation on the 1–6 whole-hour duration rule.
- **Anonymous Booking Sessions & Privacy:** To support "my reservations" without forcing account registration, the frontend lazily requests a booking session on first reservation and stores the random 32-byte token in `localStorage`. The backend persists only the SHA-256 hash, isolates private routes per session (returning `404` for foreign IDs), rate-limits write endpoints, and strips owner identifiers from the public occupancy calendar endpoint.
- **Lightweight `/health` Probe:** `/health` intentionally acts as a fast liveness check rather than querying external dependencies on every container health probe.

---

## Testing Strategy

### Running Tests

```bash
# Backend (102 tests — requires Docker Desktop running for Testcontainers PostgreSQL tests)
cd backend
dotnet test -c Release

# Frontend (lint, typecheck, 24 Vitest tests, production build)
cd frontend
npm run lint
npm run typecheck
npm test
npm run build
```

### What Is Tested & Why

- **Backend (102 tests — xUnit + `WebApplicationFactory` + Testcontainers `postgres:17-alpine`):**
  - **Core domain math & edge cases (`ChargingWindowServiceTests`, `EnergyMixServiceTests`, `ForecastPeriodTests`, `GenerationNormalizerTests`):** Verifies 1–6h sliding-window scoring, earliest tie-breaking across midnight, gap resets, DST day lengths (46/48/50 slots), and resilience to malformed, duplicate, or out-of-range upstream intervals — because subtle off-by-one or timezone mistakes would directly invalidate recommendations.
  - **External API resilience (`CarbonIntensityClientTests`, `EnergyAndChargingEndpointsTests`):** Verifies transient retries, `Retry-After` handling, timeout recovery, shared cache deduplication under concurrent callers, cancellation propagation, and stale-cache fallback (`isStale: true`).
  - **Real database concurrency & security (`ReservationsEndpointsTests`):** Runs real EF Core migrations against PostgreSQL 17 in Testcontainers to prove concurrent HTTP and service-level booking races produce exactly one `201 Created` and one `409 Conflict`, the GiST exclusion constraint blocks direct overlapping inserts, sessions cannot read/cancel/delete each other's bookings, public occupancy leaks no owner fields, permanent deletion works only on finished bookings, and write rate limiting enforces `429`.

- **Frontend (24 tests — Vitest + React Testing Library + MSW):**
  - **End-to-end UI flows (`App.test.tsx`, `Reservations.test.tsx`):** Focuses on real user behavior rather than implementation details — partial/unavailable day rendering, cross-highlighting, `503`/`409`/`401`/offline error recovery (ensuring form inputs stay intact on conflicts and rejected sessions require explicit user consent to reset), UK BST/GMT & DST validation, Smart Availability prefill, lazy session creation, cancel and permanent delete flows, RFC 5545 single & bulk `.ics` generation, and dark-mode persistence.

---

## Extras Beyond Core Requirements

- **Smart Availability:** Optimal charging window search can filter by live charger occupancy (recommending the fastest free charger automatically or checking a specific bay) and prefill the booking form in one click.
- **30-Minute Clean Energy Trend Chart:** Visualizes half-hourly clean energy share across the 3-day window with midnight markers, gap rendering, and peak interval summary.
- **Interactive Cross-Highlighting:** Hovering a fuel source on summary cards, the stacked bar chart, or the breakdown table synchronizes highlights across all three views.
- **Calendar Export (`.ics`):** RFC 5545 export for individual reservations and a bulk **"Export all (.ics)"** download for all non-cancelled bookings.
- **History Cleanup (`Delete`):** Permanent removal of `cancelled` and `completed` reservations from both the reservations list and past calendar view.
- **Light & Dark Theme:** Follows OS preference (`prefers-color-scheme`), persists manual overrides, and avoids flash-of-wrong-theme via an inline boot script.
- **Responsive Layout & Performance:** Adaptive navigation, mobile-friendly FullCalendar (`listWeek` on narrow screens, `timeGridWeek` on desktop), parallel dashboard fetching, and route-based code splitting (`React.lazy`).
- **Production Engineering:** Stale forecast fallback, IP-based write rate limiting, OpenAPI + Scalar docs, multi-stage Docker build, and GitHub Actions CI/CD with automated EF Core migrations.
