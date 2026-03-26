/**
 * Build slate + hitters + hitter snapshot + pitchers + odds for one MLB calendar day.
 * Uses DAILY_SNAPSHOT_TTL_SECONDS when set so SQLite cache stays warm until the next run.
 *
 *   cd apps/web && DATABASE_URL=file:./dev.db DAILY_SNAPSHOT_TTL_SECONDS=86400 npx tsx scripts/daily-snapshot.ts
 *   npx tsx scripts/daily-snapshot.ts 2026-03-27   # optional date override
 *
 * Pair with cron at ~12:05am US/Eastern (after MLB date rolls). STATS_SERVICE_URL must reach the Python service.
 */

import 'dotenv/config';

import { refreshDailySnapshot } from '../lib/db/refresh-service';
import { mlbCalendarDateEastern } from '../lib/mlb-calendar';

async function main() {
  const dateArg = process.argv[2]?.trim();
  const date =
    dateArg && /^\d{4}-\d{2}-\d{2}$/.test(dateArg)
      ? dateArg
      : mlbCalendarDateEastern();

  console.log(`[daily-snapshot] ${date}`);
  const result = await refreshDailySnapshot(date);
  console.log(JSON.stringify(result, null, 2));
  const failed = result.results.filter((r) => !r.success);
  if (failed.length > 0) {
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
