import { NextRequest, NextResponse } from 'next/server';
import { fetchPlayers } from '@/lib/stats/client';
import { fetchOddsForPlayers } from '@/lib/odds';
import { cacheService } from '@/lib/db';
import {
  attachTimingHeaders,
  createTimingCollector,
} from '@/lib/server-timing';
import type { HittersResponse, HitterDailyRow, OddsSnapshot } from '@/lib/types';
import type { StatsServiceHitter } from '@/lib/stats/client';

function mapServiceHitterToRow(
  h: StatsServiceHitter,
  oddsMap: Map<string, OddsSnapshot>
): HitterDailyRow {
  return {
    playerId: h.player_id,
    playerName: h.player_name,
    team: h.team,
    opponent: h.opponent,
    gameId: h.game_id,
    gameTime: h.game_time,
    bats: h.bats,
    opposingPitcher: h.opposing_pitcher
      ? {
          id: h.opposing_pitcher.id,
          name: h.opposing_pitcher.name,
          throws: h.opposing_pitcher.throws,
        }
      : undefined,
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
    recentStats: h.recent_stats
      ? {
          hr: h.recent_stats.home_runs,
          pa: h.recent_stats.plate_appearances,
          hrPerPA: h.recent_stats.hr_per_pa,
          iso: h.recent_stats.iso,
          days: h.recent_stats.days,
        }
      : undefined,
    splitIsoVsHand: h.split_iso_vs_hand,
    venue: {
      name: h.venue_name,
      parkFactor: h.venue_park_factor,
    },
    odds: oddsMap.get(h.player_id) || null,
  };
}

function persistHittersCache(
  date: string,
  hitters: HitterDailyRow[],
  oddsMap: Map<string, OddsSnapshot>
) {
  void (async () => {
    try {
      await cacheService.saveHitters(date, hitters);
      if (oddsMap.size > 0) {
        await cacheService.saveOddsSnapshots(date, oddsMap);
      }
    } catch (err) {
      console.error('Background hitter cache persist failed:', err);
    }
  })();
}

async function attachOddsToHitters(
  date: string,
  hitters: HitterDailyRow[],
  collector: ReturnType<typeof createTimingCollector>
): Promise<HitterDailyRow[]> {
  const playerIds = hitters.map((h) => h.playerId);
  if (playerIds.length === 0) return hitters;
  const eventId = `${date}-slate`;
  const tOdds = performance.now();
  let oddsMap: Map<string, OddsSnapshot> = new Map();
  const playerNamesById = Object.fromEntries(
    hitters.map((h) => [h.playerId, h.playerName])
  );
  try {
    oddsMap = await fetchOddsForPlayers(date, playerIds, eventId, {
      playerNamesById,
    });
  } catch (oddsError) {
    console.warn('Failed to fetch odds, continuing without:', oddsError);
  }
  collector.span('fetchOddsForPlayers', tOdds);
  return hitters.map((h) => ({
    ...h,
    odds: oddsMap.get(h.playerId) || null,
  }));
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const date = searchParams.get('date');
  const gameIdsParam = searchParams.get('gameIds');
  const gameIds = gameIdsParam
    ? gameIdsParam.split(',').filter(Boolean)
    : undefined;
  const skipCache = searchParams.get('skipCache') === 'true';
  const depth =
    searchParams.get('depth') === 'summary' ? 'summary' : 'full';
  const includeOdds = searchParams.get('includeOdds') !== 'false';
  const noSnapshot = searchParams.get('noSnapshot') === 'true';

  const collector = createTimingCollector();

  if (!date) {
    return NextResponse.json(
      {
        code: 'MISSING_DATE',
        message: 'Date parameter is required',
        source: 'bff',
        retryable: false,
      },
      { status: 400 }
    );
  }

  try {
    if (!skipCache) {
      if (depth === 'full' && !noSnapshot) {
        const tSnap = performance.now();
        const snap = await cacheService.getHitterSlateSnapshot(date, gameIds);
        collector.span('cache_hitters_snapshot', tSnap);
        if (snap) {
          let hittersOut = snap.hitters;
          if (includeOdds) {
            hittersOut = await attachOddsToHitters(
              date,
              hittersOut,
              collector
            );
          }
          const devTiming =
            process.env.NODE_ENV === 'development'
              ? collector.toJson()
              : undefined;
          const headers = new Headers();
          attachTimingHeaders(headers, collector);
          return NextResponse.json(
            {
              date: snap.date,
              hitters: hittersOut,
              lastUpdated: snap.lastUpdated,
              _depth: 'full',
              _source: 'snapshot',
              _cached: true,
              ...(devTiming && Object.keys(devTiming).length > 0
                ? { _timingMs: devTiming }
                : {}),
            } satisfies HittersResponse,
            { headers }
          );
        }
      }

      if (depth === 'summary') {
        const tCache = performance.now();
        const summaryCached = await cacheService.getHittersSummary(
          date,
          gameIds
        );
        collector.span('cache_hitters_summary', tCache);
        if (summaryCached) {
          const headers = new Headers();
          attachTimingHeaders(headers, collector);
          return NextResponse.json({
            ...summaryCached,
            _cached: true,
            _source: 'cache_rows',
          });
        }
      } else {
        const tCache = performance.now();
        const cached = await cacheService.getHitters(date, gameIds);
        collector.span('cache_hitters_full', tCache);
        if (cached) {
          const headers = new Headers();
          attachTimingHeaders(headers, collector);
          return NextResponse.json({
            ...cached,
            _cached: true,
            _source: 'cache_rows',
          });
        }
      }
    }

    const tPlayers = performance.now();
    const data = await fetchPlayers(date, gameIds, { depth });
    collector.span('fetchPlayers', tPlayers);

    const playerIds = data.hitters.map((h) => h.player_id);
    const eventId = `${date}-slate`;

    let oddsMap: Map<string, OddsSnapshot> = new Map();
    if (includeOdds && playerIds.length > 0) {
      const tOdds = performance.now();
      const playerNamesById = Object.fromEntries(
        data.hitters.map((h) => [h.player_id, h.player_name])
      );
      try {
        oddsMap = await fetchOddsForPlayers(date, playerIds, eventId, {
          playerNamesById,
        });
      } catch (oddsError) {
        console.warn('Failed to fetch odds, continuing without:', oddsError);
      }
      collector.span('fetchOddsForPlayers', tOdds);
    }

    const hitters: HitterDailyRow[] = data.hitters.map((h) =>
      mapServiceHitterToRow(h, oddsMap)
    );

    const devTiming =
      process.env.NODE_ENV === 'development'
        ? {
            ...(data._timingMs && typeof data._timingMs === 'object'
              ? data._timingMs
              : {}),
            ...collector.toJson(),
          }
        : undefined;

    const response: HittersResponse = {
      date: data.date,
      hitters,
      lastUpdated: data.last_updated,
      _depth: data._depth ?? depth,
      _source: 'live',
      ...(devTiming && Object.keys(devTiming).length > 0
        ? { _timingMs: devTiming }
        : {}),
    };

    if (depth === 'summary') {
      void cacheService.saveHittersSummary(date, gameIds, response);
      if (includeOdds && oddsMap.size > 0) {
        void cacheService.saveOddsSnapshots(date, oddsMap);
      }
    } else {
      persistHittersCache(date, hitters, oddsMap);
      // Always persist blob: `all` when no filter, or scoped key when gameIds set.
      // Do not invalidate `:all` on filtered loads — that was nuking fast paths after any game-specific visit.
      void cacheService.saveHitterSlateSnapshot(
        date,
        gameIds && gameIds.length > 0 ? gameIds : undefined,
        hitters.map((h) => ({ ...h, odds: null })),
        data.last_updated
      );
    }

    const headers = new Headers();
    attachTimingHeaders(headers, collector);
    return NextResponse.json(response, { headers });
  } catch (error) {
    if (!skipCache) {
      if (depth === 'full') {
        const staleSnap =
          await cacheService.getHitterSlateSnapshotStale(date, gameIds);
        if (staleSnap) {
          let hittersOut = staleSnap.hitters;
          if (includeOdds && hittersOut.length > 0) {
            try {
              hittersOut = await attachOddsToHitters(
                date,
                hittersOut,
                collector
              );
            } catch {
              /* use snapshot without fresh odds */
            }
          }
          return NextResponse.json({
            ...staleSnap,
            hitters: hittersOut,
            _cached: true,
            _stale: true,
            _source: 'snapshot',
          });
        }
      }
      if (depth === 'summary') {
        const stale = await cacheService.getHittersSummaryStale(date, gameIds);
        if (stale) {
          return NextResponse.json({
            ...stale,
            _cached: true,
            _stale: true,
          });
        }
      } else {
        const cached = await cacheService.getHitters(date, gameIds);
        if (cached) {
          return NextResponse.json({
            ...cached,
            _cached: true,
            _stale: true,
            _source: 'cache_rows',
          });
        }
      }
    }

    console.error('Failed to fetch hitters:', error);
    return NextResponse.json(
      {
        code: 'FETCH_FAILED',
        message:
          error instanceof Error ? error.message : 'Failed to fetch hitters',
        source: 'stats-service',
        retryable: true,
      },
      { status: 502 }
    );
  }
}
