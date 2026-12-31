# Emergency Operations Dashboard

[![CI](https://github.com/nrlathirah/emergency-operations-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/nrlathirah/emergency-operations-dashboard/actions/workflows/ci.yml)

A real-time, multi-agency emergency operations dashboard — live vehicle tracking on a map, case dispatch, user administration, and reporting, built with Vue.js and Node.js/Express.

**This is an independent personal project inspired by my work experience building a real-time emergency operations platform professionally. All code, data, and design here are original and built from scratch — no proprietary code, real agency data, or confidential information is used.**

![Live Dashboard: multi-agency map with stations, vehicles and incidents alongside the live case table](docs/screenshots/dashboard.png)

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/reports.png" alt="Incident Reports: response-time KPIs and daily case trend charts" /></td>
    <td width="50%"><img src="docs/screenshots/dark-mode.png" alt="Live Dashboard in dark mode" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Reports: KPIs and hand-built SVG trend charts</sub></td>
    <td align="center"><sub>Dark mode</sub></td>
  </tr>
</table>

## 🔗 Live Demo

- **Dashboard**: https://emergency-operations-dashboard.vercel.app
- **API**: https://emergency-operations-dashboard.onrender.com/api

> Note: the backend is hosted on a free tier that sleeps after inactivity — the first load may take 30-60 seconds to wake up.

## Demo Login

The dashboard requires login. Click one of the quick-login buttons on the login page, or use any of these accounts manually (password for all: `password123`):

| Email | Role | Access |
|---|---|---|
| `admin@ops.gov.my` | super_admin | All 3 agencies, plus User Management |
| `ahmad.razak@kkm.gov.my` | staff | KKM only |
| `zul.hassan@pdrm.gov.my` | staff | PDRM only |
| `faizal.anuar@jbpm.gov.my` | staff | JBPM only |

> These 4 accounts are shared demo credentials — the app blocks self-service password reset/change and admin deactivation on them specifically, so the login page always keeps working for the next visitor.

> **Privacy note:** each login attempt on the live demo is saved with its time, result, full IP address and browser user-agent, and is deleted automatically after 30 days. The typed email is saved only if it belongs to one of the 4 demo accounts. Because the super admin login is public, **any visitor can open the Login Activity screen**, so the API only ever returns a masked IP (e.g. `203.0.x.x`) and a short browser label (e.g. "Chrome on Windows"). Users you create are visible to other visitors too, so new accounts must use a made-up `@example.com` email. Please don't enter real personal details. The frontend also uses Vercel Web Analytics for anonymous, cookie-free visitor counts.

## Problem & Motivation

Emergency response is often split across separate, agency-specific systems — health, police, and fire each operate with their own tools, making it harder to get a single, live, cross-agency view during an incident. Operators need to know where the nearest available resource is; supervisors need to track active cases and monitor performance across agencies.

This project is a simplified reimagining of that coordination layer: a single dashboard giving operators a live view of multi-agency resources and cases, instead of switching between siloed systems — plus the user administration and reporting a real operations team would need around it.

To keep the dataset focused, this demo covers the **Klang Valley (Kuala Lumpur & Selangor)** rather than all of Malaysia — the same architecture scales to nationwide coverage by adding more agencies and stations, with no structural changes needed.

## Features

- **Live dashboard** — map and case table shown side by side, kept in sync: filtering the table refocuses the map, and clicking a marker or case jumps to the other; a pin dimmed by an active focus is also non-interactive (no stray tap can silently jump focus to it — a real fix for touch devices); vehicles, stations, and active incidents are shown with distinct icons, an agency-scoped legend, hover details, and an animated progress sweep on active cases
- **Authentication & role-based access** — JWT login with per-request revocation (a password reset or deactivation invalidates existing sessions immediately, not just at next expiry); agency `staff` see only their own agency's data, a `super_admin` role sees across all 3 agencies and manages users; login page includes one-click quick-login buttons for each demo account
- **Automatic dispatch** — every new case is automatically assigned the nearest available unit of its agency (real distance calculation, no manual selection — this project displays and simulates, it doesn't control real dispatch decisions); when every unit is busy the case waits in a first-come-first-served queue; the case and vehicle then progress automatically through a full lifecycle (`dispatched → en route → on scene → closed`)
- **Live case simulation** — while anyone is logged in, new incidents arrive on their own every 45–90 seconds (at most 3 simulated cases active at once, capped at 60 a day), so the dashboard always looks like a working operations centre; a "Simulate New Case" trigger also creates one on demand, which then moves through its full dispatch-to-close lifecycle (about a minute) on its own, so the demo doesn't depend on waiting for the background simulator; if every unit of that agency is already out, the case is still logged and joins a dispatch queue ("Awaiting unit"), and the nearest unit is sent to the longest-waiting case the moment one frees up
- **SLA tracking** — open cases are flagged once they exceed a priority-based response time target
- **Case management** — filtering by agency/status, sortable columns, pagination
- **User management (RBAC-gated)** — super-admin-only directory with search, filtering by agency/status/role, sortable columns on every field, and an Excel export that respects whatever's currently filtered (with a title/date/filter-summary header baked into the sheet); admins can create users (auto-generated temporary password, shown once), activate/deactivate accounts, and reset passwords — every action is written to a searchable audit trail, and pending self-service reset requests surface in their own review queue
- **Login activity monitoring** — every login attempt (success or failure) appears in a "Login Activity" drawer with a masked IP and short browser label; attempts from the viewer's own IP are tagged "You", and emails or names that don't belong to a demo account are hidden; kept for 30 days, then pruned automatically
- **Account security** — admin-created accounts must set their own password on first login; a self-service "Forgot Password" flow lets any user request a reset without an admin's direct involvement (queued for admin approval — no email infrastructure required); guardrails prevent deactivating the last super admin or breaking the shared demo accounts above
- **Reports & analytics** — 8 chart types (donut, bar, horizontal bar list, stacked bar, waffle grid, bubble chart, heatmap, trend line), every one **hand-built with SVG/CSS** rather than a charting library, so the color palette, hover behavior, and depth/glow styling are fully custom and consistent across all of them; a custom date-range picker (with quick presets) drives every chart plus period-over-period delta badges on the KPI tiles; every chart supports an in-place data-table view, PNG image export, and a styled Excel export, alongside a one-click multi-sheet full-report export
- **Dark mode** — a light/dark/system toggle that follows the OS by default; every color (including the categorical chart palettes) has its own dedicated dark-mode value, checked for colorblind-safe separation and contrast against the dark surface with the same validator used for the light palette — not just an automatic filter/invert
- **Hardened against abuse** — rate limiting on login, password-reset requests, admin user changes, and case simulation; caps on page sizes, report date ranges, total users, and stored login records so no single request or script can exhaust the free-tier server or database; the shared demo accounts can't be renamed, deactivated, or have their passwords changed, and are self-repaired on every server start; user names reject HTML markup; the frontend sends anti-clickjacking and other security headers; every write endpoint validates its input (schema-checked, not just "is it present"); a centralized error handler that never leaks internal error detail to the client; standard security headers and a restricted CORS origin
- **Responsive design** — usable across desktop and mobile breakpoints, deliberately keeping every data table's full column set on mobile (horizontal scroll, not hidden columns) rather than trading away information for width; loading states on async actions (login, export) for clear feedback
- **Documented API** — full Postman collection included (`api/postman/`)

## Security & Design Decisions

The live demo publishes a **super-admin login** on its front page, so every admin capability is effectively public. A few decisions keep it safe and working for every visitor:

- **Shared accounts that can't be broken** — the four demo accounts can't be renamed, deactivated, or have their passwords changed or reset, by anyone. On every server start, a self-repair step also restores their names and neutralises any user name containing markup, so the demo always comes back clean.
- **Abuse limits sized for people, not scripts** — a general limit of 600 requests per 15 minutes per network, a separate one for live dashboard data (2,400, about 6 open tabs), and stricter limits on login, password-reset requests, admin changes and case simulation; caps on page size (100), report date range (10 years), total users (300) and stored login records (5,000). None of them is reachable through normal use of the UI, but each one closes off a way for a single script to exhaust the free-tier server or database.
- **Defence in depth against XSS** — Vue escapes all rendered data, and names with `<`, `>` or control characters are rejected at the API anyway. (Someone did try `<svg onload=alert(document.domain)>` on the live demo — it rendered as plain text.)
- **Real session revocation** — JWTs carry a per-user version number checked on every request, so a deactivation or password reset cuts off existing sessions immediately rather than when the token expires.
- **Login monitoring without exposing visitors** — the super admin login is public, so IPs are masked, browser details shortened and the "You" tag worked out on the server; full values never reach the browser. Kept for 30 days.
- **Free-tier friendly** — background jobs (vehicle simulator, incident generator, report backfill) pause after 10 minutes without a logged-in user, so the serverless database can sleep. Only authenticated requests count as activity: an uptime ping to `/` keeps the API awake, and bots or scanners probing `/api` never wake the database. The first real visitor wakes everything instantly.
- **Reports in Malaysia time** — the server runs in UTC, but report days, hours, date filters, exports and displayed times all follow Malaysia time (UTC+8), for every visitor. The conversion lives in one small file per app (`malaysiaTime.js`) and runs in JavaScript, so PostgreSQL and SQLite give the same result.
- **Simulated traffic kept out of analytics** — simulated cases resolve in about a minute, so they're flagged and excluded from every report, KPI and export (they'd drag the response-time figures down), and deleted 24 hours after closing. The one exception is Cases by Status, which counts them while they are active. The Live Dashboard shows them like any other case.
- **Restart-safe case lifecycle** — cases advance through their stages based on time recorded in the database, not in-memory timers, so a deploy or restart mid-lifecycle simply resumes. An earlier timer-based version froze cases on every restart, slowly locking up every vehicle until "Simulate New Case" failed. Cases stuck from that era are recovered with a realistic resolution time so they don't distort the response-time KPIs.
- **Self-sustaining demo data** — an hourly job keeps the last 90 days of report data populated with realistic, varying daily volumes (weekday rhythm, occasional spikes), and prunes anything older than 120 days so storage stays flat.

## Tech Stack

**Frontend**: Vue 3 (Composition API), Vue Router (lazy-loaded routes), Pinia, Tailwind CSS v4, Leaflet, Axios, ExcelJS + html2canvas (both loaded on demand, not in the initial bundle)
**Backend**: Node.js, Express 5, Sequelize (PostgreSQL via Neon in this deployment, with automatic SQLite fallback for local dev without a `DATABASE_URL`), JWT auth (jsonwebtoken, bcryptjs), Zod (request validation), Helmet, express-rate-limit
**Deployment**: Vercel (frontend), Render (backend + PostgreSQL)

## Architecture

Two independent apps communicating over a REST API — the same client-server pattern used by real production dashboards:

```
ui/ (Vue frontend)  --HTTP-->  api/ (Express backend)  --Sequelize-->  Database
```

The backend follows a layered pattern: **route → controller → service**
- **route**: maps a URL to a controller, and applies auth/authorization/rate-limiting/validation middleware
- **controller**: reads the request, calls a service, sends the response
- **service**: contains the actual business logic / database query, including agency-scoping enforcement based on the requester's JWT

A background simulator ticks every 3 seconds, positioning each active case's vehicle deterministically along the station→incident line based on the case's current status (not a random walk or time-based animation), and automatically progresses dispatched cases through their response lifecycle over time. To create the "live" effect, the dashboard page loads cases and vehicles together every 5 seconds and hands the same data to the map and the table. It slows down if the API says there are too many requests, and pauses while the tab is hidden or idle for 10 minutes.

On the frontend, each page component is its own lazily-loaded route chunk (only the Login page is in the initial bundle), and the two heaviest libraries — ExcelJS and html2canvas — are dynamically imported only inside the export code paths that actually use them, rather than shipped to every visitor upfront.

## Project Structure

```
emergency-operations-dashboard/
├── api/                       # Express backend
│   ├── src/
│   │   ├── models/            # Sequelize models (Agency, Vehicle, Case, User, Station, AuditLog, PasswordResetRequest)
│   │   ├── routes/            # Route definitions + middleware wiring
│   │   ├── controllers/       # Request handling
│   │   ├── services/          # Business logic + DB queries
│   │   ├── middlewares/       # Auth, authorization, rate limiting, validation, centralized error handling
│   │   ├── schemas/           # Zod request-validation schemas
│   │   ├── utils/             # Agency-scoping helper, AppError
│   │   └── seed.js            # Seeds demo data
│   ├── .env.example           # Every backend env var, documented
│   └── postman/               # API test collection
└── ui/                        # Vue frontend
    ├── src/
    │   ├── pages/              # Routed, lazy-loaded pages (Dashboard, Users, Reports, Login)
    │   ├── components/         # Map, tables, and every hand-built chart component
    │   ├── composables/        # Shared reactive logic (e.g. useClickOutside)
    │   ├── services/           # API call wrappers
    │   ├── stores/             # Pinia stores (auth, theme)
    │   ├── utils/              # Shared formatting/export helpers
    │   └── router/             # Vue Router config + auth guard
    └── .env.example             # Every frontend env var, documented
```

## Running Locally

Requires two terminals — the frontend and backend are separate apps that must both be running.

**Backend:**
```sh
cd api
npm install
cp .env.example .env   # fill in JWT_SECRET and DATABASE_URL (or leave DATABASE_URL unset for a local SQLite fallback)
node src/seed.js        # seeds demo data
npm run dev              # http://localhost:4000
```

**Frontend:**
```sh
cd ui
npm install
cp .env.example .env   # defaults to http://localhost:4000/api, which matches the backend above
npm run dev              # http://localhost:5173
```

## Testing

The API has an automated test suite (Vitest + Supertest, 152 tests) covering authentication, login errors and session revocation, agency-scoped access control, super-admin-only endpoints, dispatch authorization, demo-account protection and self-repair, input validation, report date-range and pagination limits, idle detection, visitor privacy, Malaysia-time report days and hours, search, the case lifecycle (including recovery after a restart), automatic dispatch, the dispatch queue, the background incident generator, and keeping simulated cases out of Reports. By default each test file runs against its own throwaway in-memory SQLite database. It never touches `data/dev.sqlite` or any real database.

```sh
cd api
npm test
```

To run the same tests on PostgreSQL, set `TEST_DATABASE_URL` to an empty local database whose name ends in `_test`. **The tests delete every table in it**, so they refuse to start unless the host is exactly `localhost` or `127.0.0.1`. `DATABASE_URL` and `.env` are never used.

```sh
TEST_DATABASE_URL=postgres://postgres:yourpassword@localhost:5432/eod_test npm test
```

The UI has small tests for the login error messages and the dashboard's refresh timing, run with Node's built-in test runner (`cd ui && npm test`).

GitHub Actions runs the test suite on both SQLite and PostgreSQL, plus the UI tests and a production build of the UI, on every push to `main` and on every pull request.

## API Testing

A Postman collection covering all endpoints is included at `api/postman/emergency-operations-dashboard.postman_collection.json`.
