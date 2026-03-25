# Season stats archive (Fangraphs → SQLite → stats-service)

**Architecture and source-of-truth (historical vs active season, daily refresh):** see **[season-stats-pipeline.md](./season-stats-pipeline.md)**.

This pipeline stores **full-season** batting and pitching leaderboards locally so the Python stats-service can serve **season-level** hitter and pitcher stats from SQLite (the same file the Next.js app uses via Prisma) instead of calling the MLB Stats API for every player.

## Name + team fallback (when `mlbamPlayerId` is null)

Chadwick crosswalk gaps leave many Fangraphs rows without MLBAM. For **current slate season only** (not prior-year rows), we secondarily match archive rows using:

- **`unify_team_code`** — maps common FG/MLB abbrev disagreements (e.g. `ATH`/`OAK`, `WSN`/`WSH`, `SFG`/`SF`, `TBR`/`TB`).
- **Normalized full name** — lowercase, collapsed whitespace.
- **Ambiguity** — if two archive rows collide on the same `(team_bucket, name)`, that key is dropped (no guess).

Prior-season stats still require MLBAM (or they fall back to MLB API), because a player’s **current** team/name may not match where they played the prior year.

Re-import safety: upserts are on `(season, fangraphsId)`; updating JSON or Chadwick and re-running import **updates** the same rows (including newly resolved `mlbamPlayerId`) and refreshes stats.

## Identity and keys

| Concept | Role |
|--------|------|
| **`fangraphsId`** | Always present on import rows (Fangraphs `IDfg`). **Canonical uniqueness:** `@@unique([season, fangraphsId])` on both `ArchivedSeasonBatting` and `ArchivedSeasonPitching`. Every upsert targets this pair so re-imports are idempotent and never duplicate logical rows. |
| **`mlbamPlayerId`** | Optional MLB Advanced Media person id (string). Filled when the export’s Chadwick crosswalk resolves the player; **nullable** so rookies or mapping gaps still persist a row. **Future backfills:** update `mlbamPlayerId` on the same `(season, fangraphsId)` row—no schema break. |
| **Runtime lookups (stats-service)** | Rosters use MLB ids. The reader loads **batters/pitchers with non-null `mlbamPlayerId`** into in-memory maps keyed by MLB id for bulk endpoints, and uses indexed SQL for single-player detail. If there is no archived row for that MLB id (or `mlbamPlayerId` was null), the code **falls back to the MLB Stats API** so behavior stays correct. |

Indexes: `@@index([season, mlbamPlayerId])`, `@@index([season, fangraphsId])`, and `@@index([season, teamAbbrev])` for fast reads (including name+team fallback queries).

## Where this lives in the schema

- **`ArchivedSeasonBatting`** — season batting stats (PA, HR, slash, ISO, wOBA, wRC+, BABIP, HR/PA, …).
- **`ArchivedSeasonPitching`** — season pitching stats (IP, ERA, WHIP, K/9, BB/9, HR/9, FIP, …).

Both are normal Prisma models on the existing SQLite datasource (`apps/web/prisma/schema.prisma`). Cached day tables (`CachedHitter`, etc.) are unchanged; the archive is **reference data** for season totals.

## Runtime verification (`STATS_ARCHIVE_TRACE`)

When the stats-service process has `STATS_ARCHIVE_TRACE=1`, each season-stat resolution prints one line to **stderr**, for example:

- `src=sqlite_mlb_map` — served from in-memory map keyed by MLBAM (one DB read for the whole slate table).
- `src=sqlite_name_team` — MLBAM missing in DB; matched conservatively on unified team code + normalized name.
- `src=sqlite_row_detail_mlb` / `sqlite_row_detail_name_team` — player/pitcher detail path without slate preload (targeted SQL).
- `src=mlb_statsapi` — archive miss or empty season line (true external fallback).

With `STATS_ARCHIVE_TRACE` unset, these messages are **debug-only** (no stderr spam).

## SQLite reads per typical slate request

For one `GET /players?date=…&game_ids=…` (or full slate):

1. **`ArchivedSeasonBatting`**: single `SELECT * … WHERE season IN (slateYear, priorYear)`.
2. **`ArchivedSeasonPitching`**: same for pitchers (on `GET /pitchers`).
3. **No per-player SQLite queries** during bulk assembly while slate maps are active; maps are built in memory from those result sets.

Player/pitcher **detail** endpoints fire **0–2** extra queries if MLBAM/name+team resolution is needed and maps are not loaded.

## Commands

### 1. Export JSON (pybaseball)

From the repo root (or `apps/stats-service`):

```bash
cd apps/stats-service
./venv/bin/python -m app.season_archive.cli --season 2025
```

Outputs: `apps/stats-service/data/pybaseball/<season>/batting.json`, `pitching.json`, `manifest.json` (gitignored under `data/pybaseball/`).

Other seasons:

```bash
./venv/bin/python -m app.season_archive.cli --season 2024
```

### 2. Apply migrations (if not already)

```bash
cd apps/web
npx prisma migrate deploy
# or for local dev:
npx prisma migrate dev
```

### 3. Import / upsert into SQLite

Uses `DATABASE_URL` (same as the web app). Example when the DB file is `apps/web/dev.db`:

```bash
cd apps/web
DATABASE_URL=file:./dev.db npm run archive:import -- --season 2025
```

Custom JSON root:

```bash
npm run archive:import -- --season 2025 --data-dir /path/to/stats-service/data/pybaseball
```

The script logs JSON row counts, rows missing MLBAM in the export, final DB counts, and rows with `mlbamPlayerId IS NULL` after import.

### 4. Verify JSON vs database

```bash
cd apps/web
DATABASE_URL=file:./dev.db npm run archive:verify -- --season 2025
```

Optional spot checks:

```bash
npm run archive:verify -- --season 2025 --mlb 592450 --fg 15640
```

Exit code **1** if counts mismatch.

### 5. Point stats-service at the same SQLite file

Set **either** `ARCHIVED_SEASON_DATABASE_URL` (recommended) **or** `DATABASE_URL` to the **same** `file:…` URL the web app uses.

Examples:

```bash
# Absolute path (works regardless of cwd)
export ARCHIVED_SEASON_DATABASE_URL=file:/absolute/path/to/DingerTuesday2026/apps/web/dev.db

# Or relative to apps/stats-service cwd
export ARCHIVED_SEASON_DATABASE_URL=file:../web/dev.db
```

Then start uvicorn from `apps/stats-service` (or use your process manager).

Health check: `GET /health` includes `season_archive_database_configured: true` when the file exists and is readable.

## How season stats are fetched today

1. **Bulk hitters** — `MlbStatsApiProvider.get_hitters_for_games` → `_create_hitter_row` → `_memo_season_stats(player_id, season=season_year)` → `_get_player_season_stats`.  
   - Preloads archived batting maps for **slate year** and **prior year** (for `prior_season_stats`).  
   - **`_get_player_season_stats`** tries SQLite first when the row is “meaningful” (PA &gt; 0); otherwise uses `statsapi.player_stat_data`.

2. **Bulk pitchers** — `get_pitchers` → `_get_pitcher_season_stats` with the same pattern (preloaded pitching maps + per-season SQLite before MLB hydrate).

3. **Player / pitcher detail** — `_get_player_season_stats(..., season=year)` and `_get_pitcher_season_stats` use indexed archive reads when maps are not active.

Recent stats, splits, Statcast, schedule, and rosters still use external sources; only **season totals** are hot-pathed to the archive when present.

## Files touched by this feature

| Area | Files |
|------|--------|
| Schema / migration | `apps/web/prisma/schema.prisma`, `apps/web/prisma/migrations/…/migration.sql` |
| Import / verify | `apps/web/scripts/import-season-archive.ts`, `apps/web/scripts/verify-season-archive.ts`, `apps/web/package.json` |
| Stats-service reads | `apps/stats-service/app/archived_season_db.py`, `apps/stats-service/app/providers/mlb_statsapi_provider.py`, `apps/stats-service/app/main.py`, `apps/stats-service/app/models.py` |
| Export (existing) | `apps/stats-service/app/season_archive/*` |
| Web types | `apps/web/lib/stats/client.ts` (`checkHealth`) |
| Env docs | `.env.example`, this doc |

## Future-proofing

- Parameterize **`--season`** on CLI and npm scripts for any year.
- Re-run **export + import** after Chadwick/pybaseball updates to improve `mlbamPlayerId` coverage without duplicating rows.
- Optional next step: a small SQL or Prisma script to backfill `mlbamPlayerId` from an external id map keyed by `fangraphsId`.
