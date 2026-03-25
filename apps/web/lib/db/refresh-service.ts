import { fetchSlate, fetchPlayers } from '../stats/client';
import { fetchOddsForPlayers } from '../odds';
import { cacheService } from './cache-service';
import type { Game, HitterDailyRow } from '../types';

/**
 * Background refresh service for keeping cached data fresh.
 * Can be triggered via API endpoint or scheduled job.
 */

export interface RefreshResult {
  type: 'slate' | 'hitters' | 'odds';
  date: string;
  success: boolean;
  itemCount?: number;
  error?: string;
  durationMs: number;
  /** Partial game refresh merged into full-slate snapshot (no full-day wipe). */
  snapshotMergedIntoAll?: boolean;
}

export interface RefreshAllResult {
  date: string;
  results: RefreshResult[];
  totalDurationMs: number;
}

export async function refreshSlate(date: string): Promise<RefreshResult> {
  const start = Date.now();
  
  try {
    const data = await fetchSlate(date);
    
    const games: Game[] = data.games.map(g => ({
      id: g.id,
      date: g.date,
      startTime: g.start_time,
      homeTeam: g.home_team,
      awayTeam: g.away_team,
      venue: {
        id: g.venue.id,
        name: g.venue.name,
        parkFactor: g.venue.park_factor,
      },
      probablePitchers: g.probable_pitchers ? {
        home: g.probable_pitchers.home ? {
          id: g.probable_pitchers.home.id,
          name: g.probable_pitchers.home.name,
          throws: g.probable_pitchers.home.throws,
        } : undefined,
        away: g.probable_pitchers.away ? {
          id: g.probable_pitchers.away.id,
          name: g.probable_pitchers.away.name,
          throws: g.probable_pitchers.away.throws,
        } : undefined,
      } : undefined,
      status: g.status as Game['status'],
    }));
    
    await cacheService.saveSlate(date, games);
    
    return {
      type: 'slate',
      date,
      success: true,
      itemCount: games.length,
      durationMs: Date.now() - start,
    };
  } catch (error) {
    return {
      type: 'slate',
      date,
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      durationMs: Date.now() - start,
    };
  }
}

export async function refreshHitters(
  date: string,
  gameIds?: string[],
  options?: { skipSlate?: boolean }
): Promise<RefreshResult> {
  const start = Date.now();
  
  try {
    const isPartialGame = !!(gameIds && gameIds.length > 0);
    if (!options?.skipSlate && !isPartialGame) {
      const slateResult = await refreshSlate(date);
      if (!slateResult.success) {
        return {
          type: 'hitters',
          date,
          success: false,
          error: `Slate required before hitter rows (FK): ${slateResult.error ?? 'unknown'}`,
          durationMs: Date.now() - start,
        };
      }
    }

    const data = await fetchPlayers(date, gameIds, { depth: 'full' });
    
    const hitters: HitterDailyRow[] = data.hitters.map(h => ({
      playerId: h.player_id,
      playerName: h.player_name,
      team: h.team,
      opponent: h.opponent,
      gameId: h.game_id,
      gameTime: h.game_time,
      bats: h.bats,
      opposingPitcher: h.opposing_pitcher ? {
        id: h.opposing_pitcher.id,
        name: h.opposing_pitcher.name,
        throws: h.opposing_pitcher.throws,
      } : undefined,
      seasonStats: {
        hr: h.season_stats.home_runs,
        pa: h.season_stats.plate_appearances,
        hrPerPA: h.season_stats.hr_per_pa,
        iso: h.season_stats.iso,
        slg: h.season_stats.slg,
        avg: h.season_stats.avg,
      },
      priorSeasonYear: h.prior_season_year ?? null,
      priorSeasonStats:
        h.prior_season_stats && h.prior_season_year != null
          ? {
              hr: h.prior_season_stats.home_runs,
              pa: h.prior_season_stats.plate_appearances,
              hrPerPA: h.prior_season_stats.hr_per_pa,
              iso: h.prior_season_stats.iso,
              slg: h.prior_season_stats.slg,
              avg: h.prior_season_stats.avg,
            }
          : null,
      recentStats: h.recent_stats ? {
        hr: h.recent_stats.home_runs,
        pa: h.recent_stats.plate_appearances,
        hrPerPA: h.recent_stats.hr_per_pa,
        iso: h.recent_stats.iso,
        days: h.recent_stats.days,
      } : undefined,
      splitIsoVsHand: h.split_iso_vs_hand,
      venue: {
        name: h.venue_name,
        parkFactor: h.venue_park_factor,
      },
      odds: null,
    }));
    
    if (gameIds && gameIds.length > 0) {
      await cacheService.deleteCachedHittersForGames(date, gameIds);
    }
    await cacheService.saveHitters(date, hitters);

    let snapshotMergedIntoAll: boolean | undefined;
    if (gameIds && gameIds.length > 0) {
      const { mergedIntoAll } = await cacheService.mergeGamesIntoHitterSlateSnapshot(
        date,
        gameIds,
        hitters,
        data.last_updated
      );
      snapshotMergedIntoAll = mergedIntoAll;
    } else {
      await cacheService.saveHitterSlateSnapshot(
        date,
        undefined,
        hitters,
        data.last_updated
      );
      snapshotMergedIntoAll = true;
    }

    return {
      type: 'hitters',
      date,
      success: true,
      itemCount: hitters.length,
      durationMs: Date.now() - start,
      snapshotMergedIntoAll,
    };
  } catch (error) {
    return {
      type: 'hitters',
      date,
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      durationMs: Date.now() - start,
    };
  }
}

export async function refreshOdds(date: string, playerIds: string[]): Promise<RefreshResult> {
  const start = Date.now();
  
  try {
    const eventId = `${date}-slate`;
    const oddsMap = await fetchOddsForPlayers(date, playerIds, eventId);
    
    await cacheService.saveOddsSnapshots(date, oddsMap);
    
    return {
      type: 'odds',
      date,
      success: true,
      itemCount: oddsMap.size,
      durationMs: Date.now() - start,
    };
  } catch (error) {
    return {
      type: 'odds',
      date,
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      durationMs: Date.now() - start,
    };
  }
}

export async function refreshAll(date: string): Promise<RefreshAllResult> {
  const start = Date.now();
  const results: RefreshResult[] = [];
  
  const slateResult = await refreshSlate(date);
  results.push(slateResult);
  
  if (slateResult.success) {
    const hittersResult = await refreshHitters(date, undefined, { skipSlate: true });
    results.push(hittersResult);
    
    if (hittersResult.success) {
      const cached = await cacheService.getHitters(date);
      if (cached && cached.hitters.length > 0) {
        const playerIds = cached.hitters.map(h => h.playerId);
        const oddsResult = await refreshOdds(date, playerIds);
        results.push(oddsResult);
      }
    }
  }
  
  return {
    date,
    results,
    totalDurationMs: Date.now() - start,
  };
}

let refreshInterval: NodeJS.Timeout | null = null;

export function startAutoRefresh(
  date: string,
  intervalMs: number = 300000
): void {
  if (refreshInterval) {
    clearInterval(refreshInterval);
  }
  
  console.log(`[RefreshService] Starting auto-refresh for ${date} every ${intervalMs}ms`);
  
  refreshInterval = setInterval(async () => {
    console.log(`[RefreshService] Auto-refreshing ${date}`);
    const result = await refreshAll(date);
    console.log(`[RefreshService] Refresh completed in ${result.totalDurationMs}ms`);
  }, intervalMs);
}

export function stopAutoRefresh(): void {
  if (refreshInterval) {
    clearInterval(refreshInterval);
    refreshInterval = null;
    console.log('[RefreshService] Auto-refresh stopped');
  }
}

export function isAutoRefreshRunning(): boolean {
  return refreshInterval !== null;
}
