import { prisma } from './client';
import type {
  Game,
  HitterDailyRow,
  HitterSlateSnapshotV1,
  PlayerDetail,
  OddsSnapshot,
  SlateResponse,
  HittersResponse,
  PitchersResponse,
  PlayerResponse,
} from '../types';
import { addSeconds, isBefore } from 'date-fns';

/**
 * Cache service for persisting API responses in SQLite.
 * Provides TTL-based caching with automatic expiration.
 */

const DEFAULT_TTL = {
  slate: 300,      // 5 minutes
  hitters: 600,    // 10 minutes (fewer cold loads when navigating)
  /** Prebuilt full-slate hitter JSON; long TTL — refresh via job or partial invalidation */
  hitterSlateSnapshot: 21_600, // 6 hours
  pitchers: 600,   // 10 minutes — JSON blob in CacheEntry
  player: 600,     // 10 minutes
  odds: 60,        // 1 minute
};

const HITTER_SNAPSHOT_PREFIX = 'hitter_slate:v1';

function snapshotScopeKey(gameIds?: string[]): string {
  return gameIds && gameIds.length > 0
    ? [...gameIds].sort().join(',')
    : 'all';
}

export function filterHittersByGameIds(
  hitters: HitterDailyRow[],
  gameIds?: string[]
): HitterDailyRow[] {
  if (!gameIds || gameIds.length === 0) return hitters;
  const set = new Set(gameIds);
  return hitters.filter((h) => set.has(h.gameId));
}

export interface CacheStats {
  hits: number;
  misses: number;
  totalRequests: number;
  hitRate: number;
  lastSlateRefresh: Date | null;
  lastHittersRefresh: Date | null;
  lastOddsRefresh: Date | null;
}

class CacheService {
  private stats = {
    hits: 0,
    misses: 0,
  };

  // Slate (Games) caching

  async getSlate(date: string): Promise<SlateResponse | null> {
    const games = await prisma.cachedGame.findMany({
      where: {
        date,
        expiresAt: { gt: new Date() },
      },
      orderBy: { startTime: 'asc' },
    });

    if (games.length === 0) {
      this.stats.misses++;
      return null;
    }

    this.stats.hits++;
    
    return {
      date,
      games: games.map(this.mapCachedGameToGame),
      lastUpdated: games[0]?.fetchedAt?.toISOString() || new Date().toISOString(),
    };
  }

  async saveSlate(date: string, games: Game[], ttlSeconds = DEFAULT_TTL.slate): Promise<void> {
    const expiresAt = addSeconds(new Date(), ttlSeconds);

    await prisma.$transaction(async (tx) => {
      await tx.cachedGame.deleteMany({ where: { date } });

      for (const game of games) {
        await tx.cachedGame.create({
          data: {
            id: game.id,
            date,
            startTime: game.startTime,
            homeTeamId: game.homeTeam.id,
            homeTeamName: game.homeTeam.name,
            homeTeamAbbrev: game.homeTeam.abbreviation,
            awayTeamId: game.awayTeam.id,
            awayTeamName: game.awayTeam.name,
            awayTeamAbbrev: game.awayTeam.abbreviation,
            venueId: game.venue.id,
            venueName: game.venue.name,
            venueParkFactor: game.venue.parkFactor,
            status: game.status,
            homePitcherId: game.probablePitchers?.home?.id,
            homePitcherName: game.probablePitchers?.home?.name,
            homePitcherThrows: game.probablePitchers?.home?.throws,
            awayPitcherId: game.probablePitchers?.away?.id,
            awayPitcherName: game.probablePitchers?.away?.name,
            awayPitcherThrows: game.probablePitchers?.away?.throws,
            expiresAt,
          },
        });
      }
    });

    await this.updateSystemStats({ lastSlateRefresh: new Date() });
  }

  // Hitters caching

  async getHitters(date: string, gameIds?: string[]): Promise<HittersResponse | null> {
    const where: any = {
      date,
      expiresAt: { gt: new Date() },
    };

    if (gameIds && gameIds.length > 0) {
      where.gameId = { in: gameIds };
    }

    const hitters = await prisma.cachedHitter.findMany({
      where,
      include: {
        oddsSnapshots: {
          orderBy: { fetchedAt: 'desc' },
          take: 1,
        },
      },
      orderBy: [{ seasonHr: 'desc' }, { playerName: 'asc' }],
    });

    if (hitters.length === 0) {
      this.stats.misses++;
      return null;
    }

    this.stats.hits++;

    return {
      date,
      hitters: hitters.map(this.mapCachedHitterToRow),
      lastUpdated: hitters[0]?.fetchedAt?.toISOString() || new Date().toISOString(),
    };
  }

  async saveHitters(date: string, hitters: HitterDailyRow[], ttlSeconds = DEFAULT_TTL.hitters): Promise<void> {
    const expiresAt = addSeconds(new Date(), ttlSeconds);

    await prisma.$transaction(async (tx) => {
      for (const hitter of hitters) {
        await tx.cachedHitter.upsert({
          where: {
            playerId_date: {
              playerId: hitter.playerId,
              date,
            },
          },
          create: {
            playerId: hitter.playerId,
            playerName: hitter.playerName,
            date,
            teamId: hitter.team.id,
            teamName: hitter.team.name,
            teamAbbrev: hitter.team.abbreviation,
            opponentId: hitter.opponent.id,
            opponentName: hitter.opponent.name,
            opponentAbbrev: hitter.opponent.abbreviation,
            gameId: hitter.gameId,
            gameTime: hitter.gameTime,
            bats: hitter.bats,
            opposingPitcherId: hitter.opposingPitcher?.id ?? null,
            opposingPitcherName: hitter.opposingPitcher?.name ?? null,
            opposingPitcherThrows: hitter.opposingPitcher?.throws ?? null,
            seasonHr: hitter.seasonStats.hr,
            seasonPa: hitter.seasonStats.pa,
            seasonHrPerPa: hitter.seasonStats.hrPerPA,
            seasonIso: hitter.seasonStats.iso,
            seasonSlg: hitter.seasonStats.slg,
            seasonAvg: hitter.seasonStats.avg,
            priorSeasonYear: hitter.priorSeasonYear ?? null,
            priorSeasonHr: hitter.priorSeasonStats?.hr ?? null,
            priorSeasonPa: hitter.priorSeasonStats?.pa ?? null,
            priorSeasonHrPerPa: hitter.priorSeasonStats?.hrPerPA ?? null,
            priorSeasonIso: hitter.priorSeasonStats?.iso ?? null,
            priorSeasonSlg: hitter.priorSeasonStats?.slg ?? null,
            priorSeasonAvg: hitter.priorSeasonStats?.avg ?? null,
            recentHr: hitter.recentStats?.hr ?? null,
            recentPa: hitter.recentStats?.pa ?? null,
            recentHrPerPa: hitter.recentStats?.hrPerPA ?? null,
            recentIso: hitter.recentStats?.iso ?? null,
            recentDays: hitter.recentStats?.days ?? null,
            splitIsoVsHand: hitter.splitIsoVsHand ?? null,
            venueName: hitter.venue.name,
            venueParkFactor: hitter.venue.parkFactor ?? null,
            expiresAt,
          },
          update: {
            playerName: hitter.playerName,
            teamId: hitter.team.id,
            teamName: hitter.team.name,
            teamAbbrev: hitter.team.abbreviation,
            opponentId: hitter.opponent.id,
            opponentName: hitter.opponent.name,
            opponentAbbrev: hitter.opponent.abbreviation,
            gameId: hitter.gameId,
            gameTime: hitter.gameTime,
            bats: hitter.bats,
            opposingPitcherId: hitter.opposingPitcher?.id ?? null,
            opposingPitcherName: hitter.opposingPitcher?.name ?? null,
            opposingPitcherThrows: hitter.opposingPitcher?.throws ?? null,
            seasonHr: hitter.seasonStats.hr,
            seasonPa: hitter.seasonStats.pa,
            seasonHrPerPa: hitter.seasonStats.hrPerPA,
            seasonIso: hitter.seasonStats.iso,
            seasonSlg: hitter.seasonStats.slg,
            seasonAvg: hitter.seasonStats.avg,
            priorSeasonYear: hitter.priorSeasonYear ?? null,
            priorSeasonHr: hitter.priorSeasonStats?.hr ?? null,
            priorSeasonPa: hitter.priorSeasonStats?.pa ?? null,
            priorSeasonHrPerPa: hitter.priorSeasonStats?.hrPerPA ?? null,
            priorSeasonIso: hitter.priorSeasonStats?.iso ?? null,
            priorSeasonSlg: hitter.priorSeasonStats?.slg ?? null,
            priorSeasonAvg: hitter.priorSeasonStats?.avg ?? null,
            recentHr: hitter.recentStats?.hr ?? null,
            recentPa: hitter.recentStats?.pa ?? null,
            recentHrPerPa: hitter.recentStats?.hrPerPA ?? null,
            recentIso: hitter.recentStats?.iso ?? null,
            recentDays: hitter.recentStats?.days ?? null,
            splitIsoVsHand: hitter.splitIsoVsHand ?? null,
            venueName: hitter.venue.name,
            venueParkFactor: hitter.venue.parkFactor ?? null,
            fetchedAt: new Date(),
            expiresAt,
          },
        });
      }
    });

    await this.updateSystemStats({ lastHittersRefresh: new Date() });
  }

  private hitterSlateSnapshotKey(date: string, scope: string): string {
    return `${HITTER_SNAPSHOT_PREFIX}:${date}:${scope}`;
  }

  /**
   * Prebuilt hitter table payload (one CacheEntry read). Try exact game scope,
   * then fall back to full-slate snapshot filtered to requested games.
   */
  async getHitterSlateSnapshot(
    date: string,
    gameIds?: string[]
  ): Promise<HittersResponse | null> {
    const sortedScope = snapshotScopeKey(gameIds);
    const load = async (scope: string): Promise<HitterSlateSnapshotV1 | null> => {
      const entry = await prisma.cacheEntry.findUnique({
        where: { key: this.hitterSlateSnapshotKey(date, scope) },
      });
      if (!entry || isBefore(entry.expiresAt, new Date())) return null;
      try {
        return JSON.parse(entry.data) as HitterSlateSnapshotV1;
      } catch {
        return null;
      }
    };

    let wrapped = await load(sortedScope);
    let filteredFromAll = false;
    if (!wrapped && sortedScope !== 'all') {
      wrapped = await load('all');
      filteredFromAll = !!wrapped;
    }
    if (!wrapped) {
      this.stats.misses++;
      return null;
    }

    let hitters = wrapped.hitters.map((h) => ({ ...h, odds: h.odds ?? null }));
    if (filteredFromAll && gameIds?.length) {
      hitters = filterHittersByGameIds(hitters, gameIds).map((h) => ({ ...h, odds: h.odds ?? null }));
    }
    if (hitters.length === 0) {
      this.stats.misses++;
      return null;
    }

    this.stats.hits++;
    return {
      date: wrapped.date,
      hitters,
      lastUpdated: wrapped.lastStatsRefresh,
    };
  }

  private async loadHitterSlateSnapshotV1Fresh(
    date: string,
    scope: string
  ): Promise<HitterSlateSnapshotV1 | null> {
    const entry = await prisma.cacheEntry.findUnique({
      where: { key: this.hitterSlateSnapshotKey(date, scope) },
    });
    if (!entry || isBefore(entry.expiresAt, new Date())) return null;
    try {
      return JSON.parse(entry.data) as HitterSlateSnapshotV1;
    } catch {
      return null;
    }
  }

  private async putHitterSlateSnapshotPayload(
    payload: HitterSlateSnapshotV1,
    ttlSeconds = DEFAULT_TTL.hitterSlateSnapshot
  ): Promise<void> {
    const expiresAt = addSeconds(new Date(), ttlSeconds);
    const key = this.hitterSlateSnapshotKey(payload.date, payload.gameScope);
    await prisma.cacheEntry.upsert({
      where: { key },
      create: {
        key,
        data: JSON.stringify(payload),
        source: 'hitter-slate-snapshot-v1',
        ttlSeconds,
        expiresAt,
      },
      update: {
        data: JSON.stringify(payload),
        ttlSeconds,
        expiresAt,
        fetchedAt: new Date(),
      },
    });
  }

  async saveHitterSlateSnapshot(
    date: string,
    gameIds: string[] | undefined,
    hitters: HitterDailyRow[],
    lastStatsRefresh: string,
    ttlSeconds = DEFAULT_TTL.hitterSlateSnapshot
  ): Promise<void> {
    const scope = snapshotScopeKey(gameIds);
    const builtAt = new Date().toISOString();
    const payload: HitterSlateSnapshotV1 = {
      version: 1,
      builtAt,
      gameScope: scope,
      lastStatsRefresh,
      date,
      hitters: hitters.map((h) => ({ ...h, odds: null })),
    };
    await this.putHitterSlateSnapshotPayload(payload, ttlSeconds);
  }

  /**
   * Drop scoped snapshot keys (not `all`) so clients re-resolve from merged `all` blob.
   */
  async invalidateHitterSlateSnapshotScopedKeysForDate(date: string): Promise<void> {
    const entries = await prisma.cacheEntry.findMany({
      where: { key: { startsWith: `${HITTER_SNAPSHOT_PREFIX}:${date}:` } },
      select: { key: true },
    });
    /** Keys are hitter_slate:v1:{date}:{scope} — full-slate blob ends with `:all` */
    const scoped = entries.filter((e) => !e.key.endsWith(':all'));
    if (scoped.length === 0) return;
    await prisma.cacheEntry.deleteMany({
      where: { key: { in: scoped.map((s) => s.key) } },
    });
  }

  /**
   * Replace hitters for specific games inside the full-slate snapshot (probable SP / lineup change).
   * If no `all` snapshot exists yet, writes a scope-only blob for those games.
   */
  async mergeGamesIntoHitterSlateSnapshot(
    date: string,
    gameIds: string[],
    replacementHitters: HitterDailyRow[],
    lastStatsRefresh: string
  ): Promise<{ mergedIntoAll: boolean }> {
    if (!gameIds.length) {
      return { mergedIntoAll: false };
    }
    const gameSet = new Set(gameIds);
    const base = await this.loadHitterSlateSnapshotV1Fresh(date, 'all');
    const normalizedNew = replacementHitters.map((h) => ({ ...h, odds: null as null }));

    if (!base) {
      await this.saveHitterSlateSnapshot(
        date,
        gameIds,
        replacementHitters,
        lastStatsRefresh
      );
      return { mergedIntoAll: false };
    }

    const kept = base.hitters.filter((h) => !gameSet.has(h.gameId));
    const payload: HitterSlateSnapshotV1 = {
      ...base,
      builtAt: new Date().toISOString(),
      gameScope: 'all',
      lastStatsRefresh,
      hitters: [...kept, ...normalizedNew],
    };
    await this.putHitterSlateSnapshotPayload(payload);
    await this.invalidateHitterSlateSnapshotScopedKeysForDate(date);
    return { mergedIntoAll: true };
  }

  /** Remove normalized rows for a game before partial refresh (lineup change). */
  async deleteCachedHittersForGames(date: string, gameIds: string[]): Promise<void> {
    if (!gameIds.length) return;
    await prisma.cachedHitter.deleteMany({
      where: { date, gameId: { in: gameIds } },
    });
  }

  async getHitterSlateSnapshotStale(
    date: string,
    gameIds?: string[]
  ): Promise<HittersResponse | null> {
    const sortedScope = snapshotScopeKey(gameIds);
    const load = async (scope: string): Promise<HitterSlateSnapshotV1 | null> => {
      const entry = await prisma.cacheEntry.findUnique({
        where: { key: this.hitterSlateSnapshotKey(date, scope) },
      });
      if (!entry) return null;
      try {
        return JSON.parse(entry.data) as HitterSlateSnapshotV1;
      } catch {
        return null;
      }
    };
    let wrapped = await load(sortedScope);
    let filteredFromAll = false;
    if (!wrapped && sortedScope !== 'all') {
      wrapped = await load('all');
      filteredFromAll = !!wrapped;
    }
    if (!wrapped) return null;
    let hitters = wrapped.hitters.map((h) => ({ ...h, odds: h.odds ?? null }));
    if (filteredFromAll && gameIds?.length) {
      hitters = filterHittersByGameIds(hitters, gameIds).map((h) => ({ ...h, odds: h.odds ?? null }));
    }
    if (hitters.length === 0) return null;
    return {
      date: wrapped.date,
      hitters,
      lastUpdated: wrapped.lastStatsRefresh,
    };
  }

  async invalidateHitterSlateSnapshotsForDate(date: string): Promise<void> {
    await prisma.cacheEntry.deleteMany({
      where: { key: { startsWith: `${HITTER_SNAPSHOT_PREFIX}:${date}:` } },
    });
  }

  // Pitchers list (full BFF response as JSON — avoids repeated stats-service work)

  private pitchersCacheKey(date: string, gameIds?: string[]): string {
    const g =
      gameIds && gameIds.length > 0 ? [...gameIds].sort().join(',') : 'all';
    return `bff:pitchers:${date}:${g}`;
  }

  async getPitchers(
    date: string,
    gameIds?: string[]
  ): Promise<(PitchersResponse & { _sampleData?: boolean }) | null> {
    const entry = await prisma.cacheEntry.findUnique({
      where: { key: this.pitchersCacheKey(date, gameIds) },
    });
    if (!entry || isBefore(entry.expiresAt, new Date())) {
      this.stats.misses++;
      return null;
    }
    try {
      const parsed = JSON.parse(entry.data) as PitchersResponse & {
        _sampleData?: boolean;
      };
      this.stats.hits++;
      return parsed;
    } catch {
      this.stats.misses++;
      return null;
    }
  }

  /** Last good payload even if TTL expired (error fallback). */
  async getPitchersStale(
    date: string,
    gameIds?: string[]
  ): Promise<(PitchersResponse & { _sampleData?: boolean }) | null> {
    const entry = await prisma.cacheEntry.findUnique({
      where: { key: this.pitchersCacheKey(date, gameIds) },
    });
    if (!entry) return null;
    try {
      return JSON.parse(entry.data) as PitchersResponse & {
        _sampleData?: boolean;
      };
    } catch {
      return null;
    }
  }

  private hittersSummaryKey(date: string, gameIds?: string[]): string {
    const g =
      gameIds && gameIds.length > 0 ? [...gameIds].sort().join(',') : 'all';
    return `bff:hitters:summary:${date}:${g}`;
  }

  /** JSON blob cache for fast summary hitters (matches BFF HittersResponse shape). */
  async getHittersSummary(
    date: string,
    gameIds?: string[]
  ): Promise<HittersResponse | null> {
    const entry = await prisma.cacheEntry.findUnique({
      where: { key: this.hittersSummaryKey(date, gameIds) },
    });
    if (!entry || isBefore(entry.expiresAt, new Date())) {
      this.stats.misses++;
      return null;
    }
    try {
      const parsed = JSON.parse(entry.data) as HittersResponse;
      this.stats.hits++;
      return parsed;
    } catch {
      this.stats.misses++;
      return null;
    }
  }

  async saveHittersSummary(
    date: string,
    gameIds: string[] | undefined,
    payload: HittersResponse,
    ttlSeconds = DEFAULT_TTL.hitters
  ): Promise<void> {
    const expiresAt = addSeconds(new Date(), ttlSeconds);
    const key = this.hittersSummaryKey(date, gameIds);
    await prisma.cacheEntry.upsert({
      where: { key },
      create: {
        key,
        data: JSON.stringify(payload),
        source: 'bff-hitters-summary',
        ttlSeconds,
        expiresAt,
      },
      update: {
        data: JSON.stringify(payload),
        ttlSeconds,
        expiresAt,
        fetchedAt: new Date(),
      },
    });
  }

  /** Expired summary payload for error fallback. */
  async getHittersSummaryStale(
    date: string,
    gameIds?: string[]
  ): Promise<HittersResponse | null> {
    const entry = await prisma.cacheEntry.findUnique({
      where: { key: this.hittersSummaryKey(date, gameIds) },
    });
    if (!entry) return null;
    try {
      return JSON.parse(entry.data) as HittersResponse;
    } catch {
      return null;
    }
  }

  async savePitchers(
    date: string,
    gameIds: string[] | undefined,
    payload: PitchersResponse & { _sampleData?: boolean },
    ttlSeconds = DEFAULT_TTL.pitchers
  ): Promise<void> {
    const expiresAt = addSeconds(new Date(), ttlSeconds);
    const key = this.pitchersCacheKey(date, gameIds);
    await prisma.cacheEntry.upsert({
      where: { key },
      create: {
        key,
        data: JSON.stringify(payload),
        source: 'bff-pitchers',
        ttlSeconds,
        expiresAt,
      },
      update: {
        data: JSON.stringify(payload),
        ttlSeconds,
        expiresAt,
        fetchedAt: new Date(),
      },
    });
  }

  // Odds snapshot caching

  async saveOddsSnapshots(
    date: string,
    snapshots: Map<string, OddsSnapshot>
  ): Promise<void> {
    await prisma.$transaction(async (tx) => {
      for (const [playerId, snapshot] of snapshots) {
        if (!snapshot.best) continue;

        const previousSnapshot = await tx.oddsSnapshot.findFirst({
          where: { playerId, date },
          orderBy: { fetchedAt: 'desc' },
        });

        await tx.oddsSnapshot.create({
          data: {
            playerId,
            date,
            eventId: snapshot.eventId,
            marketType: snapshot.marketType,
            bestBook: snapshot.best.book,
            bestPrice: snapshot.best.priceAmerican,
            bestImpliedProb: snapshot.best.impliedProb,
            booksJson: JSON.stringify(snapshot.books),
            previousPrice: previousSnapshot?.bestPrice,
            movementDir: snapshot.movement?.direction,
            isStale: snapshot.isStale,
            lastUpdated: snapshot.lastUpdated ? new Date(snapshot.lastUpdated) : null,
          },
        });
      }
    });

    await this.updateSystemStats({ lastOddsRefresh: new Date() });
  }

  async getOddsHistory(playerId: string, date: string, limit = 20): Promise<OddsSnapshot[]> {
    const snapshots = await prisma.oddsSnapshot.findMany({
      where: { playerId, date },
      orderBy: { fetchedAt: 'desc' },
      take: limit,
    });

    return snapshots.map(this.mapDbSnapshotToOddsSnapshot);
  }

  // Player detail caching

  async getPlayerDetail(playerId: string, date: string): Promise<PlayerResponse | null> {
    const cached = await prisma.cachedPlayerDetail.findUnique({
      where: {
        playerId_date: { playerId, date },
      },
    });

    if (!cached || isBefore(cached.expiresAt, new Date())) {
      this.stats.misses++;
      return null;
    }

    this.stats.hits++;

    return {
      player: this.mapCachedDetailToPlayerDetail(cached),
      lastUpdated: cached.fetchedAt.toISOString(),
    };
  }

  async savePlayerDetail(
    playerId: string,
    date: string,
    detail: PlayerDetail,
    ttlSeconds = DEFAULT_TTL.player
  ): Promise<void> {
    const expiresAt = addSeconds(new Date(), ttlSeconds);

    await prisma.cachedPlayerDetail.upsert({
      where: {
        playerId_date: { playerId, date },
      },
      create: {
        playerId,
        date,
        playerName: detail.player.name,
        firstName: detail.player.firstName,
        lastName: detail.player.lastName,
        teamId: detail.player.team.id,
        teamName: detail.player.team.name,
        teamAbbrev: detail.player.team.abbreviation,
        position: detail.player.position,
        bats: detail.player.bats,
        throws: detail.player.throws,
        gameId: detail.currentGame?.gameId,
        opponentId: detail.currentGame?.opponent?.id,
        opponentName: detail.currentGame?.opponent?.name,
        opponentAbbrev: detail.currentGame?.opponent?.abbreviation,
        gameTime: detail.currentGame?.gameTime,
        venueId: detail.currentGame?.venue?.id,
        venueName: detail.currentGame?.venue?.name,
        venueParkFactor: detail.currentGame?.venue?.parkFactor,
        opposingPitcherId: detail.currentGame?.opposingPitcher?.id,
        opposingPitcherName: detail.currentGame?.opposingPitcher?.name,
        opposingPitcherThrows: detail.currentGame?.opposingPitcher?.throws,
        seasonStatsJson: JSON.stringify(detail.seasonStats),
        recentStatsJson: detail.recentStats ? JSON.stringify(detail.recentStats) : null,
        splitsJson: detail.splits ? JSON.stringify(detail.splits) : null,
        expiresAt,
      },
      update: {
        playerName: detail.player.name,
        firstName: detail.player.firstName,
        lastName: detail.player.lastName,
        teamId: detail.player.team.id,
        teamName: detail.player.team.name,
        teamAbbrev: detail.player.team.abbreviation,
        position: detail.player.position,
        bats: detail.player.bats,
        throws: detail.player.throws,
        gameId: detail.currentGame?.gameId,
        opponentId: detail.currentGame?.opponent?.id,
        opponentName: detail.currentGame?.opponent?.name,
        opponentAbbrev: detail.currentGame?.opponent?.abbreviation,
        gameTime: detail.currentGame?.gameTime,
        venueId: detail.currentGame?.venue?.id,
        venueName: detail.currentGame?.venue?.name,
        venueParkFactor: detail.currentGame?.venue?.parkFactor,
        opposingPitcherId: detail.currentGame?.opposingPitcher?.id,
        opposingPitcherName: detail.currentGame?.opposingPitcher?.name,
        opposingPitcherThrows: detail.currentGame?.opposingPitcher?.throws,
        seasonStatsJson: JSON.stringify(detail.seasonStats),
        recentStatsJson: detail.recentStats ? JSON.stringify(detail.recentStats) : null,
        splitsJson: detail.splits ? JSON.stringify(detail.splits) : null,
        fetchedAt: new Date(),
        expiresAt,
      },
    });
  }

  // Cache management

  async cleanExpired(): Promise<{ deleted: number }> {
    const now = new Date();

    const [games, hitters, players, entries] = await prisma.$transaction([
      prisma.cachedGame.deleteMany({ where: { expiresAt: { lt: now } } }),
      prisma.cachedHitter.deleteMany({ where: { expiresAt: { lt: now } } }),
      prisma.cachedPlayerDetail.deleteMany({ where: { expiresAt: { lt: now } } }),
      prisma.cacheEntry.deleteMany({ where: { expiresAt: { lt: now } } }),
    ]);

    return {
      deleted: games.count + hitters.count + players.count + entries.count,
    };
  }

  async clearAll(): Promise<void> {
    await prisma.$transaction([
      prisma.oddsSnapshot.deleteMany(),
      prisma.cachedHitter.deleteMany(),
      prisma.cachedGame.deleteMany(),
      prisma.cachedPlayerDetail.deleteMany(),
      prisma.cacheEntry.deleteMany(),
    ]);
  }

  async clearForDate(date: string): Promise<void> {
    await prisma.$transaction([
      prisma.oddsSnapshot.deleteMany({ where: { date } }),
      prisma.cachedHitter.deleteMany({ where: { date } }),
      prisma.cachedGame.deleteMany({ where: { date } }),
      prisma.cachedPlayerDetail.deleteMany({ where: { date } }),
      prisma.cacheEntry.deleteMany({
        where: {
          OR: [
            { key: { startsWith: `bff:pitchers:${date}:` } },
            { key: { startsWith: `bff:hitters:summary:${date}:` } },
            { key: { startsWith: `${HITTER_SNAPSHOT_PREFIX}:${date}:` } },
          ],
        },
      }),
    ]);
  }

  async getStats(): Promise<CacheStats> {
    const systemStats = await prisma.systemStats.findUnique({
      where: { id: 'system' },
    });

    const total = this.stats.hits + this.stats.misses;

    return {
      hits: this.stats.hits,
      misses: this.stats.misses,
      totalRequests: total,
      hitRate: total > 0 ? this.stats.hits / total : 0,
      lastSlateRefresh: systemStats?.lastSlateRefresh || null,
      lastHittersRefresh: systemStats?.lastHittersRefresh || null,
      lastOddsRefresh: systemStats?.lastOddsRefresh || null,
    };
  }

  async getCounts(): Promise<{
    games: number;
    hitters: number;
    playerDetails: number;
    oddsSnapshots: number;
  }> {
    const [games, hitters, playerDetails, oddsSnapshots] = await prisma.$transaction([
      prisma.cachedGame.count(),
      prisma.cachedHitter.count(),
      prisma.cachedPlayerDetail.count(),
      prisma.oddsSnapshot.count(),
    ]);

    return { games, hitters, playerDetails, oddsSnapshots };
  }

  // Private helper methods

  private async updateSystemStats(updates: Partial<{
    lastSlateRefresh: Date;
    lastHittersRefresh: Date;
    lastOddsRefresh: Date;
  }>): Promise<void> {
    await prisma.systemStats.upsert({
      where: { id: 'system' },
      create: { id: 'system', ...updates },
      update: updates,
    });
  }

  private mapCachedGameToGame(cached: any): Game {
    return {
      id: String(cached.id),
      date: cached.date,
      startTime: cached.startTime,
      homeTeam: {
        id: cached.homeTeamId,
        name: cached.homeTeamName,
        abbreviation: cached.homeTeamAbbrev,
      },
      awayTeam: {
        id: cached.awayTeamId,
        name: cached.awayTeamName,
        abbreviation: cached.awayTeamAbbrev,
      },
      venue: {
        id: cached.venueId,
        name: cached.venueName,
        parkFactor: cached.venueParkFactor,
      },
      probablePitchers: cached.homePitcherId || cached.awayPitcherId ? {
        home: cached.homePitcherId ? {
          id: cached.homePitcherId,
          name: cached.homePitcherName,
          throws: cached.homePitcherThrows as 'L' | 'R',
        } : undefined,
        away: cached.awayPitcherId ? {
          id: cached.awayPitcherId,
          name: cached.awayPitcherName,
          throws: cached.awayPitcherThrows as 'L' | 'R',
        } : undefined,
      } : undefined,
      status: cached.status as Game['status'],
    };
  }

  private mapCachedHitterToRow(cached: any): HitterDailyRow {
    const latestOdds = cached.oddsSnapshots?.[0];
    
    return {
      playerId: cached.playerId,
      playerName: cached.playerName,
      team: {
        id: cached.teamId,
        name: cached.teamName,
        abbreviation: cached.teamAbbrev,
      },
      opponent: {
        id: cached.opponentId,
        name: cached.opponentName,
        abbreviation: cached.opponentAbbrev,
      },
      gameId: cached.gameId,
      gameTime: cached.gameTime,
      bats: cached.bats as 'L' | 'R' | 'S',
      opposingPitcher: cached.opposingPitcherId ? {
        id: cached.opposingPitcherId,
        name: cached.opposingPitcherName,
        throws: cached.opposingPitcherThrows as 'L' | 'R',
      } : undefined,
      seasonStats: {
        hr: cached.seasonHr,
        pa: cached.seasonPa,
        hrPerPA: cached.seasonHrPerPa,
        iso: cached.seasonIso,
        slg: cached.seasonSlg,
        avg: cached.seasonAvg,
      },
      priorSeasonYear: cached.priorSeasonYear ?? null,
      priorSeasonStats:
        cached.priorSeasonYear != null && cached.priorSeasonPa != null
          ? {
              hr: cached.priorSeasonHr ?? 0,
              pa: cached.priorSeasonPa,
              hrPerPA: cached.priorSeasonHrPerPa ?? 0,
              iso: cached.priorSeasonIso ?? 0,
              slg: cached.priorSeasonSlg ?? 0,
              avg: cached.priorSeasonAvg ?? 0,
            }
          : null,
      recentStats: cached.recentHr !== null ? {
        hr: cached.recentHr,
        pa: cached.recentPa,
        hrPerPA: cached.recentHrPerPa,
        iso: cached.recentIso,
        days: cached.recentDays,
      } : undefined,
      splitIsoVsHand: cached.splitIsoVsHand,
      venue: {
        name: cached.venueName,
        parkFactor: cached.venueParkFactor,
      },
      odds: latestOdds ? this.mapDbSnapshotToOddsSnapshot(latestOdds) : null,
    };
  }

  private mapDbSnapshotToOddsSnapshot(db: any): OddsSnapshot {
    const books = db.booksJson ? JSON.parse(db.booksJson) : [];
    
    return {
      eventId: db.eventId,
      marketType: db.marketType as any,
      playerId: db.playerId,
      best: db.bestBook ? {
        id: `${db.bestBook}-${db.playerId}`,
        book: db.bestBook,
        marketType: db.marketType as any,
        eventId: db.eventId,
        playerId: db.playerId,
        line: 0.5,
        priceAmerican: db.bestPrice,
        impliedProb: db.bestImpliedProb,
        timestamp: db.fetchedAt.toISOString(),
        source: 'cache',
      } : null,
      books,
      lastUpdated: db.lastUpdated?.toISOString() || null,
      isStale: db.isStale,
      movement: db.movementDir ? {
        previousPriceAmerican: db.previousPrice,
        currentPriceAmerican: db.bestPrice,
        direction: db.movementDir as 'UP' | 'DOWN' | 'FLAT',
      } : undefined,
    };
  }

  private mapCachedDetailToPlayerDetail(cached: any): PlayerDetail {
    const seasonStats = JSON.parse(cached.seasonStatsJson);
    const recentStats = cached.recentStatsJson ? JSON.parse(cached.recentStatsJson) : undefined;
    const splits = cached.splitsJson ? JSON.parse(cached.splitsJson) : undefined;

    return {
      player: {
        id: cached.playerId,
        name: cached.playerName,
        firstName: cached.firstName,
        lastName: cached.lastName,
        team: {
          id: cached.teamId,
          name: cached.teamName,
          abbreviation: cached.teamAbbrev,
        },
        position: cached.position,
        bats: cached.bats as 'L' | 'R' | 'S',
        throws: cached.throws as 'L' | 'R',
      },
      currentGame: cached.gameId ? {
        gameId: cached.gameId,
        opponent: {
          id: cached.opponentId,
          name: cached.opponentName,
          abbreviation: cached.opponentAbbrev,
        },
        gameTime: cached.gameTime,
        venue: {
          id: cached.venueId,
          name: cached.venueName,
          parkFactor: cached.venueParkFactor,
        },
        opposingPitcher: cached.opposingPitcherId ? {
          id: cached.opposingPitcherId,
          name: cached.opposingPitcherName,
          throws: cached.opposingPitcherThrows as 'L' | 'R',
        } : undefined,
      } : undefined,
      seasonStats,
      recentStats,
      splits,
    };
  }
}

export const cacheService = new CacheService();
