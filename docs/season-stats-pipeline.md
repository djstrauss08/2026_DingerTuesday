# Season stats: DB-primary architecture

This document is the **source-of-truth** for how full-season batting and pitching numbers are produced, stored, refreshed, and read at runtime.

## Roles

| Layer | Responsibility |
|--------|----------------|
| **Historical seasons** (e.g. 2024, 2025) | One-time (or rare) **archive import** from Fangraphs via `pybaseball` → JSON → Prisma upsert. Treat as **immutable reference** unless you intentionally re-import. |
| **Active season** (e.g. 2026) | **Daily refresh**: Fangraphs leaderboards via **pybaseball** (same stat definitions as historical imports) + upsert with `--active-sync`, which sets **`lastSyncedAt`**, **`syncRunId`**, and `source = fangraphs_daily_sync`. *If you later require MLB Stats API as the sole source of truth, add a parallel ingest keyed by `mlbamPlayerId`—today’s schema is Fangraphs-native via `fangraphsId`.* |
| **Runtime (stats-service)** | Read season lines from **SQLite** (shared with web). **No MLB API** for season totals when `SEASON_STATS_API_FALLBACK=never`. With `if_missing` (default), MLB API is used only when DB has no meaningful line for that player/season. |
| **Runtime (web)** | Still calls stats-service; optional Next **route cache** is separate (short TTL or `revalidate` if you add it). |

## Tables (one schema for all seasons)

Use the **same** Prisma models for every year:

- `ArchivedSeasonBatting`
- `ArchivedSeasonPitching`

**Why not a separate “current” table?** Same upsert key `(season, fangraphsId)`, same shapes, simpler queries and reader code. Freshness is row-level via **`lastSyncedAt`** / **`syncRunId`**, not a different table.

### Metadata fields

- **`importedAt`** — first insert time (Prisma default).
- **`lastSyncedAt`** — last time a **daily active** job touched the row (`--active-sync`). `NULL` = never updated by that job (typical historical snapshot).
- **`syncRunId`** — UUID for one refresh run (correlate logs across batting/pitching).
- **`source`** — `fangraphs_pybaseball` (historical create) or `fangraphs_daily_sync` (active sync). Historical **updates** do not overwrite `source` (preserves daily label if you accidentally re-run a historical import; avoid re-importing active season without `--active-sync` intentionally).

## Commands

### Historical import (2024, 2025, …)

```bash
cd apps/stats-service && ./venv/bin/python -m app.season_archive.cli --season 2025
cd apps/web && DATABASE_URL=file:./dev.db npm run archive:import -- --season 2025
# alias:
npm run archive:import-historical -- --season 2025
```

### Active season daily refresh (2026)

```bash
export ACTIVE_SEASON=2026   # default in script is 2026
cd apps/web && DATABASE_URL=file:./dev.db npm run archive:refresh-active
```

This runs: **pybaseball export** → **`import-season-archive.ts --active-sync`**.

### Verify JSON vs DB row counts

```bash
cd apps/web && DATABASE_URL=file:./dev.db npm run archive:verify -- --season 2025
```

### Freshness + counts (all seasons)

```bash
cd apps/web && DATABASE_URL=file:./dev.db npm run archive:status
# or: npx tsx scripts/season-stats-status.ts 2025 2026
```

## Scheduling the daily job

**cron** (server runs as deploy user, paths adjusted):

```cron
0 11 * * * cd /path/to/DingerTuesday2026/apps/web && DATABASE_URL=file:./dev.db ACTIVE_SEASON=2026 /usr/bin/npm run archive:refresh-active >> /var/log/season-stats-refresh.log 2>&1
```

**GitHub Actions** (nightly): run the same two steps in a workflow with secrets for `DATABASE_URL` if the DB is remote, or commit artifact DB only if you accept that pattern.

**Failure behavior:** If export fails, DB is unchanged. If import fails **after** export, DB may still be stale from the **previous** day — **stale-but-usable** is intentional. Fix and re-run; upserts are idempotent.

## Caching (web)

- **Primary store:** SQLite via stats-service reads.
- **Optional:** shorten `Cache-Control` / `revalidate` on `app/api/hitters` if you cache full responses; or call `revalidateTag` from a webhook after `archive:refresh-active` completes. Not required for correctness if BFF already leans on stats-service + DB.

## Environment variables

| Variable | Meaning |
|----------|---------|
| `ARCHIVED_SEASON_DATABASE_URL` | SQLite file for stats-service (same DB as web). |
| `ACTIVE_SEASON` | Year for `archive:refresh-active` (default `2026`). Echoed in `/health` as `active_season` when set. |
| `SEASON_STATS_API_FALLBACK` | `if_missing` (default): MLB API only when DB/archive has no meaningful season line. `never`: **DB/archive only** (production posture once coverage is trusted). |

## Implementation recommendations (summary)

1. **Same tables for active + historical** — implemented; use `lastSyncedAt` for operational freshness.
2. **Caching** — DB is the cache; Next route cache optional; Celery/cron **outside** the app process is simplest.
3. **Daily schedule** — cron or hosted scheduler; keep job **idempotent** (current design).
4. **Safest fallback when refresh fails** — **do not delete** old rows; keep serving last good DB state; alert on non-zero exit; set `SEASON_STATS_API_FALLBACK=if_missing` until you are ready for `never`.

## Related

- [season-archive.md](./season-archive.md) — trace logging, name/team fallback, SQL read counts for slate requests.
