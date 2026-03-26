import { NextRequest, NextResponse } from 'next/server';
import { cacheService } from '@/lib/db';
import {
  refreshSlate,
  refreshHitters,
  refreshOdds,
  refreshAll,
  refreshDailySnapshot,
  startAutoRefresh,
  stopAutoRefresh,
  isAutoRefreshRunning,
} from '@/lib/db/refresh-service';

/**
 * Cache management API endpoints.
 * GET - retrieve cache stats and status
 * POST - trigger refresh or manage auto-refresh
 * DELETE - clear cache
 */

export async function GET(request: NextRequest) {
  const action = request.nextUrl.searchParams.get('action') || 'status';
  
  switch (action) {
    case 'status':
      return getStatus();
    case 'stats':
      return getStats();
    case 'counts':
      return getCounts();
    case 'odds-history':
      return getOddsHistory(request);
    default:
      return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  }
}

async function getStatus() {
  const stats = await cacheService.getStats();
  const counts = await cacheService.getCounts();
  
  return NextResponse.json({
    cache: {
      stats,
      counts,
    },
    autoRefresh: {
      running: isAutoRefreshRunning(),
    },
    timestamp: new Date().toISOString(),
  });
}

async function getStats() {
  const stats = await cacheService.getStats();
  return NextResponse.json(stats);
}

async function getCounts() {
  const counts = await cacheService.getCounts();
  return NextResponse.json(counts);
}

async function getOddsHistory(request: NextRequest) {
  const playerId = request.nextUrl.searchParams.get('playerId');
  const date = request.nextUrl.searchParams.get('date');
  const limit = parseInt(request.nextUrl.searchParams.get('limit') || '20', 10);
  
  if (!playerId || !date) {
    return NextResponse.json({
      error: 'playerId and date required',
      usage: '?action=odds-history&playerId=123&date=YYYY-MM-DD',
    }, { status: 400 });
  }
  
  const history = await cacheService.getOddsHistory(playerId, date, limit);
  
  return NextResponse.json({
    playerId,
    date,
    count: history.length,
    history,
  });
}

export async function POST(request: NextRequest) {
  const action = request.nextUrl.searchParams.get('action');
  
  switch (action) {
    case 'refresh-slate':
      return handleRefreshSlate(request);
    case 'refresh-hitters':
    case 'build-hitter-snapshot':
      return handleRefreshHitters(request);
    case 'refresh-odds':
      return handleRefreshOdds(request);
    case 'refresh-all':
      return handleRefreshAll(request);
    case 'refresh-daily-snapshot':
      return handleRefreshDailySnapshot(request);
    case 'start-auto-refresh':
      return handleStartAutoRefresh(request);
    case 'stop-auto-refresh':
      return handleStopAutoRefresh();
    case 'clean-expired':
      return handleCleanExpired();
    default:
      return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  }
}

async function handleRefreshSlate(request: NextRequest) {
  const date = request.nextUrl.searchParams.get('date');
  
  if (!date) {
    return NextResponse.json({ error: 'date required' }, { status: 400 });
  }
  
  const result = await refreshSlate(date);
  return NextResponse.json(result);
}

async function handleRefreshHitters(request: NextRequest) {
  const date = request.nextUrl.searchParams.get('date');
  const gid = request.nextUrl.searchParams.get('gameIds');
  const gameIds = gid ? gid.split(',').filter(Boolean) : undefined;
  
  if (!date) {
    return NextResponse.json({ error: 'date required' }, { status: 400 });
  }
  
  const result = await refreshHitters(date, gameIds);
  return NextResponse.json(result);
}

async function handleRefreshOdds(request: NextRequest) {
  const date = request.nextUrl.searchParams.get('date');
  
  if (!date) {
    return NextResponse.json({ error: 'date required' }, { status: 400 });
  }
  
  const cached = await cacheService.getHitters(date);
  if (!cached || cached.hitters.length === 0) {
    return NextResponse.json({ 
      error: 'No hitters cached for this date. Refresh hitters first.' 
    }, { status: 400 });
  }
  
  const playerIds = cached.hitters.map(h => h.playerId);
  const result = await refreshOdds(date, playerIds);
  return NextResponse.json(result);
}

async function handleRefreshAll(request: NextRequest) {
  const date = request.nextUrl.searchParams.get('date');
  
  if (!date) {
    return NextResponse.json({ error: 'date required' }, { status: 400 });
  }
  
  const result = await refreshAll(date);
  return NextResponse.json(result);
}

/** Same pipeline as cron: includes pitchers; honors DAILY_SNAPSHOT_TTL_SECONDS when set. */
async function handleRefreshDailySnapshot(request: NextRequest) {
  const date = request.nextUrl.searchParams.get('date');

  if (!date) {
    return NextResponse.json({ error: 'date required' }, { status: 400 });
  }

  const result = await refreshDailySnapshot(date);
  return NextResponse.json(result);
}

async function handleStartAutoRefresh(request: NextRequest) {
  const date = request.nextUrl.searchParams.get('date');
  const intervalMs = parseInt(
    request.nextUrl.searchParams.get('intervalMs') || '300000', 
    10
  );
  
  if (!date) {
    return NextResponse.json({ error: 'date required' }, { status: 400 });
  }
  
  startAutoRefresh(date, intervalMs);
  
  return NextResponse.json({
    success: true,
    message: `Auto-refresh started for ${date} every ${intervalMs}ms`,
  });
}

async function handleStopAutoRefresh() {
  stopAutoRefresh();
  
  return NextResponse.json({
    success: true,
    message: 'Auto-refresh stopped',
  });
}

async function handleCleanExpired() {
  const result = await cacheService.cleanExpired();
  
  return NextResponse.json({
    success: true,
    ...result,
  });
}

export async function DELETE(request: NextRequest) {
  const date = request.nextUrl.searchParams.get('date');
  
  if (date) {
    await cacheService.clearForDate(date);
    return NextResponse.json({
      success: true,
      message: `Cache cleared for ${date}`,
    });
  } else {
    await cacheService.clearAll();
    return NextResponse.json({
      success: true,
      message: 'All cache cleared',
    });
  }
}
