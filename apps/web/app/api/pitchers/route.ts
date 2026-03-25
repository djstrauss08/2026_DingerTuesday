import { NextRequest, NextResponse } from 'next/server';
import { fetchPitchers } from '@/lib/stats/client';
import { cacheService } from '@/lib/db';
import {
  attachTimingHeaders,
  createTimingCollector,
} from '@/lib/server-timing';
import type { PitcherRow, PitchersResponse } from '@/lib/types';
import { pickStatNumber } from '@/lib/utils';

function persistPitchersCache(
  date: string,
  gameIds: string[] | undefined,
  payload: PitchersResponse
) {
  void cacheService.savePitchers(date, gameIds, payload).catch((err) => {
    console.error('Background pitchers cache persist failed:', err);
  });
}

function mapPitcherSeason(ss: Record<string, unknown>) {
  return {
    inningsPitched: pickStatNumber(ss, 'innings_pitched') ?? null,
    era:
      pickStatNumber(ss, 'era', 'earned_run_avg', 'earnedRunAvg', 'earned_run_average') ??
      null,
    homeRuns: pickStatNumber(ss, 'home_runs') ?? null,
    hrPer9: pickStatNumber(ss, 'hr_per_9') ?? null,
    strikeouts: pickStatNumber(ss, 'strikeouts') ?? null,
    kPer9: pickStatNumber(ss, 'k_per_9') ?? null,
    kPct: pickStatNumber(ss, 'k_pct') ?? null,
    walks: pickStatNumber(ss, 'walks') ?? null,
    bbPer9: pickStatNumber(ss, 'bb_per_9') ?? null,
    bbPct: pickStatNumber(ss, 'bb_pct') ?? null,
    groundBallPct: pickStatNumber(ss, 'ground_ball_pct') ?? null,
    hits: pickStatNumber(ss, 'hits') ?? null,
    hPer9: pickStatNumber(ss, 'h_per_9') ?? null,
    slgAgainst: pickStatNumber(ss, 'slg_against') ?? null,
    isoAgainst: pickStatNumber(ss, 'iso_against') ?? null,
  };
}

function toPitcherRow(raw: {
  pitcher_id: string;
  pitcher_name: string;
  team: { id: string; name: string; abbreviation: string };
  opponent: { id: string; name: string; abbreviation: string };
  game_id: string;
  game_time: string;
  throws: 'L' | 'R';
  is_probable_starter: boolean;
  season_stats: Record<string, unknown>;
  prior_season_year?: number | null;
  prior_season_stats?: Record<string, unknown> | null;
  data_source?: string;
}): PitcherRow {
  const ss = raw.season_stats || {};
  const ps = raw.prior_season_stats || null;
  return {
    pitcherId: raw.pitcher_id,
    pitcherName: raw.pitcher_name,
    team: raw.team,
    opponent: raw.opponent,
    gameId: raw.game_id,
    gameTime: raw.game_time,
    throws: raw.throws,
    isProbableStarter: raw.is_probable_starter,
    seasonStats: mapPitcherSeason(ss),
    priorSeasonYear: raw.prior_season_year ?? null,
    priorSeasonStats:
      ps && raw.prior_season_year != null ? mapPitcherSeason(ps) : null,
    dataSource: raw.data_source ?? null,
  };
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const date = searchParams.get('date');
  const gameIdsParam = searchParams.get('gameIds');
  const gameIds = gameIdsParam
    ? gameIdsParam.split(',').filter(Boolean)
    : undefined;
  const skipCache = searchParams.get('skipCache') === 'true';
  const collector = createTimingCollector();

  if (!date) {
    return NextResponse.json(
      { code: 'MISSING_DATE', message: 'Date parameter is required', source: 'bff', retryable: false },
      { status: 400 }
    );
  }

  try {
    if (!skipCache) {
      const tCache = performance.now();
      const cached = await cacheService.getPitchers(date, gameIds);
      collector.span('cache_pitchers', tCache);
      if (cached) {
        const headers = new Headers();
        attachTimingHeaders(headers, collector);
        return NextResponse.json({ ...cached, _cached: true }, { headers });
      }
    }

    const tFetch = performance.now();
    const data = await fetchPitchers(date, gameIds);
    collector.span('fetchPitchers', tFetch);
    const pitchers: PitcherRow[] = (data.pitchers || []).map((p: any) => toPitcherRow(p));
    const response: PitchersResponse = {
      date: data.date,
      pitchers,
      lastUpdated: data.last_updated,
    };

    persistPitchersCache(date, gameIds, response);

    const headers = new Headers();
    attachTimingHeaders(headers, collector);
    const body =
      process.env.NODE_ENV === 'development'
        ? { ...response, _timingMs: collector.toJson() }
        : response;
    return NextResponse.json(body, { headers });
  } catch (error) {
    const stale = await cacheService.getPitchersStale(date, gameIds);
    if (stale) {
      const headers = new Headers();
      attachTimingHeaders(headers, collector);
      return NextResponse.json(
        { ...stale, _cached: true, _stale: true },
        { headers }
      );
    }
    console.error('Failed to fetch pitchers:', error);
    return NextResponse.json(
      { code: 'FETCH_FAILED', message: error instanceof Error ? error.message : 'Failed to fetch pitchers', source: 'stats-service', retryable: true },
      { status: 502 }
    );
  }
}
