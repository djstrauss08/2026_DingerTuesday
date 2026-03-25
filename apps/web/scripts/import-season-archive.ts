/**
 * Upsert Fangraphs season JSON (pybaseball) into ArchivedSeason* tables.
 *
 * Historical (default): upserts stats; does NOT overwrite lastSyncedAt / syncRunId
 * (daily active job owns those fields).
 *
 * Active daily sync: pass --active-sync to set lastSyncedAt, syncRunId, source on each row.
 *
 *   npx tsx scripts/import-season-archive.ts --season 2025
 *   npx tsx scripts/import-season-archive.ts --season 2026 --active-sync [--sync-run-id <uuid>]
 */

import 'dotenv/config';

import { randomUUID } from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

import { prisma } from '../lib/db/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const SOURCE_HISTORICAL = 'fangraphs_pybaseball';
const SOURCE_DAILY_SYNC = 'fangraphs_daily_sync';

type BattingJson = {
  player_id?: string | null;
  fangraphs_id: number;
  player_name: string;
  team_abbrev: string;
  season: number;
  age?: number | null;
  games?: number;
  pa?: number;
  ab?: number;
  h?: number;
  hr?: number;
  rbi?: number;
  bb?: number;
  so?: number;
  avg?: number;
  obp?: number;
  slg?: number;
  iso?: number;
  woba?: number | null;
  wrc_plus?: number | null;
  babip?: number | null;
  hr_per_pa?: number | null;
};

type PitchingJson = {
  player_id?: string | null;
  fangraphs_id: number;
  player_name: string;
  team_abbrev: string;
  season: number;
  age?: number | null;
  games?: number;
  games_started?: number | null;
  wins?: number | null;
  losses?: number | null;
  saves?: number | null;
  holds?: number | null;
  ip?: number | null;
  tbf?: number | null;
  ha?: number | null;
  hr?: number;
  bb?: number;
  so?: number;
  era?: number | null;
  whip?: number | null;
  hr_per_9?: number | null;
  k_9?: number | null;
  bb_9?: number | null;
  xera?: number | null;
  fip?: number | null;
  xfip?: number | null;
};

function parseArgs(argv: string[]) {
  let season: number | undefined;
  let dataDir: string | undefined;
  let activeSync = false;
  let syncRunId: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--season' && argv[i + 1]) {
      season = Number(argv[++i]);
    } else if (argv[i] === '--data-dir' && argv[i + 1]) {
      dataDir = argv[++i];
    } else if (argv[i] === '--active-sync') {
      activeSync = true;
    } else if (argv[i] === '--sync-run-id' && argv[i + 1]) {
      syncRunId = argv[++i];
    }
  }
  if (season == null || !Number.isFinite(season)) {
    throw new Error('Required: --season <year>');
  }
  const defaultDir = path.resolve(
    __dirname,
    '../../stats-service/data/pybaseball'
  );
  return {
    season,
    dataDir: path.resolve(dataDir ?? defaultDir),
    activeSync,
    syncRunId: syncRunId ?? (activeSync ? randomUUID() : undefined),
  };
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

async function readJsonArray<T>(
  filePath: string,
  label: string
): Promise<T[]> {
  let raw: string;
  try {
    raw = await fs.readFile(filePath, 'utf8');
  } catch (e) {
    const hint = process.env.DATABASE_URL
      ? `DATABASE_URL is set (db path issue is separate). `
      : '';
    throw new Error(
      `${hint}Cannot read ${label}: ${filePath}\n` +
        `Export first: cd apps/stats-service && ./venv/bin/python -m app.season_archive.cli --season <year>\n` +
        `Underlying: ${e instanceof Error ? e.message : String(e)}`
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    throw new Error(
      `Invalid JSON in ${filePath}: ${e instanceof Error ? e.message : String(e)}`
    );
  }
  if (!Array.isArray(parsed)) {
    throw new Error(`${filePath}: expected a JSON array of rows, got ${typeof parsed}`);
  }
  return parsed as T[];
}

async function main() {
  const { season, dataDir, activeSync, syncRunId } = parseArgs(
    process.argv.slice(2)
  );
  const syncAt = activeSync ? new Date() : null;
  const runId = activeSync ? syncRunId ?? randomUUID() : undefined;
  const statSource = activeSync ? SOURCE_DAILY_SYNC : SOURCE_HISTORICAL;

  const battingPath = path.join(dataDir, String(season), 'batting.json');
  const pitchingPath = path.join(dataDir, String(season), 'pitching.json');

  const batting = await readJsonArray<BattingJson>(battingPath, 'batting.json');
  const pitching = await readJsonArray<PitchingJson>(
    pitchingPath,
    'pitching.json'
  );

  const battingMissingMlb = batting.filter(
    (r) => !r.player_id || String(r.player_id).trim() === ''
  ).length;
  const pitchingMissingMlb = pitching.filter(
    (r) => !r.player_id || String(r.player_id).trim() === ''
  ).length;

  console.log(
    `Import season ${season} from ${dataDir}/${season}/ mode=${activeSync ? `active-sync run=${syncRunId}` : 'historical'}`
  );
  console.log(
    `JSON rows: batting ${batting.length}, pitching ${pitching.length}`
  );
  console.log(
    `JSON rows missing MLBAM player_id: batting ${battingMissingMlb}, pitching ${pitchingMissingMlb}`
  );

  const BATCH = 150;

  for (const batch of chunk(batting, BATCH)) {
    await prisma.$transaction(
      batch.map((r) => {
        const mlbId =
          r.player_id && String(r.player_id).trim()
            ? String(r.player_id).trim()
            : null;
        const base = {
          season: r.season,
          fangraphsId: r.fangraphs_id,
          mlbamPlayerId: mlbId,
          playerName: r.player_name,
          teamAbbrev: r.team_abbrev,
          age: r.age ?? null,
          games: r.games ?? 0,
          pa: r.pa ?? 0,
          ab: r.ab ?? 0,
          h: r.h ?? 0,
          hr: r.hr ?? 0,
          rbi: r.rbi ?? 0,
          bb: r.bb ?? 0,
          so: r.so ?? 0,
          avg: r.avg ?? 0,
          obp: r.obp ?? 0,
          slg: r.slg ?? 0,
          iso: r.iso ?? 0,
          woba: r.woba ?? null,
          wrcPlus: r.wrc_plus ?? null,
          babip: r.babip ?? null,
          hrPerPa: r.hr_per_pa ?? null,
          source: statSource,
        };
        const create = activeSync
          ? { ...base, lastSyncedAt: syncAt!, syncRunId: runId! }
          : { ...base, lastSyncedAt: null, syncRunId: null };

        const update = activeSync
          ? {
              ...base,
              lastSyncedAt: syncAt!,
              syncRunId: runId!,
            }
          : {
              mlbamPlayerId: mlbId,
              playerName: r.player_name,
              teamAbbrev: r.team_abbrev,
              age: r.age ?? null,
              games: r.games ?? 0,
              pa: r.pa ?? 0,
              ab: r.ab ?? 0,
              h: r.h ?? 0,
              hr: r.hr ?? 0,
              rbi: r.rbi ?? 0,
              bb: r.bb ?? 0,
              so: r.so ?? 0,
              avg: r.avg ?? 0,
              obp: r.obp ?? 0,
              slg: r.slg ?? 0,
              iso: r.iso ?? 0,
              woba: r.woba ?? null,
              wrcPlus: r.wrc_plus ?? null,
              babip: r.babip ?? null,
              hrPerPa: r.hr_per_pa ?? null,
            };

        return prisma.archivedSeasonBatting.upsert({
          where: {
            season_fangraphsId: {
              season: r.season,
              fangraphsId: r.fangraphs_id,
            },
          },
          create,
          update,
        });
      })
    );
  }

  for (const batch of chunk(pitching, BATCH)) {
    await prisma.$transaction(
      batch.map((r) => {
        const mlbId =
          r.player_id && String(r.player_id).trim()
            ? String(r.player_id).trim()
            : null;
        const base = {
          season: r.season,
          fangraphsId: r.fangraphs_id,
          mlbamPlayerId: mlbId,
          playerName: r.player_name,
          teamAbbrev: r.team_abbrev,
          age: r.age ?? null,
          games: r.games ?? 0,
          gamesStarted: r.games_started ?? null,
          wins: r.wins ?? null,
          losses: r.losses ?? null,
          saves: r.saves ?? null,
          holds: r.holds ?? null,
          ip: r.ip ?? null,
          tbf: r.tbf ?? null,
          ha: r.ha ?? null,
          hr: r.hr ?? 0,
          bb: r.bb ?? 0,
          so: r.so ?? 0,
          era: r.era ?? null,
          whip: r.whip ?? null,
          hrPer9: r.hr_per_9 ?? null,
          k9: r.k_9 ?? null,
          bb9: r.bb_9 ?? null,
          xera: r.xera ?? null,
          fip: r.fip ?? null,
          xfip: r.xfip ?? null,
          source: statSource,
        };
        const create = activeSync
          ? { ...base, lastSyncedAt: syncAt!, syncRunId: runId! }
          : { ...base, lastSyncedAt: null, syncRunId: null };

        const update = activeSync
          ? { ...base, lastSyncedAt: syncAt!, syncRunId: runId! }
          : {
              mlbamPlayerId: mlbId,
              playerName: r.player_name,
              teamAbbrev: r.team_abbrev,
              age: r.age ?? null,
              games: r.games ?? 0,
              gamesStarted: r.games_started ?? null,
              wins: r.wins ?? null,
              losses: r.losses ?? null,
              saves: r.saves ?? null,
              holds: r.holds ?? null,
              ip: r.ip ?? null,
              tbf: r.tbf ?? null,
              ha: r.ha ?? null,
              hr: r.hr ?? 0,
              bb: r.bb ?? 0,
              so: r.so ?? 0,
              era: r.era ?? null,
              whip: r.whip ?? null,
              hrPer9: r.hr_per_9 ?? null,
              k9: r.k_9 ?? null,
              bb9: r.bb_9 ?? null,
              xera: r.xera ?? null,
              fip: r.fip ?? null,
              xfip: r.xfip ?? null,
            };

        return prisma.archivedSeasonPitching.upsert({
          where: {
            season_fangraphsId: {
              season: r.season,
              fangraphsId: r.fangraphs_id,
            },
          },
          create,
          update,
        });
      })
    );
  }

  const dbBatting = await prisma.archivedSeasonBatting.count({
    where: { season },
  });
  const dbPitching = await prisma.archivedSeasonPitching.count({
    where: { season },
  });
  const dbBattingNoMlb = await prisma.archivedSeasonBatting.count({
    where: { season, mlbamPlayerId: null },
  });
  const dbPitchingNoMlb = await prisma.archivedSeasonPitching.count({
    where: { season, mlbamPlayerId: null },
  });

  const bSync = await prisma.archivedSeasonBatting.aggregate({
    where: { season, lastSyncedAt: { not: null } },
    _max: { lastSyncedAt: true },
  });
  const pSync = await prisma.archivedSeasonPitching.aggregate({
    where: { season, lastSyncedAt: { not: null } },
    _max: { lastSyncedAt: true },
  });

  console.log('\n--- Import summary ---');
  console.log(`Upserted batting rows (JSON): ${batting.length}`);
  console.log(`Upserted pitching rows (JSON): ${pitching.length}`);
  console.log(`DB count batting (season=${season}): ${dbBatting}`);
  console.log(`DB count pitching (season=${season}): ${dbPitching}`);
  console.log(
    `DB batting rows with missing MLBAM: ${dbBattingNoMlb} / ${dbBatting}`
  );
  console.log(
    `DB pitching rows with missing MLBAM: ${dbPitchingNoMlb} / ${dbPitching}`
  );
  if (activeSync && runId) {
    console.log(`syncRunId: ${runId}`);
    console.log(
      `max(lastSyncedAt) batting: ${bSync._max.lastSyncedAt?.toISOString() ?? '—'}`
    );
    console.log(
      `max(lastSyncedAt) pitching: ${pSync._max.lastSyncedAt?.toISOString() ?? '—'}`
    );
  }

  if (dbBatting !== batting.length || dbPitching !== pitching.length) {
    console.error(
      '\nWARNING: JSON row counts do not match DB counts. Run npm run archive:verify.'
    );
    process.exitCode = 2;
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
