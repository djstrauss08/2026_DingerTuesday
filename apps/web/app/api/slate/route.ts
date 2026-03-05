import { NextRequest, NextResponse } from 'next/server';
import { fetchSlate } from '@/lib/stats/client';
import { cacheService } from '@/lib/db';
import type { Game, SlateResponse } from '@/lib/types';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const date = searchParams.get('date');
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
      const cached = await cacheService.getSlate(date);
      if (cached) {
        return NextResponse.json({
          ...cached,
          _cached: true,
        });
      }
    }
    
    const data = await fetchSlate(date, skipCache);
    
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
    
    if (!useSampleData) {
      await cacheService.saveSlate(date, games);
    }
    
    const response: SlateResponse & { _sampleData?: boolean } = {
      date: data.date,
      games,
      lastUpdated: data.last_updated,
      ...(data._sampleData !== undefined && { _sampleData: data._sampleData }),
    };
    
    return NextResponse.json(response);
  } catch (error) {
    const cached = await cacheService.getSlate(date);
    if (cached) {
      return NextResponse.json({
        ...cached,
        _cached: true,
        _stale: true,
      });
    }
    
    console.error('Failed to fetch slate:', error);
    return NextResponse.json(
      { 
        code: 'FETCH_FAILED', 
        message: error instanceof Error ? error.message : 'Failed to fetch slate', 
        source: 'stats-service', 
        retryable: true 
      },
      { status: 502 }
    );
  }
}
