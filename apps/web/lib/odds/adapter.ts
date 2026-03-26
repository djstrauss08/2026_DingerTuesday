import { OddsProvider, OddsSnapshot } from './types';
import { groupQuotesToSnapshot } from './utils';
import { emptyOddsProvider } from './empty-odds-provider';
import { getOddsRegistry } from './provider-registry';
import { loadOddsConfig } from './config-loader';
import { cacheService } from '@/lib/db';
import {
  buildSnapshotsFromHomeRunFeed,
  homeRunOddsFeedUrl,
  isHomeRunOddsFeedConfigured,
} from './home-run-odds-feed';

/**
 * Odds entry point: paid provider registry, then public HR props JSON feed,
 * then empty snapshots (no fabricated lines).
 */

let initialized = false;

function ensureInitialized(): void {
  if (initialized) return;

  const config = loadOddsConfig();
  const registry = getOddsRegistry(config);

  initialized = true;
  console.log('[OddsAdapter] Initialized with config:', {
    providers: config.providers.map((p) => p.id),
    fallbackToMock: config.fallbackToMock,
  });
}

function emptySnapshotsForPlayers(
  playerIds: string[],
  eventId: string
): Map<string, OddsSnapshot> {
  const snapshots = new Map<string, OddsSnapshot>();
  for (const playerId of playerIds) {
    snapshots.set(
      playerId,
      groupQuotesToSnapshot([], playerId, eventId, 'PLAYER_HOME_RUN')
    );
  }
  return snapshots;
}

async function resolvePlayerNamesById(
  date: string,
  playerIds: string[],
  hint?: Record<string, string>
): Promise<Record<string, string>> {
  const out: Record<string, string> = { ...hint };
  const missing = playerIds.filter((id) => !out[id]);
  if (missing.length === 0) return out;

  try {
    const hitters = await cacheService.getHitters(date);
    if (hitters?.hitters) {
      const byId = new Map(
        hitters.hitters.map((h) => [h.playerId, h.playerName] as const)
      );
      for (const id of missing) {
        const n = byId.get(id);
        if (n) out[id] = n;
      }
    }
  } catch {
    // optional
  }
  return out;
}

async function tryPublicHomeRunFeed(
  date: string,
  playerIds: string[],
  eventId: string,
  options?: { playerNamesById?: Record<string, string> }
): Promise<Map<string, OddsSnapshot> | null> {
  if (!isHomeRunOddsFeedConfigured() || playerIds.length === 0) {
    return null;
  }
  try {
    const namesById = await resolvePlayerNamesById(
      date,
      playerIds,
      options?.playerNamesById
    );
    return await buildSnapshotsFromHomeRunFeed(
      homeRunOddsFeedUrl(),
      date,
      playerIds,
      eventId,
      namesById
    );
  } catch (e) {
    console.warn('[OddsAdapter] Public home run feed failed:', e);
    return null;
  }
}

export function getOddsProvider(): OddsProvider {
  const usePaid =
    process.env.MOCK_ODDS !== 'true' && Boolean(process.env.ODDS_API_BASE_URL);

  if (!usePaid) {
    return emptyOddsProvider;
  }

  ensureInitialized();

  const registry = getOddsRegistry();
  const stats = registry.getStats();

  const firstProvider = Object.keys(stats.providers)[0];
  if (firstProvider) {
    return registry.getProvider(firstProvider) || emptyOddsProvider;
  }

  return emptyOddsProvider;
}

function snapshotsHaveAnyBest(snapshots: Map<string, OddsSnapshot>): boolean {
  return [...snapshots.values()].some((s) => s.best != null);
}

export async function fetchOddsForPlayers(
  date: string,
  playerIds: string[],
  eventId: string,
  options?: { playerNamesById?: Record<string, string> }
): Promise<Map<string, OddsSnapshot>> {
  const usePaid =
    process.env.MOCK_ODDS !== 'true' && Boolean(process.env.ODDS_API_BASE_URL);

  if (usePaid) {
    ensureInitialized();
    const fromPaid = await getOddsRegistry().fetchOddsSnapshots(
      date,
      playerIds,
      eventId
    );
    if (snapshotsHaveAnyBest(fromPaid)) {
      return fromPaid;
    }
    const fromFeed = await tryPublicHomeRunFeed(
      date,
      playerIds,
      eventId,
      options
    );
    if (fromFeed && snapshotsHaveAnyBest(fromFeed)) {
      return fromFeed;
    }
    return fromPaid;
  }

  const fromFeed = await tryPublicHomeRunFeed(
    date,
    playerIds,
    eventId,
    options
  );
  if (fromFeed) {
    const hasAny = [...fromFeed.values()].some((s) => s.best != null);
    if (hasAny) return fromFeed;
  }

  return emptySnapshotsForPlayers(playerIds, eventId);
}
