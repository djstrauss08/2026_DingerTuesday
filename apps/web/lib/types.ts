// Core Game & Player Types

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

// Hitter Stats Types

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

// Hitter Daily Row (Main Table Data)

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

  /** Previous MLB season baseline (e.g. 2025 when viewing 2026 slate) */
  priorSeasonYear?: number | null;
  priorSeasonStats?: {
    hr: number;
    pa: number;
    hrPerPA: number;
    iso: number;
    slg: number;
    avg: number;
  } | null;
  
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

// Player Detail (Extended Data)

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

// Odds Types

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

// Shortlist Types

export type ShortlistItem = {
  playerId: string;
  playerName: string;
  team: string;
  date: string;
  eventId: string;
  savedAt: string;
  note?: string;
};

// API Response Types

export type SlateResponse = {
  date: string;
  games: Game[];
  lastUpdated: string;
};

/** Where hitters table data came from (snapshot = prebuilt JSON blob). */
export type HittersDataSource = 'snapshot' | 'cache_rows' | 'live';

/** Stored in CacheEntry (`hitter_slate:v1:…`) — slow-changing table row bundle; odds omitted or null. */
export type HitterSlateSnapshotV1 = {
  version: 1;
  builtAt: string;
  /** `all` or sorted comma-separated gameIds this payload was built for */
  gameScope: string;
  lastStatsRefresh: string;
  date: string;
  hitters: HitterDailyRow[];
};

export type HittersResponse = {
  date: string;
  hitters: HitterDailyRow[];
  lastUpdated: string;
  /** stats-service / BFF: summary loads omit prior-year, recent, splits enrichment */
  _depth?: 'summary' | 'full';
  _source?: HittersDataSource;
  /** Development / STATS_TIMING: per-step ms */
  _timingMs?: Record<string, number>;
  _cached?: boolean;
  _stale?: boolean;
  _sampleData?: boolean;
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

// Pitcher Targeting Types

export type PitcherSeasonStatsRow = {
  inningsPitched?: number | null;
  era?: number | null;
  homeRuns?: number | null;
  hrPer9?: number | null;
  strikeouts?: number | null;
  kPer9?: number | null;
  kPct?: number | null;
  walks?: number | null;
  bbPer9?: number | null;
  bbPct?: number | null;
  groundBallPct?: number | null;
  hits?: number | null;
  hPer9?: number | null;
  slgAgainst?: number | null;
  isoAgainst?: number | null;
};

export type PitcherRow = {
  pitcherId: string;
  pitcherName: string;
  team: Team;
  opponent: Team;
  gameId: string;
  gameTime: string;
  throws: 'L' | 'R';
  isProbableStarter: boolean;
  seasonStats: PitcherSeasonStatsRow;
  priorSeasonYear?: number | null;
  priorSeasonStats?: PitcherSeasonStatsRow | null;
  dataSource?: string | null;
};

export type PitcherSplits = {
  vsLhb?: { hr?: number; iso?: number; ops?: number };
  vsRhb?: { hr?: number; iso?: number; ops?: number };
};

export type PitcherRecentForm = {
  games: number;
  inningsPitched?: number | null;
  era?: number | null;
  homeRuns?: number | null;
  kPer9?: number | null;
  bbPer9?: number | null;
  kPerBb?: number | null;
};

export type PitcherDetail = {
  pitcherId: string;
  pitcherName: string;
  team: Team;
  opponent: Team;
  gameId: string;
  gameTime: string;
  throws: 'L' | 'R';
  venue?: Venue | null;
  isProbableStarter: boolean;
  seasonStats: PitcherSeasonStatsRow;
  splits?: PitcherSplits | null;
  recentForm?: PitcherRecentForm | null;
  dataSource?: string | null;
};

export type AttackScoreBreakdown = {
  total: number;
  components: {
    hr9?: number;
    bb?: number;
    hardContact?: number;
    k?: number;
    gb?: number;
  };
  weightsUsed: string[];
};

export type PitchersResponse = {
  date: string;
  pitchers: PitcherRow[];
  lastUpdated: string;
};

export type PitcherDetailResponse = {
  pitcher: PitcherDetail;
  lastUpdated: string;
};
