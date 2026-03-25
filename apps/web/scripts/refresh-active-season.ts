/**
 * Daily active season: export Fangraphs leaderboards via pybaseball, then DB upsert with --active-sync.
 *
 * Env:
 *   ACTIVE_SEASON — default 2026
 *   DATABASE_URL — SQLite (same as web)
 *   PYTHON — optional path to python (default: apps/stats-service/venv/bin/python)
 *
 *   cd apps/web && DATABASE_URL=file:./dev.db npm run archive:refresh-active
 *
 * Safe if the job fails mid-flight: previous DB rows remain (stale-but-usable).
 * Fix the error and re-run; upserts are idempotent on (season, fangraphsId).
 */

import 'dotenv/config';

import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const statsServiceDir = path.join(repoRoot, 'apps/stats-service');
const webDir = path.join(repoRoot, 'apps/web');

function parseSeason(): number {
  const fromEnv = process.env.ACTIVE_SEASON;
  const n = fromEnv != null && fromEnv !== '' ? Number(fromEnv) : 2026;
  if (!Number.isFinite(n)) {
    throw new Error(`Invalid ACTIVE_SEASON: ${fromEnv}`);
  }
  return n;
}

function main() {
  const season = parseSeason();
  const py =
    process.env.PYTHON ??
    path.join(statsServiceDir, 'venv/bin/python');
  const syncRunId = randomUUID();

  console.log(
    `refresh-active-season: season=${season} syncRunId=${syncRunId}`
  );
  console.log(`Using python: ${py}`);

  execSync(
    `"${py}" -m app.season_archive.cli --season ${season}`,
    {
      cwd: statsServiceDir,
      stdio: 'inherit',
      env: { ...process.env },
      shell: '/bin/sh',
    }
  );

  execSync(
    `npx tsx scripts/import-season-archive.ts --season ${season} --active-sync --sync-run-id ${syncRunId}`,
    {
      cwd: webDir,
      stdio: 'inherit',
      env: { ...process.env },
      shell: '/bin/sh',
    }
  );

  console.log('refresh-active-season: done');
}

try {
  main();
} catch (e) {
  console.error(
    'refresh-active-season: FAILED (database left unchanged after export, or import failed partway — check logs)'
  );
  console.error(e);
  process.exit(1);
}
