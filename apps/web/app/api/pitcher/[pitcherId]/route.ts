import { NextRequest, NextResponse } from 'next/server';
import { fetchPitcherDetail } from '@/lib/stats/client';
import type { PitcherDetailResponse, PitcherDetail as PitcherDetailType } from '@/lib/types';

function toPitcherDetail(raw: {
  pitcher_id: string;
  pitcher_name: string;
  team: { id: string; name: string; abbreviation: string };
  opponent: { id: string; name: string; abbreviation: string };
  game_id: string;
  game_time: string;
  throws: 'L' | 'R';
  venue?: { id: string; name: string; park_factor: number | null };
  is_probable_starter: boolean;
  season_stats: Record<string, number | undefined | null>;
  splits?: {
    vs_lhb_hr?: number;
    vs_lhb_iso?: number;
    vs_lhb_ops?: number;
    vs_rhb_hr?: number;
    vs_rhb_iso?: number;
    vs_rhb_ops?: number;
  };
  recent_form?: {
    games: number;
    innings_pitched?: number;
    era?: number;
    home_runs?: number;
    k_per_9?: number;
    bb_per_9?: number;
    k_per_bb?: number;
  };
  data_source?: string;
}): PitcherDetailType {
  const ss = raw.season_stats || {};
  const splits = raw.splits;
  const rf = raw.recent_form;

  return {
    pitcherId: raw.pitcher_id,
    pitcherName: raw.pitcher_name,
    team: raw.team,
    opponent: raw.opponent,
    gameId: raw.game_id,
    gameTime: raw.game_time,
    throws: raw.throws,
    venue: raw.venue
      ? {
          id: raw.venue.id,
          name: raw.venue.name,
          parkFactor: raw.venue.park_factor ?? null,
        }
      : null,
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
    splits: splits
      ? {
          vsLhb:
            splits.vs_lhb_hr != null || splits.vs_lhb_iso != null || splits.vs_lhb_ops != null
              ? { hr: splits.vs_lhb_hr, iso: splits.vs_lhb_iso, ops: splits.vs_lhb_ops }
              : undefined,
          vsRhb:
            splits.vs_rhb_hr != null || splits.vs_rhb_iso != null || splits.vs_rhb_ops != null
              ? { hr: splits.vs_rhb_hr, iso: splits.vs_rhb_iso, ops: splits.vs_rhb_ops }
              : undefined,
        }
      : null,
    recentForm: rf
      ? {
          games: rf.games,
          inningsPitched: rf.innings_pitched ?? null,
          era: rf.era ?? null,
          homeRuns: rf.home_runs ?? null,
          kPer9: rf.k_per_9 ?? null,
          bbPer9: rf.bb_per_9 ?? null,
          kPerBb: rf.k_per_bb ?? null,
        }
      : null,
    dataSource: raw.data_source ?? null,
  };
}

export async function GET(
  request: NextRequest,
  { params }: { params: { pitcherId: string } }
) {
  const searchParams = request.nextUrl.searchParams;
  const date = searchParams.get('date');
  const { pitcherId } = params;

  if (!date) {
    return NextResponse.json(
      { code: 'MISSING_DATE', message: 'Date parameter is required', source: 'bff', retryable: false },
      { status: 400 }
    );
  }

  try {
    const data = await fetchPitcherDetail(pitcherId, date);
    const pitcher = toPitcherDetail(data.pitcher);

    const response: PitcherDetailResponse & { _sampleData?: boolean } = {
      pitcher,
      lastUpdated: data.last_updated,
      ...(data._sampleData !== undefined && { _sampleData: data._sampleData }),
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error('Failed to fetch pitcher:', error);
    return NextResponse.json(
      {
        code: 'FETCH_FAILED',
        message: error instanceof Error ? error.message : 'Failed to fetch pitcher',
        source: 'stats-service',
        retryable: true,
      },
      { status: 502 }
    );
  }
}
