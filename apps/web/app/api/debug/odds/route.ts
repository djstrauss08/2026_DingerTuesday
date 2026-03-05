import { NextRequest, NextResponse } from 'next/server';
import { getOddsRegistry } from '@/lib/odds/provider-registry';
import { loadOddsConfig, createSampleConfigFile } from '@/lib/odds/config-loader';
import { getSnapshotStore } from '@/lib/odds/snapshot-store';

/**
 * Debug endpoints for odds system.
 * Only available in development mode.
 */

export async function GET(request: NextRequest) {
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json({ error: 'Debug endpoints disabled in production' }, { status: 403 });
  }
  
  const action = request.nextUrl.searchParams.get('action') || 'status';
  
  switch (action) {
    case 'status':
      return getStatus();
    case 'health':
      return checkHealth();
    case 'config':
      return getConfig();
    case 'sample-config':
      return getSampleConfig();
    case 'snapshots':
      return getSnapshots(request);
    case 'history':
      return getHistory(request);
    default:
      return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  }
}

async function getStatus() {
  const registry = getOddsRegistry();
  const stats = registry.getStats();
  const snapshotStore = getSnapshotStore();
  const snapshotStats = snapshotStore.getStats();
  
  return NextResponse.json({
    registry: stats,
    snapshots: snapshotStats,
    environment: {
      mockOdds: process.env.MOCK_ODDS,
      hasOddsApiUrl: !!process.env.ODDS_API_BASE_URL,
      hasOddsApiKey: !!process.env.ODDS_API_KEY,
    },
  });
}

async function checkHealth() {
  const registry = getOddsRegistry();
  const health = await registry.checkHealth();
  
  return NextResponse.json({
    providers: health,
    timestamp: new Date().toISOString(),
  });
}

function getConfig() {
  const config = loadOddsConfig();
  
  const sanitizedConfig = {
    ...config,
    providers: config.providers.map(p => ({
      ...p,
      auth: {
        type: p.auth.type,
        headerName: p.auth.headerName,
      },
    })),
  };
  
  return NextResponse.json(sanitizedConfig);
}

function getSampleConfig() {
  const sample = createSampleConfigFile();
  
  return new NextResponse(sample, {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': 'attachment; filename="odds.config.sample.json"',
    },
  });
}

function getSnapshots(request: NextRequest) {
  const date = request.nextUrl.searchParams.get('date');
  const snapshotStore = getSnapshotStore();
  
  if (!date) {
    return NextResponse.json({ 
      error: 'Date parameter required',
      usage: '?action=snapshots&date=YYYY-MM-DD',
    }, { status: 400 });
  }
  
  const snapshots = snapshotStore.getAllForDate(date);
  const result: Record<string, unknown> = {};
  
  for (const [playerId, snapshot] of snapshots) {
    result[playerId] = snapshot;
  }
  
  return NextResponse.json({
    date,
    count: snapshots.size,
    snapshots: result,
  });
}

function getHistory(request: NextRequest) {
  const playerId = request.nextUrl.searchParams.get('playerId');
  const date = request.nextUrl.searchParams.get('date');
  const limit = parseInt(request.nextUrl.searchParams.get('limit') || '10', 10);
  
  if (!playerId || !date) {
    return NextResponse.json({
      error: 'playerId and date parameters required',
      usage: '?action=history&playerId=123456&date=YYYY-MM-DD&limit=10',
    }, { status: 400 });
  }
  
  const snapshotStore = getSnapshotStore();
  const history = snapshotStore.getHistoryWithTimestamps(playerId, date, limit);
  
  return NextResponse.json({
    playerId,
    date,
    count: history.length,
    history,
  });
}

export async function POST(request: NextRequest) {
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json({ error: 'Debug endpoints disabled in production' }, { status: 403 });
  }
  
  const action = request.nextUrl.searchParams.get('action');
  
  switch (action) {
    case 'test-fetch':
      return testFetch(request);
    case 'clear-snapshots':
      return clearSnapshots(request);
    default:
      return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  }
}

async function testFetch(request: NextRequest) {
  const body = await request.json();
  const { date, playerIds } = body;
  
  if (!date || !playerIds || !Array.isArray(playerIds)) {
    return NextResponse.json({
      error: 'date and playerIds[] required in body',
    }, { status: 400 });
  }
  
  const registry = getOddsRegistry();
  
  try {
    const quotes = await registry.fetchOdds(date, playerIds);
    const stats = registry.getStats();
    
    return NextResponse.json({
      success: true,
      quotesCount: quotes.length,
      quotes,
      stats: {
        lastFetchProvider: stats.lastFetchProvider,
        lastFetchAt: stats.lastFetchAt,
      },
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    }, { status: 500 });
  }
}

function clearSnapshots(request: NextRequest) {
  const date = request.nextUrl.searchParams.get('date');
  const snapshotStore = getSnapshotStore();
  
  if (date) {
    snapshotStore.clearForDate(date);
    return NextResponse.json({ cleared: true, date });
  } else {
    snapshotStore.clear();
    return NextResponse.json({ cleared: true, all: true });
  }
}
