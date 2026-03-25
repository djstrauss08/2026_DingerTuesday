import { NextRequest, NextResponse } from 'next/server';
import { fetchOddsForPlayers } from '@/lib/odds';
import type { OddsSnapshot } from '@/lib/types';
import {
  attachTimingHeaders,
  createTimingCollector,
} from '@/lib/server-timing';

async function batchOddsResponse(
  date: string,
  eventId: string,
  playerIds: string[],
  playerNamesById: Record<string, string> | undefined,
  collector: ReturnType<typeof createTimingCollector>
) {
  const t0 = performance.now();
  const oddsMap = await fetchOddsForPlayers(date, playerIds, eventId, {
    playerNamesById,
  });
  collector.span('fetchOddsForPlayers', t0);

  const oddsByPlayerId: Record<string, OddsSnapshot> = {};
  for (const [pid, snap] of oddsMap) {
    oddsByPlayerId[pid] = snap;
  }

  const headers = new Headers();
  attachTimingHeaders(headers, collector);
  const body: {
    date: string;
    eventId: string;
    oddsByPlayerId: Record<string, OddsSnapshot>;
    _timingMs?: Record<string, number>;
  } = { date, eventId, oddsByPlayerId };
  if (process.env.NODE_ENV === 'development') {
    body._timingMs = collector.toJson();
  }
  return NextResponse.json(body, { headers });
}

/**
 * Batch odds for many player IDs (parallel to /api/hitters?includeOdds=false).
 * Prefer POST with playerNamesById so the public HR props feed can map MLB IDs to
 * names without waiting on hitter row cache persistence.
 */
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const date = searchParams.get('date');
  const playerIdsParam = searchParams.get('playerIds');
  const eventId = searchParams.get('eventId') ?? `${date ?? ''}-slate`;
  const playerIds = playerIdsParam
    ? playerIdsParam.split(',').filter(Boolean)
    : [];

  const collector = createTimingCollector();

  if (!date) {
    return NextResponse.json(
      {
        code: 'MISSING_DATE',
        message: 'Date parameter is required',
        source: 'bff',
        retryable: false,
      },
      { status: 400 }
    );
  }

  if (playerIds.length === 0) {
    const headers = new Headers();
    attachTimingHeaders(headers, collector);
    return NextResponse.json(
      {
        date,
        eventId,
        oddsByPlayerId: {} as Record<string, OddsSnapshot>,
      },
      { headers }
    );
  }

  try {
    return await batchOddsResponse(date, eventId, playerIds, undefined, collector);
  } catch (e) {
    console.error('batch odds failed:', e);
    return NextResponse.json(
      {
        code: 'FETCH_FAILED',
        message: e instanceof Error ? e.message : 'Odds fetch failed',
        source: 'bff',
        retryable: true,
      },
      { status: 502 }
    );
  }
}

export async function POST(request: NextRequest) {
  const collector = createTimingCollector();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        code: 'INVALID_JSON',
        message: 'Expected JSON body',
        source: 'bff',
        retryable: false,
      },
      { status: 400 }
    );
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json(
      {
        code: 'INVALID_BODY',
        message: 'Body must be an object',
        source: 'bff',
        retryable: false,
      },
      { status: 400 }
    );
  }

  const b = body as Record<string, unknown>;
  const date = typeof b.date === 'string' ? b.date : null;
  const eventId =
    typeof b.eventId === 'string' ? b.eventId : `${date ?? ''}-slate`;
  const rawIds = b.playerIds;
  const playerIds = Array.isArray(rawIds)
    ? rawIds.map((id) => String(id)).filter(Boolean)
    : [];

  const namesRaw = b.playerNamesById;
  const playerNamesById =
    namesRaw && typeof namesRaw === 'object' && !Array.isArray(namesRaw)
      ? (namesRaw as Record<string, string>)
      : undefined;

  if (!date) {
    return NextResponse.json(
      {
        code: 'MISSING_DATE',
        message: 'date is required',
        source: 'bff',
        retryable: false,
      },
      { status: 400 }
    );
  }

  if (playerIds.length === 0) {
    const headers = new Headers();
    attachTimingHeaders(headers, collector);
    return NextResponse.json(
      {
        date,
        eventId,
        oddsByPlayerId: {} as Record<string, OddsSnapshot>,
      },
      { headers }
    );
  }

  try {
    return await batchOddsResponse(
      date,
      eventId,
      playerIds,
      playerNamesById,
      collector
    );
  } catch (e) {
    console.error('batch odds failed:', e);
    return NextResponse.json(
      {
        code: 'FETCH_FAILED',
        message: e instanceof Error ? e.message : 'Odds fetch failed',
        source: 'bff',
        retryable: true,
      },
      { status: 502 }
    );
  }
}
