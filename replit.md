# Dinger Tuesday

MLB home run prop analysis app. Monorepo with a Next.js frontend and a Python FastAPI stats service.

## Architecture

- **apps/web** — Next.js 14 app (App Router), runs on port 5000
- **apps/stats-service** — FastAPI Python service, runs on port 8000
- **packages/shared** — Shared types/utilities

## Stack

- **Frontend**: Next.js 14, React 18, Tailwind CSS, Radix UI, TanStack Query/Table
- **Database**: SQLite via Prisma (better-sqlite3 adapter); file at `apps/web/dev.db`
- **Stats**: FastAPI + python-mlb-statsapi + pybaseball
- **Package manager**: npm workspaces (root `package.json` manages all packages)

## Key Environment Variables

- `DATABASE_URL` — Set by Replit to PostgreSQL (Helium); NOT used by this app
- `SQLITE_DATABASE_URL` — SQLite file path used by the Next.js Prisma client (e.g. `file:/home/runner/workspace/apps/web/dev.db`)
- `ARCHIVED_SEASON_DATABASE_URL` — SQLite path for the Python stats service
- `STATS_SERVICE_URL` — URL for the stats service (default: `http://localhost:8000`)
- `MOCK_ODDS` — Set to `true` to skip the paid odds API
- `NEXT_PUBLIC_COMING_SOON` — Set to `true` to show a coming soon page

## Workflows

- **Start application** — `cd apps/web && npm run dev` (port 5000, webview)
- **Stats Service** — `python3 -m uvicorn app.main:app ...` (port 8000, console)

## Replit Migration Notes

- Next.js dev/start scripts use `-p 5000 -H 0.0.0.0` for Replit proxy compatibility
- `allowedDevOrigins` in `next.config.mjs` allows `*.replit.dev` and `*.riker.replit.dev`
- FastAPI CORS allows all origins (`allow_origins=["*"]`) since Next.js acts as BFF
- Prisma client skips PostgreSQL/MySQL DATABASE_URL and falls back to SQLite via `SQLITE_DATABASE_URL`
- Prisma migrations run from root: `DATABASE_URL="file:./dev.db" node_modules/.bin/prisma migrate deploy --schema=apps/web/prisma/schema.prisma --config=apps/web/prisma.config.ts`

## Prisma

Schema: `apps/web/prisma/schema.prisma`
Config: `apps/web/prisma.config.ts`
Migrations: `apps/web/prisma/migrations/`

To run migrations:
```bash
DATABASE_URL="file:./dev.db" node_modules/.bin/prisma migrate deploy --schema=apps/web/prisma/schema.prisma --config=apps/web/prisma.config.ts
```
