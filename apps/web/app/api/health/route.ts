import { NextResponse } from 'next/server';
import { checkHealth } from '@/lib/stats/client';
import { cacheService } from '@/lib/db';
import { isHomeRunOddsFeedConfigured } from '@/lib/odds/home-run-odds-feed';

export async function GET() {
  let statsServiceStatus = 'unavailable';
  let statsServiceData = null;
  
  try {
    statsServiceData = await checkHealth();
    statsServiceStatus = statsServiceData.status;
  } catch {
    statsServiceStatus = 'unavailable';
  }
  
  const paidOdds =
    process.env.MOCK_ODDS !== 'true' && Boolean(process.env.ODDS_API_BASE_URL);
  const oddsMode = paidOdds
    ? 'live'
    : isHomeRunOddsFeedConfigured()
      ? 'public_feed'
      : 'none';
  
  let cacheStats = null;
  let cacheCounts = null;
  try {
    cacheStats = await cacheService.getStats();
    cacheCounts = await cacheService.getCounts();
  } catch {
  }
  
  return NextResponse.json({
    status: statsServiceStatus === 'healthy' ? 'healthy' : 'degraded',
    services: {
      statsService: {
        status: statsServiceStatus,
        mlbApiAvailable: statsServiceData?.mlb_api_available ?? false,
        cacheEntries: statsServiceData?.cache_entries ?? 0,
        uptimeSeconds: statsServiceData?.uptime_seconds ?? 0,
        useSampleData: false,
      },
      oddsProvider: {
        status: 'available',
        mode: oddsMode,
      },
      database: {
        status: cacheCounts ? 'available' : 'unavailable',
        stats: cacheStats,
        counts: cacheCounts,
      },
    },
    timestamp: new Date().toISOString(),
  });
}
