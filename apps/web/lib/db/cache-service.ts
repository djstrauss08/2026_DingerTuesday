import { prisma } from './client';
import type { 
  Game, 
  HitterDailyRow, 
  PlayerDetail, 
  OddsSnapshot,
  SlateResponse,
  HittersResponse,
  PlayerResponse 
} from '../types';
import { addSeconds, isBefore } from 'date-fns';

/**
 * Cache service for persisting API responses in SQLite.
 * Provides TTL-based caching with automatic expiration.
 */

const DEFAULT_TTL = {
  slate: 300,      // 5 minutes
  hitters: 300,    // 5 minutes
  player: 600,     // 10 minutes
  odds: 60,        // 1 minute
};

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
            opposingPitcherId: hitter.opposingPitcher?.id,
            opposingPitcherName: hitter.opposingPitcher?.name,
            opposingPitcherThrows: hitter.opposingPitcher?.throws,
            seasonHr: hitter.seasonStats.hr,
            seasonPa: hitter.seasonStats.pa,
            seasonHrPerPa: hitter.seasonStats.hrPerPA,
            seasonIso: hitter.seasonStats.iso,
            seasonSlg: hitter.seasonStats.slg,
            seasonAvg: hitter.seasonStats.avg,
            recentHr: hitter.recentStats?.hr,
            recentPa: hitter.recentStats?.pa,
            recentHrPerPa: hitter.recentStats?.hrPerPA,
            recentIso: hitter.recentStats?.iso,
            recentDays: hitter.recentStats?.days,
            splitIsoVsHand: hitter.splitIsoVsHand,
            venueName: hitter.venue.name,
            venueParkFactor: hitter.venue.parkFactor,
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
            opposingPitcherId: hitter.opposingPitcher?.id,
            opposingPitcherName: hitter.opposingPitcher?.name,
            opposingPitcherThrows: hitter.opposingPitcher?.throws,
            seasonHr: hitter.seasonStats.hr,
            seasonPa: hitter.seasonStats.pa,
            seasonHrPerPa: hitter.seasonStats.hrPerPA,
            seasonIso: hitter.seasonStats.iso,
            seasonSlg: hitter.seasonStats.slg,
            seasonAvg: hitter.seasonStats.avg,
            recentHr: hitter.recentStats?.hr,
            recentPa: hitter.recentStats?.pa,
            recentHrPerPa: hitter.recentStats?.hrPerPA,
            recentIso: hitter.recentStats?.iso,
            recentDays: hitter.recentStats?.days,
            splitIsoVsHand: hitter.splitIsoVsHand,
            venueName: hitter.venue.name,
            venueParkFactor: hitter.venue.parkFactor,
            fetchedAt: new Date(),
            expiresAt,
          },
        });
      }
    });

    await this.updateSystemStats({ lastHittersRefresh: new Date() });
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
      id: cached.id,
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
