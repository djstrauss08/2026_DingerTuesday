import { NextRequest, NextResponse } from 'next/server';
import { fetchPitchers } from '@/lib/stats/client';
import type { PitcherRow, PitchersResponse } from '@/lib/types';

function toPitcherRow(raw: {
  pitcher_id: string;
  pitcher_name: string;
  team: { id: string; name: string; abbreviation: string };
  opponent: { id: string; name: string; abbreviation: string };
  game_id: string;
  game_time: string;
  throws: 'L' | 'R';
  is_probable_starter: boolean;
  season_stats: Record<string, number | undefined | null>;
  data_source?: string;
}): PitcherRow {
  const ss = raw.season_stats || {};
  return {
    pitcherId: raw.pitcher_id,
    pitcherName: raw.pitcher_name,
    team: raw.team,
    opponent: raw.opponent,
    gameId: raw.game_id,
    gameTime: raw.game_time,
    throws: raw.throws,
    isProbableStarter: raw.is_probable_starter,
    seasonStats: {
      inningsPitched: ss.innings_pitched ?? null,
      era: ss.era ?? null,
      homeRuns: ss.home_runs ?? null,
      hrPer9: ss.hr_per_9 ?? null,
      strikeouts: ss.strikeouts ?? null,
      kPer9: ss.k_per_9 ?? null,
      kPct: ss.k_pct ?? null,
      walks: ss.walks ?? null,
      bbPer9: ss.bb_per_9 ?? null,
      bbPct: ss.bb_pct ?? null,
      groundBallPct: ss.ground_ball_pct ?? null,
      hits: ss.hits ?? null,
      hPer9: ss.h_per_9 ?? null,
      slgAgainst: ss.slg_against ?? null,
      isoAgainst: ss.iso_against ?? null,
    },
    dataSource: raw.data_source ?? null,
  };
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const date = searchParams.get('date');
  const gameIds = searchParams.get('gameIds')?.split(',').filter(Boolean);

  if (!date) {
    return NextResponse.json(
      { code: 'MISSING_DATE', message: 'Date parameter is required', source: 'bff', retryable: false },
      { status: 400 }
    );
  }

  try {
    const data = await fetchPitchers(date, gameIds);
    const pitchers: PitcherRow[] = (data.pitchers || []).map((p: any) => toPitcherRow(p));
    const response: PitchersResponse & { _sampleData?: boolean } = {
      date: data.date,
      pitchers,
      lastUpdated: data.last_updated,
      ...(data._sampleData !== undefined && { _sampleData: data._sampleData }),
    };
    return NextResponse.json(response);
  } catch (error) {
    console.error('Failed to fetch pitchers:', error);
    return NextResponse.json(
      { code: 'FETCH_FAILED', message: error instanceof Error ? error.message : 'Failed to fetch pitchers', source: 'stats-service', retryable: true },
      { status: 502 }
    );
  }
}
