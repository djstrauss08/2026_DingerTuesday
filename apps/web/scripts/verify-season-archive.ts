/**
 * Compare JSON export row counts vs Prisma tables for a season; optional spot checks.
 *
 *   npx tsx scripts/verify-season-archive.ts --season 2025
 *   npx tsx scripts/verify-season-archive.ts --season 2025 --mlb 592450 --fg 15640
 */

import 'dotenv/config';

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

import { prisma } from '../lib/db/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function parseArgs(argv: string[]) {
  let season: number | undefined;
  let dataDir: string | undefined;
  let mlb: string | undefined;
  let fg: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--season' && argv[i + 1]) season = Number(argv[++i]);
    else if (argv[i] === '--data-dir' && argv[i + 1]) dataDir = argv[++i];
    else if (argv[i] === '--mlb' && argv[i + 1]) mlb = argv[++i];
    else if (argv[i] === '--fg' && argv[i + 1]) fg = argv[++i];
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
    mlb,
    fg: fg != null ? Number(fg) : undefined,
  };
}

async function main() {
  const { season, dataDir, mlb, fg } = parseArgs(process.argv.slice(2));
  const battingPath = path.join(dataDir, String(season), 'batting.json');
  const pitchingPath = path.join(dataDir, String(season), 'pitching.json');

  const batting = JSON.parse(await fs.readFile(battingPath, 'utf8')) as unknown[];
  const pitching = JSON.parse(await fs.readFile(pitchingPath, 'utf8')) as unknown[];

  const dbBatting = await prisma.archivedSeasonBatting.count({
    where: { season },
  });
  const dbPitching = await prisma.archivedSeasonPitching.count({
    where: { season },
  });

  const ok =
    dbBatting === batting.length && dbPitching === pitching.length;

  console.log(`Season ${season} verification`);
  console.log(`  JSON batting: ${batting.length}, DB batting: ${dbBatting}`);
  console.log(`  JSON pitching: ${pitching.length}, DB pitching: ${dbPitching}`);
  console.log(`  Match: ${ok ? 'OK' : 'MISMATCH'}`);

  if (mlb) {
    const b = await prisma.archivedSeasonBatting.findFirst({
      where: { season, mlbamPlayerId: mlb },
    });
    const p = await prisma.archivedSeasonPitching.findFirst({
      where: { season, mlbamPlayerId: mlb },
    });
    console.log(`  Lookup MLBAM ${mlb}: batting ${b?.playerName ?? '—'}, pitching ${p?.playerName ?? '—'}`);
  }
  if (fg != null) {
    const b = await prisma.archivedSeasonBatting.findUnique({
      where: { season_fangraphsId: { season, fangraphsId: fg } },
    });
    const p = await prisma.archivedSeasonPitching.findUnique({
      where: { season_fangraphsId: { season, fangraphsId: fg } },
    });
    console.log(
      `  Lookup FG ${fg}: batting ${b?.playerName ?? '—'} (mlb ${b?.mlbamPlayerId ?? '—'}), pitching ${p?.playerName ?? '—'}`
    );
  }

  if (!ok) process.exit(1);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
