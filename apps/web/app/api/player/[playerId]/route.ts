import { NextRequest, NextResponse } from 'next/server';
import { fetchPlayerDetail } from '@/lib/stats/client';
import { fetchOddsForPlayers } from '@/lib/odds';
import { cacheService } from '@/lib/db';
import type { PlayerResponse, PlayerDetail } from '@/lib/types';

export async function GET(
  request: NextRequest,
  { params }: { params: { playerId: string } }
) {
  const searchParams = request.nextUrl.searchParams;
  const date = searchParams.get('date');
  const skipCache = searchParams.get('skipCache') === 'true';
  const useSampleData = process.env.USE_SAMPLE_DATA === 'true';
  const { playerId } = params;
  
  if (!date) {
    return NextResponse.json(
      { code: 'MISSING_DATE', message: 'Date parameter is required', source: 'bff', retryable: false },
      { status: 400 }
    );
  }
  
  try {
    if (!skipCache && !useSampleData) {
      const cached = await cacheService.getPlayerDetail(playerId, date);
      if (cached) {
        const eventId = cached.player.currentGame?.gameId || `${date}-game`;
        let oddsSnapshot = null;
        
        try {
          const oddsMap = await fetchOddsForPlayers(date, [playerId], eventId);
          oddsSnapshot = oddsMap.get(playerId) || null;
        } catch {
        }
        
        return NextResponse.json({
          ...cached,
          player: {
            ...cached.player,
            odds: oddsSnapshot,
          },
          _cached: true,
        });
      }
    }
    
    const data = await fetchPlayerDetail(playerId, date);
    const p = data.player;
    
    const eventId = p.game_id || `${date}-game`;
    let oddsSnapshot = null;
    
    try {
      const oddsMap = await fetchOddsForPlayers(date, [playerId], eventId);
      oddsSnapshot = oddsMap.get(playerId) || null;
      
      if (oddsSnapshot) {
        await cacheService.saveOddsSnapshots(date, new Map([[playerId, oddsSnapshot]]));
      }
    } catch (oddsError) {
      console.warn('Failed to fetch player odds:', oddsError);
    }
    
    const player: PlayerDetail = {
      player: {
        id: p.player.id,
        name: p.player.name,
        firstName: p.player.first_name,
        lastName: p.player.last_name,
        team: p.player.team,
        position: p.player.position,
        bats: p.player.bats,
        throws: p.player.throws,
      },
      currentGame: p.game_id ? {
        gameId: p.game_id,
        opponent: p.opponent!,
        gameTime: p.game_time!,
        venue: {
          id: p.venue!.id,
          name: p.venue!.name,
          parkFactor: p.venue!.park_factor,
        },
        opposingPitcher: p.opposing_pitcher ? {
          id: p.opposing_pitcher.id,
          name: p.opposing_pitcher.name,
          throws: p.opposing_pitcher.throws,
        } : undefined,
      } : undefined,
      seasonStats: {
        gamesPlayed: p.season_stats.games_played,
        plateAppearances: p.season_stats.plate_appearances,
        atBats: p.season_stats.at_bats,
        hits: p.season_stats.hits,
        homeRuns: p.season_stats.home_runs,
        rbi: p.season_stats.rbi,
        avg: p.season_stats.avg,
        obp: p.season_stats.obp,
        slg: p.season_stats.slg,
        iso: p.season_stats.iso,
        hrPerPA: p.season_stats.hr_per_pa,
      },
      recentStats: p.recent_stats ? {
        games: p.recent_stats.games,
        days: p.recent_stats.days,
        plateAppearances: p.recent_stats.plate_appearances,
        atBats: p.recent_stats.at_bats,
        hits: p.recent_stats.hits,
        homeRuns: p.recent_stats.home_runs,
        avg: p.recent_stats.avg,
        slg: p.recent_stats.slg,
        iso: p.recent_stats.iso,
        hrPerPA: p.recent_stats.hr_per_pa,
      } : undefined,
      splits: p.splits ? {
        vsLeft: p.splits.vs_left_pa ? {
          plateAppearances: p.splits.vs_left_pa,
          avg: p.splits.vs_left_avg || 0,
          slg: p.splits.vs_left_slg || 0,
          iso: p.splits.vs_left_iso || 0,
          homeRuns: p.splits.vs_left_hr || 0,
        } : undefined,
        vsRight: p.splits.vs_right_pa ? {
          plateAppearances: p.splits.vs_right_pa,
          avg: p.splits.vs_right_avg || 0,
          slg: p.splits.vs_right_slg || 0,
          iso: p.splits.vs_right_iso || 0,
          homeRuns: p.splits.vs_right_hr || 0,
        } : undefined,
      } : undefined,
      odds: oddsSnapshot ?? undefined,
    };
    
    if (!useSampleData) {
      await cacheService.savePlayerDetail(playerId, date, player);
    }
    
    const response: PlayerResponse & { _sampleData?: boolean } = {
      player,
      lastUpdated: data.last_updated,
      ...(data._sampleData !== undefined && { _sampleData: data._sampleData }),
    };
    
    return NextResponse.json(response);
  } catch (error) {
    const cached = await cacheService.getPlayerDetail(playerId, date);
    if (cached) {
      return NextResponse.json({
        ...cached,
        _cached: true,
        _stale: true,
      });
    }
    
    console.error('Failed to fetch player:', error);
    return NextResponse.json(
      { 
        code: 'FETCH_FAILED', 
        message: error instanceof Error ? error.message : 'Failed to fetch player', 
        source: 'stats-service', 
        retryable: true 
      },
      { status: 502 }
    );
  }
}
