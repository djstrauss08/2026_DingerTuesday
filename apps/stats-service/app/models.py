from pydantic import BaseModel, Field
from typing import Optional, Literal
from datetime import datetime


class Team(BaseModel):
    id: str
    name: str
    abbreviation: str


class Venue(BaseModel):
    id: str
    name: str
    park_factor: Optional[float] = None


class Pitcher(BaseModel):
    id: str
    name: str
    throws: Literal['L', 'R']
    era: Optional[float] = None
    whip: Optional[float] = None
    hr_per_9: Optional[float] = None


class ProbablePitchers(BaseModel):
    home: Optional[Pitcher] = None
    away: Optional[Pitcher] = None


class Game(BaseModel):
    id: str
    date: str
    start_time: str
    home_team: Team
    away_team: Team
    venue: Venue
    probable_pitchers: Optional[ProbablePitchers] = None
    status: Literal['scheduled', 'in_progress', 'final', 'postponed']


class SlateResponse(BaseModel):
    date: str
    games: list[Game]
    last_updated: str
    sample_data: Optional[bool] = Field(None, serialization_alias="_sampleData")

    model_config = {"populate_by_name": True}


class BatterStatcastMetrics(BaseModel):
    """Statcast batted-ball + expected stats (Savant leaderboards, season to date)."""

    season_year: int
    player_id: str
    avg_exit_velocity: Optional[float] = None
    max_exit_velocity: Optional[float] = None
    sweet_spot_pct: Optional[float] = None
    hard_hit_pct: Optional[float] = None
    barrels: Optional[int] = None
    barrel_pct: Optional[float] = None
    barrel_pa_pct: Optional[float] = None
    xba: Optional[float] = None
    xslg: Optional[float] = None
    xwoba: Optional[float] = None
    expected_bip: Optional[int] = None


class PitcherStatcastMetrics(BaseModel):
    """Statcast contact quality allowed + expected stats (Savant, season to date)."""

    season_year: int
    player_id: str
    avg_exit_velocity_allowed: Optional[float] = None
    max_exit_velocity_allowed: Optional[float] = None
    sweet_spot_pct_allowed: Optional[float] = None
    hard_hit_pct_allowed: Optional[float] = None
    barrels_allowed: Optional[int] = None
    barrel_pct_allowed: Optional[float] = None
    barrel_pa_pct_allowed: Optional[float] = None
    xba_allowed: Optional[float] = None
    xslg_allowed: Optional[float] = None
    xwoba_allowed: Optional[float] = None
    xera: Optional[float] = None


class HitterSeasonStats(BaseModel):
    games_played: int = 0
    plate_appearances: int = 0
    at_bats: int = 0
    hits: int = 0
    home_runs: int = 0
    rbi: int = 0
    avg: float = 0.0
    obp: float = 0.0
    slg: float = 0.0
    iso: float = 0.0
    hr_per_pa: float = 0.0


class HitterRecentStats(BaseModel):
    games: int = 0
    days: int = 14
    plate_appearances: int = 0
    at_bats: int = 0
    hits: int = 0
    home_runs: int = 0
    avg: float = 0.0
    slg: float = 0.0
    iso: float = 0.0
    hr_per_pa: float = 0.0


class HitterSplitStats(BaseModel):
    vs_left_pa: Optional[int] = None
    vs_left_avg: Optional[float] = None
    vs_left_slg: Optional[float] = None
    vs_left_iso: Optional[float] = None
    vs_left_hr: Optional[int] = None
    vs_right_pa: Optional[int] = None
    vs_right_avg: Optional[float] = None
    vs_right_slg: Optional[float] = None
    vs_right_iso: Optional[float] = None
    vs_right_hr: Optional[int] = None


class PlayerInfo(BaseModel):
    id: str
    name: str
    first_name: str
    last_name: str
    team: Team
    position: str
    bats: Literal['L', 'R', 'S']
    throws: Literal['L', 'R']


class HitterRow(BaseModel):
    player_id: str
    player_name: str
    team: Team
    opponent: Team
    game_id: str
    game_time: str
    bats: Literal['L', 'R', 'S']
    opposing_pitcher: Optional[Pitcher] = None
    season_stats: HitterSeasonStats
    prior_season_year: Optional[int] = None
    prior_season_stats: Optional[HitterSeasonStats] = None
    recent_stats: Optional[HitterRecentStats] = None
    split_iso_vs_hand: Optional[float] = None
    venue_name: str
    venue_park_factor: Optional[float] = None
    statcast: Optional[BatterStatcastMetrics] = None
    prior_statcast: Optional[BatterStatcastMetrics] = None


class PlayersResponse(BaseModel):
    date: str
    hitters: list[HitterRow]
    last_updated: str
    sample_data: Optional[bool] = Field(None, serialization_alias="_sampleData")
    depth: Optional[Literal["summary", "full"]] = Field(
        None, serialization_alias="_depth"
    )
    timing_ms: Optional[dict[str, float]] = Field(None, serialization_alias="_timingMs")

    model_config = {"populate_by_name": True}


class PlayerDetail(BaseModel):
    player: PlayerInfo
    game_id: Optional[str] = None
    opponent: Optional[Team] = None
    game_time: Optional[str] = None
    venue: Optional[Venue] = None
    opposing_pitcher: Optional[Pitcher] = None
    season_stats: HitterSeasonStats
    prior_season_year: Optional[int] = None
    prior_season_stats: Optional[HitterSeasonStats] = None
    recent_stats: Optional[HitterRecentStats] = None
    splits: Optional[HitterSplitStats] = None
    career_vs_pitcher_pa: Optional[int] = None
    career_vs_pitcher_hr: Optional[int] = None
    career_vs_pitcher_avg: Optional[float] = None
    statcast: Optional[BatterStatcastMetrics] = None
    prior_statcast: Optional[BatterStatcastMetrics] = None


class PlayerDetailResponse(BaseModel):
    player: PlayerDetail
    last_updated: str
    sample_data: Optional[bool] = Field(None, serialization_alias="_sampleData")

    model_config = {"populate_by_name": True}


class HealthResponse(BaseModel):
    status: str
    mlb_api_available: bool
    cache_entries: int
    uptime_seconds: float
    use_sample_data: bool = False  # Retained for API compatibility; always false (no sample stats)
    savant_leaderboards_available: bool = False  # Baseball Savant CSV leaderboards reachable
    season_archive_database_configured: bool = False
    season_stats_api_fallback: str = "if_missing"
    active_season: Optional[str] = None


# Pitcher Targeting Types

class PitcherSeasonStats(BaseModel):
    """Pitching season stats for attackability assessment"""
    innings_pitched: Optional[float] = None
    era: Optional[float] = None
    home_runs: Optional[int] = None
    hr_per_9: Optional[float] = None
    strikeouts: Optional[int] = None
    k_per_9: Optional[float] = None
    k_pct: Optional[float] = None
    walks: Optional[int] = None
    bb_per_9: Optional[float] = None
    bb_pct: Optional[float] = None
    ground_ball_pct: Optional[float] = None
    hits: Optional[int] = None
    h_per_9: Optional[float] = None
    slg_against: Optional[float] = None
    iso_against: Optional[float] = None


class PitcherSplits(BaseModel):
    """Pitcher splits vs LHB and RHB"""
    vs_lhb_hr: Optional[int] = None
    vs_lhb_iso: Optional[float] = None
    vs_lhb_ops: Optional[float] = None
    vs_rhb_hr: Optional[int] = None
    vs_rhb_iso: Optional[float] = None
    vs_rhb_ops: Optional[float] = None


class PitcherRecentForm(BaseModel):
    """Last 3 starts or last 30 days"""
    games: int = 0
    innings_pitched: Optional[float] = None
    era: Optional[float] = None
    home_runs: Optional[int] = None
    k_per_9: Optional[float] = None
    bb_per_9: Optional[float] = None
    k_per_bb: Optional[float] = None


class PitcherRow(BaseModel):
    """Row for pitchers table"""
    pitcher_id: str
    pitcher_name: str
    team: Team
    opponent: Team
    game_id: str
    game_time: str
    throws: Literal['L', 'R']
    is_probable_starter: bool = True
    season_stats: PitcherSeasonStats
    prior_season_year: Optional[int] = None
    prior_season_stats: Optional[PitcherSeasonStats] = None
    data_source: Optional[str] = None
    statcast: Optional[PitcherStatcastMetrics] = None
    prior_statcast: Optional[PitcherStatcastMetrics] = None


class PitcherDetail(BaseModel):
    """Full pitcher detail for detail panel"""
    pitcher_id: str
    pitcher_name: str
    team: Team
    opponent: Team
    game_id: str
    game_time: str
    throws: Literal['L', 'R']
    venue: Optional[Venue] = None
    is_probable_starter: bool = True
    season_stats: PitcherSeasonStats
    prior_season_year: Optional[int] = None
    prior_season_stats: Optional[PitcherSeasonStats] = None
    splits: Optional[PitcherSplits] = None
    recent_form: Optional[PitcherRecentForm] = None
    data_source: Optional[str] = None
    statcast: Optional[PitcherStatcastMetrics] = None
    prior_statcast: Optional[PitcherStatcastMetrics] = None


class PitchersResponse(BaseModel):
    date: str
    pitchers: list[PitcherRow]
    last_updated: str
    sample_data: Optional[bool] = Field(None, serialization_alias="_sampleData")

    model_config = {"populate_by_name": True}


class PitcherDetailResponse(BaseModel):
    pitcher: PitcherDetail
    last_updated: str
    sample_data: Optional[bool] = Field(None, serialization_alias="_sampleData")

    model_config = {"populate_by_name": True}
