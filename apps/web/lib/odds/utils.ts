import { OddsQuote, OddsSnapshot, OddsMarketType } from './types';

export function americanToImplied(american: number): number {
  if (american > 0) {
    return 100 / (american + 100);
  }
  return Math.abs(american) / (Math.abs(american) + 100);
}

export function createOddsId(
  book: string,
  playerId: string,
  marketType: string,
  timestamp: string
): string {
  return `${book}-${playerId}-${marketType}-${timestamp}`.replace(/[^a-zA-Z0-9-]/g, '_');
}

export function groupQuotesToSnapshot(
  quotes: OddsQuote[],
  playerId: string,
  eventId: string,
  marketType: OddsMarketType,
  staleThresholdMs: number = 300000
): OddsSnapshot {
  const playerQuotes = quotes.filter(
    q => q.playerId === playerId && 
         q.eventId === eventId && 
         q.marketType === marketType
  );
  
  if (playerQuotes.length === 0) {
    return {
      eventId,
      marketType,
      playerId,
      best: null,
      books: [],
      lastUpdated: null,
      isStale: true,
    };
  }
  
  const sortedByPrice = [...playerQuotes].sort((a, b) => b.priceAmerican - a.priceAmerican);
  const best = sortedByPrice[0];
  
  const timestamps = playerQuotes.map(q => new Date(q.timestamp).getTime());
  const latestTimestamp = new Date(Math.max(...timestamps)).toISOString();
  
  const isStale = Date.now() - new Date(latestTimestamp).getTime() > staleThresholdMs;
  
  return {
    eventId,
    marketType,
    playerId,
    best,
    books: playerQuotes,
    lastUpdated: latestTimestamp,
    isStale,
  };
}

export function computeMovement(
  current: OddsSnapshot,
  previous: OddsSnapshot | null
): OddsSnapshot {
  if (!previous || !previous.best || !current.best) {
    return current;
  }
  
  const currentPrice = current.best.priceAmerican;
  const previousPrice = previous.best.priceAmerican;
  
  let direction: 'UP' | 'DOWN' | 'FLAT' = 'FLAT';
  if (currentPrice > previousPrice) {
    direction = 'UP';
  } else if (currentPrice < previousPrice) {
    direction = 'DOWN';
  }
  
  return {
    ...current,
    movement: {
      previousPriceAmerican: previousPrice,
      currentPriceAmerican: currentPrice,
      direction,
    },
  };
}
