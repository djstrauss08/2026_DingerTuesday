const STATS_SERVICE_URL = process.env.STATS_SERVICE_URL || 'http://localhost:8000';

export type StatsServiceGame = {
  id: string;
  date: string;
  start_time: string;
  home_team: {
    id: string;
    name: string;
    abbreviation: string;
  };
  away_team: {
    id: string;
    name: string;
    abbreviation: string;
  };
  venue: {
    id: string;
    name: string;
    park_factor: number | null;
  };
  probable_pitchers?: {
    home?: {
      id: string;
      name: string;
      throws: 'L' | 'R';
    };
    away?: {
      id: string;
      name: string;
      throws: 'L' | 'R';
    };
  };
  status: string;
};

export type StatsServiceHitter = {
  player_id: string;
  player_name: string;
  team: {
    id: string;
    name: string;
    abbreviation: string;
  };
  opponent: {
    id: string;
    name: string;
    abbreviation: string;
  };
  game_id: string;
  game_time: string;
  bats: 'L' | 'R' | 'S';
  opposing_pitcher?: {
    id: string;
    name: string;
    throws: 'L' | 'R';
  };
  season_stats: {
    games_played: number;
    plate_appearances: number;
    at_bats: number;
    hits: number;
    home_runs: number;
    rbi: number;
    avg: number;
    obp: number;
    slg: number;
    iso: number;
    hr_per_pa: number;
  };
  recent_stats?: {
    games: number;
    days: number;
    plate_appearances: number;
    at_bats: number;
    hits: number;
    home_runs: number;
    avg: number;
    slg: number;
    iso: number;
    hr_per_pa: number;
  };
  split_iso_vs_hand: number | null;
  venue_name: string;
  venue_park_factor: number | null;
  statcast?: {
    season_year: number;
    player_id: string;
    avg_exit_velocity?: number | null;
    max_exit_velocity?: number | null;
    sweet_spot_pct?: number | null;
    hard_hit_pct?: number | null;
    barrels?: number | null;
    barrel_pct?: number | null;
    barrel_pa_pct?: number | null;
    xba?: number | null;
    xslg?: number | null;
    xwoba?: number | null;
    expected_bip?: number | null;
  } | null;
  prior_season_year?: number | null;
  prior_season_stats?: {
    games_played: number;
    plate_appearances: number;
    at_bats: number;
    hits: number;
    home_runs: number;
    rbi: number;
    avg: number;
    obp: number;
    slg: number;
    iso: number;
    hr_per_pa: number;
  } | null;
  prior_statcast?: StatsServiceHitter['statcast'];
};

export type StatsServicePlayerDetail = {
  player: {
    id: string;
    name: string;
    first_name: string;
    last_name: string;
    team: {
      id: string;
      name: string;
      abbreviation: string;
    };
    position: string;
    bats: 'L' | 'R' | 'S';
    throws: 'L' | 'R';
  };
  game_id?: string;
  opponent?: {
    id: string;
    name: string;
    abbreviation: string;
  };
  game_time?: string;
  venue?: {
    id: string;
    name: string;
    park_factor: number | null;
  };
  opposing_pitcher?: {
    id: string;
    name: string;
    throws: 'L' | 'R';
  };
  season_stats: {
    games_played: number;
    plate_appearances: number;
    at_bats: number;
    hits: number;
    home_runs: number;
    rbi: number;
    avg: number;
    obp: number;
    slg: number;
    iso: number;
    hr_per_pa: number;
  };
  recent_stats?: {
    games: number;
    days: number;
    plate_appearances: number;
    at_bats: number;
    hits: number;
    home_runs: number;
    avg: number;
    slg: number;
    iso: number;
    hr_per_pa: number;
  };
  splits?: {
    vs_left_pa?: number;
    vs_left_avg?: number;
    vs_left_slg?: number;
    vs_left_iso?: number;
    vs_left_hr?: number;
    vs_right_pa?: number;
    vs_right_avg?: number;
    vs_right_slg?: number;
    vs_right_iso?: number;
    vs_right_hr?: number;
  };
  statcast?: StatsServiceHitter['statcast'];
  prior_season_year?: number | null;
  prior_season_stats?: StatsServiceHitter['prior_season_stats'];
  prior_statcast?: StatsServiceHitter['prior_statcast'];
};

export async function fetchSlate(date: string, skipCache = false): Promise<{
  date: string;
  games: StatsServiceGame[];
  last_updated: string;
  _sampleData?: boolean;
}> {
  const params = new URLSearchParams({ date });
  if (skipCache) params.set("skipCache", "true");
  const response = await fetch(`${STATS_SERVICE_URL}/slate?${params}`, {
    cache: "no-store",
  });
  
  if (!response.ok) {
    throw new Error(`Failed to fetch slate: ${response.statusText}`);
  }
  
  return response.json();
}

export async function fetchPlayers(
  date: string,
  gameIds?: string[],
  options?: { depth?: 'summary' | 'full' }
): Promise<{
  date: string;
  hitters: StatsServiceHitter[];
  last_updated: string;
  _sampleData?: boolean;
  _depth?: 'summary' | 'full';
  _timingMs?: Record<string, number>;
}> {
  const params = new URLSearchParams({ date });
  if (gameIds && gameIds.length > 0) {
    params.set('game_ids', gameIds.join(','));
  }
  if (options?.depth) {
    params.set('depth', options.depth);
  }

  const response = await fetch(`${STATS_SERVICE_URL}/players?${params}`, {
    cache: "no-store",
  });
  
  if (!response.ok) {
    throw new Error(`Failed to fetch players: ${response.statusText}`);
  }
  
  return response.json();
}

export async function fetchPlayerDetail(playerId: string, date: string): Promise<{
  player: StatsServicePlayerDetail;
  last_updated: string;
  _sampleData?: boolean;
}> {
  const response = await fetch(`${STATS_SERVICE_URL}/player/${playerId}?date=${date}`, {
    next: { revalidate: 600 },
  });
  
  if (!response.ok) {
    throw new Error(`Failed to fetch player detail: ${response.statusText}`);
  }
  
  return response.json();
}

export type StatsServicePitcherRow = {
  pitcher_id: string;
  pitcher_name: string;
  team: { id: string; name: string; abbreviation: string };
  opponent: { id: string; name: string; abbreviation: string };
  game_id: string;
  game_time: string;
  throws: 'L' | 'R';
  is_probable_starter: boolean;
  season_stats: {
    innings_pitched?: number;
    era?: number;
    home_runs?: number;
    hr_per_9?: number;
    strikeouts?: number;
    k_per_9?: number;
    k_pct?: number;
    walks?: number;
    bb_per_9?: number;
    bb_pct?: number;
    ground_ball_pct?: number;
    hits?: number;
    h_per_9?: number;
    slg_against?: number;
    iso_against?: number;
  };
  data_source?: string;
  statcast?: {
    season_year: number;
    player_id: string;
    avg_exit_velocity_allowed?: number | null;
    max_exit_velocity_allowed?: number | null;
    sweet_spot_pct_allowed?: number | null;
    hard_hit_pct_allowed?: number | null;
    barrels_allowed?: number | null;
    barrel_pct_allowed?: number | null;
    barrel_pa_pct_allowed?: number | null;
    xba_allowed?: number | null;
    xslg_allowed?: number | null;
    xwoba_allowed?: number | null;
    xera?: number | null;
  } | null;
  prior_season_year?: number | null;
  prior_season_stats?: {
    innings_pitched?: number;
    era?: number;
    home_runs?: number;
    hr_per_9?: number;
    strikeouts?: number;
    k_per_9?: number;
    k_pct?: number;
    walks?: number;
    bb_per_9?: number;
    bb_pct?: number;
    ground_ball_pct?: number;
    hits?: number;
    h_per_9?: number;
    slg_against?: number;
    iso_against?: number;
  } | null;
  prior_statcast?: {
    season_year: number;
    player_id: string;
    avg_exit_velocity_allowed?: number | null;
    max_exit_velocity_allowed?: number | null;
    sweet_spot_pct_allowed?: number | null;
    hard_hit_pct_allowed?: number | null;
    barrels_allowed?: number | null;
    barrel_pct_allowed?: number | null;
    barrel_pa_pct_allowed?: number | null;
    xba_allowed?: number | null;
    xslg_allowed?: number | null;
    xwoba_allowed?: number | null;
    xera?: number | null;
  } | null;
};

export type StatsServicePitcherDetail = StatsServicePitcherRow & {
  venue?: { id: string; name: string; park_factor: number | null };
  splits?: {
    vs_lhb_hr?: number;
    vs_lhb_iso?: number;
    vs_lhb_ops?: number;
    vs_rhb_hr?: number;
    vs_rhb_iso?: number;
    vs_rhb_ops?: number;
  };
  recent_form?: {
    games: number;
    innings_pitched?: number;
    era?: number;
    home_runs?: number;
    k_per_9?: number;
    bb_per_9?: number;
    k_per_bb?: number;
  };
};

export async function fetchPitchers(
  date: string,
  gameIds?: string[],
  options?: { skipCache?: boolean }
): Promise<{
  date: string;
  pitchers: StatsServicePitcherRow[];
  last_updated: string;
  _sampleData?: boolean;
}> {
  const params = new URLSearchParams({ date });
  if (gameIds && gameIds.length > 0) {
    params.set('game_ids', gameIds.join(','));
  }
  if (options?.skipCache) params.set('skipCache', 'true');
  const response = await fetch(`${STATS_SERVICE_URL}/pitchers?${params}`, {
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch pitchers: ${response.statusText}`);
  }
  return response.json();
}

export async function fetchPitcherDetail(
  pitcherId: string,
  date: string
): Promise<{
  pitcher: StatsServicePitcherDetail;
  last_updated: string;
  _sampleData?: boolean;
}> {
  const response = await fetch(
    `${STATS_SERVICE_URL}/pitcher/${pitcherId}?date=${date}`,
    { next: { revalidate: 900 } }
  );
  if (!response.ok) {
    throw new Error(`Failed to fetch pitcher: ${response.statusText}`);
  }
  return response.json();
}

export async function checkHealth(): Promise<{
  status: string;
  mlb_api_available: boolean;
  cache_entries: number;
  uptime_seconds: number;
  use_sample_data?: boolean;
  savant_leaderboards_available?: boolean;
  season_archive_database_configured?: boolean;
  season_stats_api_fallback?: string;
  active_season?: string | null;
}> {
  const response = await fetch(`${STATS_SERVICE_URL}/health`, {
    cache: 'no-store',
  });
  
  if (!response.ok) {
    throw new Error(`Health check failed: ${response.statusText}`);
  }
  
  return response.json();
}
