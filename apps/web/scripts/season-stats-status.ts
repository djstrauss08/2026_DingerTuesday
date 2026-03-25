/**
 * Row counts + freshness (max lastSyncedAt) per season.
 *
 *   cd apps/web && DATABASE_URL=file:./dev.db npx tsx scripts/season-stats-status.ts
 *   npx tsx scripts/season-stats-status.ts 2024 2025 2026
 */

import 'dotenv/config';

import { prisma } from '../lib/db/client';

async function main() {
  const seasons = process.argv.slice(2).length
    ? process.argv.slice(2).map((s) => Number(s))
    : [2024, 2025, 2026];

  console.log('Season stats DB status\n');
  for (const season of seasons) {
    if (!Number.isFinite(season)) continue;
    const [bCnt, pCnt, bSync, pSync, bMax, pMax, srcBat, srcPit] =
      await prisma.$transaction([
        prisma.archivedSeasonBatting.count({ where: { season } }),
        prisma.archivedSeasonPitching.count({ where: { season } }),
        prisma.archivedSeasonBatting.count({
          where: { season, lastSyncedAt: { not: null } },
        }),
        prisma.archivedSeasonPitching.count({
          where: { season, lastSyncedAt: { not: null } },
        }),
        prisma.archivedSeasonBatting.aggregate({
          where: { season },
          _max: { lastSyncedAt: true },
        }),
        prisma.archivedSeasonPitching.aggregate({
          where: { season },
          _max: { lastSyncedAt: true },
        }),
        prisma.archivedSeasonBatting.groupBy({
          by: ['source'],
          where: { season },
          _count: { id: true },
        }),
        prisma.archivedSeasonPitching.groupBy({
          by: ['source'],
          where: { season },
          _count: { id: true },
        }),
      ]);

    console.log(`season ${season}`);
    console.log(`  batting rows: ${bCnt} (${bSync} with lastSyncedAt)`);
    console.log(`  pitching rows: ${pCnt} (${pSync} with lastSyncedAt)`);
    console.log(
      `  max(lastSyncedAt) batting: ${bMax._max.lastSyncedAt?.toISOString() ?? '—'}`
    );
    console.log(
      `  max(lastSyncedAt) pitching: ${pMax._max.lastSyncedAt?.toISOString() ?? '—'}`
    );
    console.log(
      `  batting by source: ${srcBat.map((g) => `${g.source}:${g._count.id}`).join(', ') || '—'}`
    );
    console.log(
      `  pitching by source: ${srcPit.map((g) => `${g.source}:${g._count.id}`).join(', ') || '—'}`
    );
    console.log('');
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
