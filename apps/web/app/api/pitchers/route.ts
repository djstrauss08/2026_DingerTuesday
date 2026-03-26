import { NextRequest, NextResponse } from 'next/server';
import { fetchPitchers } from '@/lib/stats/client';
import { cacheService } from '@/lib/db';
import {
  attachTimingHeaders,
  createTimingCollector,
} from '@/lib/server-timing';
import type { PitcherRow, PitchersResponse } from '@/lib/types';
import { toPitcherRow } from '@/lib/pitchers-map';

function persistPitchersCache(
  date: string,
  gameIds: string[] | undefined,
  payload: PitchersResponse
) {
  void cacheService.savePitchers(date, gameIds, payload).catch((err) => {
    console.error('Background pitchers cache persist failed:', err);
  });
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
    const data = await fetchPitchers(date, gameIds, { skipCache });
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
