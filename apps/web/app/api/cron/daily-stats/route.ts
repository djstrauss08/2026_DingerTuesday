import { NextRequest, NextResponse } from 'next/server';
import { refreshDailySnapshot } from '@/lib/db/refresh-service';
import { mlbCalendarDateEastern } from '@/lib/mlb-calendar';

/**
 * One-shot daily warm for the MLB calendar date in US/Eastern (opening day safe).
 *
 * Configure:
 *   CRON_SECRET — required in production; send `Authorization: Bearer <secret>`
 *   DAILY_SNAPSHOT_TTL_SECONDS — e.g. 86400 so slate/hitters/snapshot/pitchers SQLite rows stay valid until next run
 *
 * Hosted cron (Vercel, Replit Scheduler, etc.) should GET or POST this URL once per day shortly after midnight ET.
 */
export async function GET(request: NextRequest) {
  return handleDailyStats(request);
}

export async function POST(request: NextRequest) {
  return handleDailyStats(request);
}

async function handleDailyStats(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (secret) {
    const auth = request.headers.get('authorization');
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === 'production') {
    return NextResponse.json(
      {
        error:
          'CRON_SECRET is not set; refusing to run daily snapshot in production',
      },
      { status: 500 }
    );
  }

  const urlDate = request.nextUrl.searchParams.get('date')?.trim();
  const date = urlDate && /^\d{4}-\d{2}-\d{2}$/.test(urlDate) ? urlDate : mlbCalendarDateEastern();

  try {
    const result = await refreshDailySnapshot(date);
    const failed = result.results.filter((r) => !r.success);
    return NextResponse.json(
      {
        ok: failed.length === 0,
        date: result.date,
        totalDurationMs: result.totalDurationMs,
        results: result.results,
      },
      { status: failed.length === 0 ? 200 : 207 }
    );
  } catch (e) {
    console.error('[cron/daily-stats]', e);
    return NextResponse.json(
      {
        error: e instanceof Error ? e.message : 'Daily snapshot failed',
      },
      { status: 500 }
    );
  }
}
