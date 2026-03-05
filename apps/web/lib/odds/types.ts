export type OddsMarketType = 
  | 'PLAYER_HOME_RUN' 
  | 'PLAYER_TOTAL_BASES' 
  | 'PLAYER_HITS' 
  | 'PLAYER_RBIS' 
  | 'OTHER';

export type OddsQuote = {
  id: string;
  book: string;
  marketType: OddsMarketType;
  eventId: string;
  playerId: string;
  playerName?: string;
  line: number | null;
  priceAmerican: number;
  impliedProb: number;
  timestamp: string;
  source: string;
};

export type OddsSnapshot = {
  eventId: string;
  marketType: OddsMarketType;
  playerId: string;
  best: OddsQuote | null;
  books: OddsQuote[];
  lastUpdated: string | null;
  isStale: boolean;
  movement?: {
    previousPriceAmerican?: number;
    currentPriceAmerican?: number;
    direction?: 'UP' | 'DOWN' | 'FLAT';
  };
};

export interface OddsProvider {
  name: string;
  fetchOdds(date: string, playerIds: string[]): Promise<OddsQuote[]>;
  isAvailable(): Promise<boolean>;
}

/**
 * Example raw odds response from a provider:
 * {
 *   "book": "draftkings",
 *   "eventId": "2026-04-01-NYY-BOS",
 *   "market": "home_run",
 *   "player": { "id": "592450", "name": "Example Hitter" },
 *   "line": 0.5,
 *   "priceAmerican": 350,
 *   "timestamp": "2026-04-01T16:30:00Z"
 * }
 * 
 * Mapped to OddsQuote:
 * {
 *   "id": "dk-592450-home_run-2026-04-01T16:30:00Z",
 *   "book": "draftkings",
 *   "marketType": "PLAYER_HOME_RUN",
 *   "eventId": "2026-04-01-NYY-BOS",
 *   "playerId": "592450",
 *   "playerName": "Example Hitter",
 *   "line": 0.5,
 *   "priceAmerican": 350,
 *   "impliedProb": 0.222,
 *   "timestamp": "2026-04-01T16:30:00Z",
 *   "source": "draftkings"
 * }
 */
