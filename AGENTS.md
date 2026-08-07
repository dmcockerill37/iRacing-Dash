# AGENTS.md

## Cursor Cloud specific instructions

This repo is a single **Next.js 16 (App Router) + React 19 + TypeScript** app called `iracing-stats`. It is a read-only dashboard that renders a driver's iRacing statistics fetched live from the external iRacing Data API. There is **no database or other local service** — the only backend is the Next.js process itself (UI + `app/api/*` routes on port 3000).

### Running / building / testing
- Dependencies are npm-managed (`package-lock.json`). The startup update script already runs `npm install`.
- Dev server: `npm run dev` (Next.js + Turbopack) → http://localhost:3000. This is the way to run the app for development.
- Build: `npm run build`. Production start: `npm run start` (needs a build first).
- Type check: `npx tsc --noEmit` (passes clean). This is the most reliable static check in this repo.
- There is **no automated test suite** (no `test` script; `playwright` is only a dependency for the optional login helper).

### Gotchas
- **Lint is broken out of the box.** `npm run lint` calls `next lint`, which was **removed in Next.js 16**, so it errors with `Invalid project directory provided, no such directory: .../lint`. There is also no `eslint.config.*` file, so running `npx eslint .` fails with "couldn't find an eslint.config file". Use `npx tsc --noEmit` for static verification instead. Do not treat the failing lint script as a regression you introduced.
- **iRacing credentials are required for real data.** Copy `.env.example` to `.env.local` and set `IRACING_EMAIL`, `IRACING_PASSWORD`, `IRACING_CLIENT_ID`, `IRACING_CLIENT_SECRET` (and optionally `IRACING_CUSTOMER_ID`). `.env.example` only lists three of these; the OAuth path in `lib/iracing.ts` needs the client id/secret too.
- **Without credentials the app still runs and renders.** Pages use `Promise.allSettled` and render graceful states: an "Authentication Required" banner and per-tab "Missing iRacing credentials" messages. This is expected, not a crash — the client-side UI (tab navigation, Ctrl+K command palette) is fully functional without credentials.
- `scripts/launch.sh` and `npm run launch` are macOS-oriented (they call `open`) and will not open a browser on this Linux VM. Use `npm run dev` directly instead.
- Optional Playwright login fallback (`npm run login`) requires a Chromium download (`npx playwright install chromium`) and valid iRacing credentials; it is not needed just to run the dashboard.
