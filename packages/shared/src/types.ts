// ============================================
// Core Game & Player Types
// ============================================

export type Game = {
  id: string;
  date: string;
  startTime: string;
  homeTeam: Team;
  awayTeam: Team;
  venue: Venue;
  probablePitchers?: {
    home?: Pitcher;
    away?: Pitcher;
  };
  status: 'scheduled' | 'in_progress' | 'final' | 'postponed';
};

export type Team = {
  id: string;
  name: string;
  abbreviation: string;
};

export type Venue = {
  id: string;
  name: string;
  parkFactor?: number | null;
};

export type Player = {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  team: Team;
  position: string;
  bats: 'L' | 'R' | 'S';
  throws: 'L' | 'R';
};

export type Pitcher = {
  id: string;
  name: string;
  throws: 'L' | 'R';
  seasonStats?: PitcherSeasonStats;
};

export type PitcherSeasonStats = {
  era: number;
  whip: number;
  hrPer9: number;
  kPer9: number;
  bbPer9: number;
};

// ============================================
// Hitter Stats Types
// ============================================

export type HitterSeasonStats = {
  gamesPlayed: number;
  plateAppearances: number;
  atBats: number;
  hits: number;
  homeRuns: number;
  rbi: number;
  avg: number;
  obp: number;
  slg: number;
  iso: number;
  hrPerPA: number;
};

export type HitterRecentStats = {
  games: number;
  days: number;
  plateAppearances: number;
  atBats: number;
  hits: number;
  homeRuns: number;
  avg: number;
  slg: number;
  iso: number;
  hrPerPA: number;
};

export type HitterSplitStats = {
  vsLeft?: {
    plateAppearances: number;
    avg: number;
    slg: number;
    iso: number;
    homeRuns: number;
  };
  vsRight?: {
    plateAppearances: number;
    avg: number;
    slg: number;
    iso: number;
    homeRuns: number;
  };
};

// ============================================
// Hitter Daily Row (Main Table Data)
// ============================================

export type HitterDailyRow = {
  playerId: string;
  playerName: string;
  team: Team;
  opponent: Team;
  gameId: string;
  gameTime: string;
  bats: 'L' | 'R' | 'S';
  
  opposingPitcher?: {
    id: string;
    name: string;
    throws: 'L' | 'R';
  };
  
  seasonStats: {
    hr: number;
    pa: number;
    hrPerPA: number;
    iso: number;
    slg: number;
    avg: number;
  };
  
  recentStats?: {
    hr: number;
    pa: number;
    hrPerPA: number;
    iso: number;
    days: number;
  };
  
  splitIsoVsHand?: number | null;
  
  venue: {
    name: string;
    parkFactor?: number | null;
  };
  
  odds?: OddsSnapshot | null;
};

// ============================================
// Player Detail (Extended Data)
// ============================================

export type PlayerDetail = {
  player: Player;
  currentGame?: {
    gameId: string;
    opponent: Team;
    gameTime: string;
    venue: Venue;
    opposingPitcher?: Pitcher;
  };
  seasonStats: HitterSeasonStats;
  recentStats?: HitterRecentStats;
  splits?: HitterSplitStats;
  odds?: OddsSnapshot;
  careerVsPitcher?: {
    plateAppearances: number;
    homeRuns: number;
    avg: number;
  };
};

// ============================================
// Odds Types
// ============================================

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

// ============================================
// Shortlist Types
// ============================================

export type ShortlistItem = {
  playerId: string;
  playerName: string;
  team: string;
  date: string;
  eventId: string;
  savedAt: string;
  note?: string;
};

// ============================================
// API Response Types
// ============================================

export type SlateResponse = {
  date: string;
  games: Game[];
  lastUpdated: string;
};

export type HittersResponse = {
  date: string;
  hitters: HitterDailyRow[];
  lastUpdated: string;
};

export type PlayerResponse = {
  player: PlayerDetail;
  lastUpdated: string;
};

export type ApiError = {
  code: string;
  message: string;
  source: string;
  retryable: boolean;
};
