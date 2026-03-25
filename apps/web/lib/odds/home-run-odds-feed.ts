import type { OddsMarketType, OddsQuote } from './types';
import { americanToImplied, createOddsId, groupQuotesToSnapshot } from './utils';
import type { OddsSnapshot } from './types';

/** Public static feed (see https://github.com/djstrauss08/HomeRunOdds) */
export const DEFAULT_HOMERUN_ODDS_FEED_URL =
  'https://djstrauss08.github.io/HomeRunOdds/api/v1/homerun-props.json';

type FeedBookRow = { sportsbook?: string; odds?: number };

type FeedPlayer = {
  player_name?: string;
  line?: number;
  /** e.g. "To Hit HR" for the 0.5 market */
  line_display?: string;
  over_odds?: {
    consensus?: number;
    individual_books?: FeedBookRow[];
  };
};

type FeedGame = {
  game_id?: string;
  players?: FeedPlayer[];
};

export type HomeRunPropsDocument = {
  metadata?: {
    generated_at?: string;
    date?: string;
  };
  games?: FeedGame[];
};

let feedCache: { url: string; fetchedAt: number; doc: HomeRunPropsDocument } | null =
  null;
const FEED_TTL_MS = 45_000;

export function isHomeRunOddsFeedConfigured(): boolean {
  const raw = process.env.HOMERUN_ODDS_FEED_URL;
  if (raw === 'false' || raw === '0' || raw === '') return false;
  return true;
}

export function homeRunOddsFeedUrl(): string {
  const raw = process.env.HOMERUN_ODDS_FEED_URL;
  if (raw && raw !== 'true' && raw !== '1') return raw;
  return DEFAULT_HOMERUN_ODDS_FEED_URL;
}

export function normalizeOddsPlayerName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\./g, '')
    .replace(/'/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchFeedDocument(url: string): Promise<HomeRunPropsDocument> {
  const now = Date.now();
  if (
    feedCache &&
    feedCache.url === url &&
    now - feedCache.fetchedAt < FEED_TTL_MS
  ) {
    return feedCache.doc;
  }

  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(12_000),
  });

  if (!res.ok) {
    throw new Error(`Home run odds feed HTTP ${res.status}`);
  }

  const doc = (await res.json()) as HomeRunPropsDocument;
  feedCache = { url, fetchedAt: now, doc };
  return doc;
}

function feedToQuotes(doc: HomeRunPropsDocument, slateDate: string): OddsQuote[] {
  const metaDate = doc.metadata?.date;
  if (metaDate && metaDate !== slateDate) {
    // Feed uses US/Eastern slate dates; the app uses the browser's local calendar day.
    // A strict mismatch would drop all quotes for many users; still ingest the file.
    console.warn(
      `[home-run-odds-feed] Feed date ${metaDate} !== slate ${slateDate}; using feed anyway.`
    );
  }

  const quotes: OddsQuote[] = [];
  const ts = doc.metadata?.generated_at ?? new Date().toISOString();
  const marketType: OddsMarketType = 'PLAYER_HOME_RUN';
  const games = Array.isArray(doc.games) ? doc.games : [];

  for (const game of games) {
    const gid = String(game.game_id ?? 'game');
    const players = Array.isArray(game.players) ? game.players : [];

    for (const pl of players) {
      const playerName = pl.player_name;
      if (!playerName) continue;

      const lineRaw = pl.line;
      const lineNum =
        typeof lineRaw === 'number'
          ? lineRaw
          : typeof lineRaw === 'string'
            ? parseFloat(lineRaw)
            : NaN;
      // Feed repeats the same player for 1.5 / 2.5+ HR ladders. We only support the
      // "to hit a HR" market (over 0.5). Otherwise groupQuotesToSnapshot picks the
      // longest longshot (+14000 on 2.5) as "best" because it sorts by price descending.
      const isHalfHr =
        lineNum === 0.5 ||
        (typeof pl.line_display === 'string' &&
          /^to hit hr$/i.test(pl.line_display.trim()));
      if (!isHalfHr) continue;

      const line = 0.5;
      const books = pl.over_odds?.individual_books;
      const slug = normalizeOddsPlayerName(playerName);

      if (Array.isArray(books) && books.length > 0) {
        for (const row of books) {
          const book = row.sportsbook;
          const price = row.odds;
          if (book == null || typeof price !== 'number') continue;

          quotes.push({
            id: createOddsId(String(book), slug, marketType, ts),
            book: String(book),
            marketType,
            eventId: gid,
            playerId: slug,
            playerName,
            line,
            priceAmerican: price,
            impliedProb: americanToImplied(price),
            timestamp: ts,
            source: 'homerun-odds-feed',
          });
        }
      } else if (typeof pl.over_odds?.consensus === 'number') {
        const price = pl.over_odds.consensus;
        quotes.push({
          id: createOddsId('consensus', slug, marketType, ts),
          book: 'consensus',
          marketType,
          eventId: gid,
          playerId: slug,
          playerName,
          line,
          priceAmerican: price,
          impliedProb: americanToImplied(price),
          timestamp: ts,
          source: 'homerun-odds-feed',
        });
      }
    }
  }

  return quotes;
}

function buildNameToMlbIdMap(namesById: Record<string, string>): Map<string, string> {
  const m = new Map<string, string>();
  for (const [mlbId, name] of Object.entries(namesById)) {
    if (!name) continue;
    m.set(normalizeOddsPlayerName(name), mlbId);
  }
  return m;
}

function remapQuotesToMlbIds(
  quotes: OddsQuote[],
  nameToMlbId: Map<string, string>
): OddsQuote[] {
  const out: OddsQuote[] = [];
  for (const q of quotes) {
    const key = normalizeOddsPlayerName(q.playerName || q.playerId || '');
    const mlbId = nameToMlbId.get(key);
    if (!mlbId) continue;
    out.push({ ...q, playerId: mlbId });
  }
  return out;
}

function finalizeEventAndIds(quotes: OddsQuote[], eventId: string): OddsQuote[] {
  return quotes.map((q) => ({
    ...q,
    eventId,
    id: createOddsId(q.book, q.playerId, q.marketType, q.timestamp),
  }));
}

export async function buildSnapshotsFromHomeRunFeed(
  url: string,
  slateDate: string,
  playerIds: string[],
  eventId: string,
  namesById: Record<string, string>
): Promise<Map<string, OddsSnapshot> | null> {
  if (playerIds.length === 0) return null;

  const doc = await fetchFeedDocument(url);
  const rawQuotes = feedToQuotes(doc, slateDate);
  if (rawQuotes.length === 0) return null;

  const nameToMlbId = buildNameToMlbIdMap(namesById);
  const remapped = remapQuotesToMlbIds(rawQuotes, nameToMlbId);
  if (remapped.length === 0) return null;

  const quotes = finalizeEventAndIds(remapped, eventId);
  const snapshots = new Map<string, OddsSnapshot>();

  for (const pid of playerIds) {
    snapshots.set(
      pid,
      groupQuotesToSnapshot(quotes, pid, eventId, 'PLAYER_HOME_RUN')
    );
  }

  return snapshots;
}
