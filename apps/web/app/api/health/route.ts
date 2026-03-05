import { NextResponse } from 'next/server';
import { checkHealth } from '@/lib/stats/client';
import { cacheService } from '@/lib/db';

export async function GET() {
  let statsServiceStatus = 'unavailable';
  let statsServiceData = null;
  
  try {
    statsServiceData = await checkHealth();
    statsServiceStatus = statsServiceData.status;
  } catch {
    statsServiceStatus = 'unavailable';
  }
  
  const useMockOdds = process.env.MOCK_ODDS === 'true' || !process.env.ODDS_API_BASE_URL;
  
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
        useSampleData: statsServiceData?.use_sample_data ?? false,
      },
      oddsProvider: {
        status: 'available',
        mode: useMockOdds ? 'mock' : 'live',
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
