import { NextRequest, NextResponse } from 'next/server';
import { fetchPlayers } from '@/lib/stats/client';
import { fetchOddsForPlayers } from '@/lib/odds';
import { cacheService } from '@/lib/db';
import type { HitterDailyRow, HittersResponse } from '@/lib/types';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const date = searchParams.get('date');
  const gameIds = searchParams.get('gameIds')?.split(',').filter(Boolean);
  const skipCache = searchParams.get('skipCache') === 'true';
  const useSampleData = process.env.USE_SAMPLE_DATA === 'true';
  
  if (!date) {
    return NextResponse.json(
      { code: 'MISSING_DATE', message: 'Date parameter is required', source: 'bff', retryable: false },
      { status: 400 }
    );
  }
  
  try {
    if (!skipCache && !useSampleData) {
      const cached = await cacheService.getHitters(date, gameIds);
      if (cached) {
        return NextResponse.json({
          ...cached,
          _cached: true,
        });
      }
    }
    
    const data = await fetchPlayers(date, gameIds);
    
    const playerIds = data.hitters.map(h => h.player_id);
    const eventId = `${date}-slate`;
    
    let oddsMap: Map<string, any> = new Map();
    try {
      oddsMap = await fetchOddsForPlayers(date, playerIds, eventId);
      
      if (oddsMap.size > 0) {
        await cacheService.saveOddsSnapshots(date, oddsMap);
      }
    } catch (oddsError) {
      console.warn('Failed to fetch odds, continuing without:', oddsError);
    }
    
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
      odds: oddsMap.get(h.player_id) || null,
    }));
    
    if (!useSampleData) {
      await cacheService.saveHitters(date, hitters);
    }
    
    const response: HittersResponse & { _sampleData?: boolean } = {
      date: data.date,
      hitters,
      lastUpdated: data.last_updated,
      ...(data._sampleData !== undefined && { _sampleData: data._sampleData }),
    };
    
    return NextResponse.json(response);
  } catch (error) {
    const cached = await cacheService.getHitters(date, gameIds);
    if (cached) {
      return NextResponse.json({
        ...cached,
        _cached: true,
        _stale: true,
      });
    }
    
    console.error('Failed to fetch hitters:', error);
    return NextResponse.json(
      { 
        code: 'FETCH_FAILED', 
        message: error instanceof Error ? error.message : 'Failed to fetch hitters', 
        source: 'stats-service', 
        retryable: true 
      },
      { status: 502 }
    );
  }
}
