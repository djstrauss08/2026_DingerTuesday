import os
import statsapi
from threading import Lock
from typing import Optional


def _season_stats_api_fallback_allowed() -> bool:
    """
    if_missing (default): call MLB API only when DB/archive has no meaningful season line.
    never: DB/archive only (emergency: temporarily set SEASON_STATS_API_FALLBACK=if_missing).
    """
    v = (os.environ.get("SEASON_STATS_API_FALLBACK") or "if_missing").strip().lower()
    return v not in ("never", "off", "no", "false", "0")

from ..archived_season_db import (
    ArchivedSeasonReader,
    archive_trace,
    normalize_player_name,
    unify_team_code,
)
from ..savant.leaderboard_fetch import get_batter_statcast_index, get_pitcher_statcast_index
from concurrent.futures import ThreadPoolExecutor, as_completed
from .base import StatsProvider
from ..models import (
    Game, Team, Venue, Pitcher, ProbablePitchers,
    HitterRow, HitterSeasonStats, HitterRecentStats, HitterSplitStats,
    PlayerDetail, PlayerInfo,
    PitcherRow, PitcherDetail, PitcherSeasonStats, PitcherSplits, PitcherRecentForm,
    BatterStatcastMetrics, PitcherStatcastMetrics,
)


def safe_float(val, default=0.0) -> float:
    if val is None:
        return default
    try:
        return float(val)
    except (ValueError, TypeError):
        return default


def safe_int(val, default=0) -> int:
    if val is None:
        return default
    try:
        return int(val)
    except (ValueError, TypeError):
        return default


def optional_float(val) -> Optional[float]:
    """Parse a stat value to float, or None if missing/invalid (unlike safe_float which defaults to 0)."""
    if val is None or val == "":
        return None
    try:
        x = float(val)
    except (TypeError, ValueError):
        return None
    if x != x:  # NaN
        return None
    return x


def era_from_pitching_stat_dict(stat_data: dict, innings: float) -> Optional[float]:
    """MLB pitching stat splits use earnedRunAvg and/or era; sometimes only earnedRuns + IP."""
    for key in ("earnedRunAvg", "era", "earnedRunAverage"):
        v = optional_float(stat_data.get(key))
        if v is not None:
            return round(v, 2)
    ip = optional_float(stat_data.get("inningsPitched"))
    denom = ip if ip and ip > 0 else innings
    if denom and denom > 0:
        er = stat_data.get("earnedRuns")
        if er is not None:
            efv = optional_float(er)
            if efv is not None:
                return round((efv * 9.0) / denom, 2)
    return None


class MlbStatsApiProvider(StatsProvider):
    """Provider using python-mlb-statsapi library"""

    def __init__(self) -> None:
        self._name_to_player_id_cache: dict[tuple[str, Optional[int]], Optional[int]] = {}
        self._hitters_memo_active = False
        self._hr_lock = Lock()
        self._hr_person: dict[int, Optional[dict]] = {}
        self._hr_season: dict[tuple[int, Optional[int]], HitterSeasonStats] = {}
        self._hr_recent: dict[int, Optional[HitterRecentStats]] = {}
        self._hr_splits: dict[int, dict] = {}
        self._hr_pitcher_throws: dict[int, str] = {}
        self._archive_reader: Optional[ArchivedSeasonReader] = (
            ArchivedSeasonReader.from_env()
        )
        self._archive_batting_maps: dict[int, dict[str, HitterSeasonStats]] = {}
        self._archive_pitching_maps: dict[int, dict[str, PitcherSeasonStats]] = {}
        self._archive_batting_name_team: dict[
            int, dict[tuple[str, str], HitterSeasonStats]
        ] = {}
        self._archive_pitching_name_team: dict[
            int, dict[tuple[str, str], PitcherSeasonStats]
        ] = {}
        self._archive_slate_batting_active = False
        self._archive_slate_pitching_active = False

    def _resolve_player_id_by_name(
        self, full_name: str, team_id: Optional[int]
    ) -> Optional[int]:
        """MLB often omits pitcher/player IDs on early schedule rows; resolve via lookup."""
        name = (full_name or "").strip()
        key = (name, team_id)
        if key in self._name_to_player_id_cache:
            return self._name_to_player_id_cache[key]
        if not name or name.upper() in ("TBD", "TBA"):
            self._name_to_player_id_cache[key] = None
            return None
        try:
            hits = statsapi.lookup_player(name)
        except Exception:
            self._name_to_player_id_cache[key] = None
            return None
        if not hits:
            self._name_to_player_id_cache[key] = None
            return None
        pid: Optional[int]
        if len(hits) == 1:
            pid = hits[0].get("id")
        elif team_id is not None:
            pid = None
            for h in hits:
                ct = h.get("currentTeam") or {}
                if ct.get("id") == team_id:
                    pid = h.get("id")
                    break
            if pid is None:
                pid = hits[0].get("id")
        else:
            pid = hits[0].get("id")
        out = int(pid) if pid is not None else None
        self._name_to_player_id_cache[key] = out
        return out

    def _pitcher_from_schedule_side(self, game_data: dict, side: str) -> Optional[Pitcher]:
        """Build a Pitcher from schedule data; side is 'home' or 'away'."""
        raw_name = game_data.get(f"{side}_probable_pitcher") or ""
        name = raw_name.strip()
        pid_raw = game_data.get(f"{side}_pitcher_id")
        team_id = game_data.get(f"{side}_id")
        if not name and not pid_raw:
            return None
        if pid_raw:
            return Pitcher(
                id=str(pid_raw),
                name=name,
                throws=self._get_pitcher_throws(pid_raw),
            )
        resolved = self._resolve_player_id_by_name(name, team_id)
        if not resolved:
            return None
        return Pitcher(
            id=str(resolved),
            name=name,
            throws=self._get_pitcher_throws(resolved),
        )

    def is_available(self) -> bool:
        try:
            # leagueIds meta was deprecated by MLB; use sports endpoint instead
            statsapi.get('sports')
            return True
        except Exception:
            return False
    
    def get_schedule(self, date: str) -> list[Game]:
        try:
            schedule = statsapi.schedule(date=date)
            games = []
            
            for game_data in schedule:
                home_team = Team(
                    id=str(game_data.get('home_id', '')),
                    name=game_data.get('home_name', ''),
                    abbreviation=self._get_team_abbrev(game_data.get('home_id'))
                )
                
                away_team = Team(
                    id=str(game_data.get('away_id', '')),
                    name=game_data.get('away_name', ''),
                    abbreviation=self._get_team_abbrev(game_data.get('away_id'))
                )
                
                venue = Venue(
                    id=str(game_data.get('venue_id', '')),
                    name=game_data.get('venue_name', ''),
                    park_factor=None
                )
                
                probable_pitchers = None
                if game_data.get('home_probable_pitcher') or game_data.get('away_probable_pitcher'):
                    home_pitcher = self._pitcher_from_schedule_side(game_data, 'home')
                    away_pitcher = self._pitcher_from_schedule_side(game_data, 'away')
                    if home_pitcher or away_pitcher:
                        probable_pitchers = ProbablePitchers(
                            home=home_pitcher, away=away_pitcher
                        )
                
                status_map = {
                    'Scheduled': 'scheduled',
                    'Pre-Game': 'scheduled',
                    'Warmup': 'scheduled',
                    'In Progress': 'in_progress',
                    'Final': 'final',
                    'Postponed': 'postponed',
                    'Delayed': 'scheduled',
                }
                game_status = status_map.get(game_data.get('status', ''), 'scheduled')
                
                game = Game(
                    id=str(game_data.get('game_id', '')),
                    date=date,
                    start_time=game_data.get('game_datetime', ''),
                    home_team=home_team,
                    away_team=away_team,
                    venue=venue,
                    probable_pitchers=probable_pitchers,
                    status=game_status
                )
                games.append(game)
            
            return games
        except Exception as e:
            print(f"Error fetching schedule: {e}")
            return []
    
    def _season_year_from_date(self, date: str) -> int:
        return int(date.split("-", 1)[0])

    def _prior_season_year(self, season_year: int) -> Optional[int]:
        y = season_year - 1
        return y if y >= 2000 else None

    def _try_archive_hitter_stats(
        self,
        player_id: int,
        season: Optional[int],
        *,
        team_abbrev: Optional[str] = None,
        player_name: Optional[str] = None,
        allow_name_team_fallback: bool = False,
    ) -> Optional[HitterSeasonStats]:
        if season is None:
            return None
        pid = str(player_id)
        if self._archive_batting_maps:
            m = self._archive_batting_maps.get(season)
            if m and pid in m:
                archive_trace(
                    f"hit_batter season={season} mlbam={pid} src=sqlite_mlb_map"
                )
                return m[pid]
        if (
            allow_name_team_fallback
            and self._archive_batting_name_team
            and team_abbrev
            and player_name
        ):
            nt = self._archive_batting_name_team.get(season)
            if nt:
                key = (
                    unify_team_code(team_abbrev),
                    normalize_player_name(player_name),
                )
                st = nt.get(key)
                if st is not None:
                    archive_trace(
                        f"hit_batter season={season} mlbam={pid} "
                        f"src=sqlite_name_team team={team_abbrev!r} name={player_name!r}"
                    )
                    return st
        if self._archive_reader and not self._archive_slate_batting_active:
            st = self._archive_reader.get_batter_season_stats(season, player_id)
            if st is not None:
                archive_trace(
                    f"hit_batter season={season} mlbam={pid} src=sqlite_row_detail_mlb"
                )
                return st
            if allow_name_team_fallback and team_abbrev and player_name:
                st = self._archive_reader.get_batter_by_team_name(
                    season, team_abbrev, player_name
                )
                if st is not None:
                    archive_trace(
                        f"hit_batter season={season} mlbam={pid} "
                        f"src=sqlite_row_detail_name_team team={team_abbrev!r}"
                    )
                    return st
        return None

    def _try_archive_pitcher_stats(
        self,
        pitcher_id: int,
        season: int,
        *,
        team_abbrev: Optional[str] = None,
        player_name: Optional[str] = None,
        allow_name_team_fallback: bool = False,
    ) -> Optional[PitcherSeasonStats]:
        pid = str(pitcher_id)
        if self._archive_pitching_maps:
            m = self._archive_pitching_maps.get(season)
            if m and pid in m:
                archive_trace(
                    f"hit_pitcher season={season} mlbam={pid} src=sqlite_mlb_map"
                )
                return m[pid]
        if (
            allow_name_team_fallback
            and self._archive_pitching_name_team
            and team_abbrev
            and player_name
        ):
            nt = self._archive_pitching_name_team.get(season)
            if nt:
                key = (
                    unify_team_code(team_abbrev),
                    normalize_player_name(player_name),
                )
                st = nt.get(key)
                if st is not None:
                    archive_trace(
                        f"hit_pitcher season={season} mlbam={pid} "
                        f"src=sqlite_name_team team={team_abbrev!r} name={player_name!r}"
                    )
                    return st
        if self._archive_reader and not self._archive_slate_pitching_active:
            st = self._archive_reader.get_pitcher_season_stats(season, pitcher_id)
            if st is not None:
                archive_trace(
                    f"hit_pitcher season={season} mlbam={pid} src=sqlite_row_detail_mlb"
                )
                return st
            if allow_name_team_fallback and team_abbrev and player_name:
                st = self._archive_reader.get_pitcher_by_team_name(
                    season, team_abbrev, player_name
                )
                if st is not None:
                    archive_trace(
                        f"hit_pitcher season={season} mlbam={pid} "
                        f"src=sqlite_row_detail_name_team team={team_abbrev!r}"
                    )
                    return st
        return None

    @staticmethod
    def _hitter_stats_from_dict(stat_data: dict) -> HitterSeasonStats:
        pa = safe_int(stat_data.get("plateAppearances"))
        hr = safe_int(stat_data.get("homeRuns"))
        avg = safe_float(stat_data.get("avg"))
        slg = safe_float(stat_data.get("slg"))
        iso = slg - avg if slg and avg else 0.0
        hr_per_pa = hr / pa if pa > 0 else 0.0
        return HitterSeasonStats(
            games_played=safe_int(stat_data.get("gamesPlayed")),
            plate_appearances=pa,
            at_bats=safe_int(stat_data.get("atBats")),
            hits=safe_int(stat_data.get("hits")),
            home_runs=hr,
            rbi=safe_int(stat_data.get("rbi")),
            avg=avg,
            obp=safe_float(stat_data.get("obp")),
            slg=slg,
            iso=round(iso, 3),
            hr_per_pa=round(hr_per_pa, 4),
        )

    @staticmethod
    def _meaningful_hitter_season(s: HitterSeasonStats) -> bool:
        return s.plate_appearances > 0

    @staticmethod
    def _meaningful_pitcher_season(s: PitcherSeasonStats) -> bool:
        ip = s.innings_pitched
        return ip is not None and ip > 0

    def _safe_batter_statcast_index(
        self, year: int
    ) -> dict[str, BatterStatcastMetrics]:
        try:
            return get_batter_statcast_index(year)
        except Exception as e:
            print(f"Savant batter leaderboards unavailable: {e}")
            return {}

    def _safe_pitcher_statcast_index(
        self, year: int
    ) -> dict[str, PitcherStatcastMetrics]:
        try:
            return get_pitcher_statcast_index(year)
        except Exception as e:
            print(f"Savant pitcher leaderboards unavailable: {e}")
            return {}

    def get_hitters_for_games(
        self,
        date: str,
        game_ids: list[str],
        *,
        depth: str = "full",
    ) -> list[HitterRow]:
        year = self._season_year_from_date(date)
        statcast_by_id: dict[str, BatterStatcastMetrics] = {}
        prior_statcast_by_id: dict[str, BatterStatcastMetrics] = {}
        prior_year_for_archive = self._prior_season_year(year)
        self._archive_batting_maps = {}
        self._archive_batting_name_team = {}
        self._archive_slate_batting_active = False
        if self._archive_reader:
            bundle = self._archive_reader.load_batting_slate_archive(
                year, prior_year_for_archive
            )
            self._archive_batting_maps = bundle.by_mlb
            self._archive_batting_name_team = bundle.by_team_name
            self._archive_slate_batting_active = True
        if depth == "full":
            statcast_by_id = self._safe_batter_statcast_index(year)
            prior_year = self._prior_season_year(year)
            if prior_year is not None and prior_year >= 2015:
                prior_statcast_by_id = self._safe_batter_statcast_index(
                    prior_year
                )
        self._hitters_memo_active = True
        with self._hr_lock:
            self._hr_person.clear()
            self._hr_season.clear()
            self._hr_recent.clear()
            self._hr_splits.clear()
            self._hr_pitcher_throws.clear()
        try:
            hitters: list[HitterRow] = []
            with ThreadPoolExecutor(max_workers=6) as executor:
                futures = {
                    executor.submit(
                        self._get_hitters_for_game,
                        date,
                        gid,
                        statcast_by_id,
                        prior_statcast_by_id,
                        year,
                        depth,
                    ): gid
                    for gid in game_ids
                }
                for future in as_completed(futures):
                    try:
                        game_hitters = future.result()
                        hitters.extend(game_hitters)
                    except Exception as e:
                        print(f"Error fetching hitters for game {futures[future]}: {e}")
            return hitters
        finally:
            self._hitters_memo_active = False
            self._archive_batting_maps = {}
            self._archive_batting_name_team = {}
            self._archive_slate_batting_active = False
            with self._hr_lock:
                self._hr_person.clear()
                self._hr_season.clear()
                self._hr_recent.clear()
                self._hr_splits.clear()
                self._hr_pitcher_throws.clear()
    
    def _get_hitters_for_game(
        self,
        date: str,
        game_id: str,
        statcast_by_id: dict[str, BatterStatcastMetrics],
        prior_statcast_by_id: dict[str, BatterStatcastMetrics],
        season_year: int,
        depth: str = "full",
    ) -> list[HitterRow]:
        hitters = []
        
        try:
            schedule = statsapi.schedule(game_id=int(game_id))
            if not schedule:
                return []
            
            game_data = schedule[0]
            
            home_team = Team(
                id=str(game_data.get('home_id', '')),
                name=game_data.get('home_name', ''),
                abbreviation=self._get_team_abbrev(game_data.get('home_id'))
            )
            away_team = Team(
                id=str(game_data.get('away_id', '')),
                name=game_data.get('away_name', ''),
                abbreviation=self._get_team_abbrev(game_data.get('away_id'))
            )
            venue_name = game_data.get('venue_name', '')
            game_time = game_data.get('game_datetime', '')
            
            home_pitcher = self._pitcher_from_schedule_side(game_data, 'home')
            away_pitcher = self._pitcher_from_schedule_side(game_data, 'away')
            
            home_roster = self._get_team_roster_hitters(
                game_data.get('home_id'), season_year
            )
            away_roster = self._get_team_roster_hitters(
                game_data.get('away_id'), season_year
            )
            all_players = [
                (p, home_team, away_team, venue_name, away_pitcher)
                for p in home_roster
            ] + [
                (p, away_team, home_team, venue_name, home_pitcher)
                for p in away_roster
            ]
            with ThreadPoolExecutor(max_workers=16) as executor:
                futures = [
                    executor.submit(
                        self._create_hitter_row,
                        pd,
                        t,
                        o,
                        game_id,
                        game_time,
                        vn,
                        opp,
                        statcast_by_id,
                        prior_statcast_by_id,
                        season_year,
                        depth,
                    )
                    for pd, t, o, vn, opp in all_players
                ]
                for f in as_completed(futures):
                    try:
                        hitter = f.result()
                        if hitter:
                            hitters.append(hitter)
                    except Exception as e:
                        print(f"Error creating hitter: {e}")
            
        except Exception as e:
            print(f"Error in _get_hitters_for_game: {e}")
        
        return hitters
    
    def _get_team_roster_hitters(
        self, team_id: int, season_year: Optional[int] = None
    ) -> list[dict]:
        try:
            params: dict = {'teamId': team_id, 'rosterType': 'active'}
            if season_year is not None:
                params['season'] = season_year
            roster_data = statsapi.get('team_roster', params)
            players = []
            
            for player in roster_data.get('roster', []):
                position = player.get('position', {}).get('abbreviation', '')
                if position == 'P':
                    continue
                
                person = player.get('person', {})
                players.append({
                    'id': person.get('id'),
                    'name': person.get('fullName', ''),
                    'position': position,
                })
            
            return players
        except Exception as e:
            print(f"Error fetching roster for team {team_id}: {e}")
            return []
    
    def _create_hitter_row(
        self,
        player_data: dict,
        team: Team,
        opponent: Team,
        game_id: str,
        game_time: str,
        venue_name: str,
        opposing_pitcher: Optional[Pitcher],
        statcast_by_id: dict[str, BatterStatcastMetrics],
        prior_statcast_by_id: dict[str, BatterStatcastMetrics],
        season_year: int,
        depth: str = "full",
    ) -> Optional[HitterRow]:
        try:
            player_id = player_data.get('id')
            if not player_id:
                return None
            
            player_info = self._memo_get_player_info(player_id)
            if not player_info:
                return None
            
            season_stats = self._memo_season_stats(
                player_id,
                season=season_year,
                team_abbrev=team.abbreviation,
                player_name=player_info.get("name"),
                allow_name_team_fallback=True,
            )
            if depth == "summary":
                pid_str = str(player_id)
                return HitterRow(
                    player_id=pid_str,
                    player_name=player_info.get('name', ''),
                    team=team,
                    opponent=opponent,
                    game_id=game_id,
                    game_time=game_time,
                    bats=player_info.get('bats', 'R'),
                    opposing_pitcher=opposing_pitcher,
                    season_stats=season_stats,
                    prior_season_year=None,
                    prior_season_stats=None,
                    recent_stats=None,
                    split_iso_vs_hand=None,
                    venue_name=venue_name,
                    venue_park_factor=None,
                    statcast=None,
                    prior_statcast=None,
                )

            recent_stats = self._memo_recent_stats(player_id)
            prior_sy = self._prior_season_year(season_year)
            prior_season_stats = None
            if prior_sy is not None:
                ps = self._memo_season_stats(
                    player_id,
                    season=prior_sy,
                    allow_name_team_fallback=False,
                )
                if self._meaningful_hitter_season(ps):
                    prior_season_stats = ps
                else:
                    prior_sy = None
            
            split_iso = None
            if opposing_pitcher and opposing_pitcher.throws:
                splits = self._memo_splits(player_id)
                if opposing_pitcher.throws == 'L' and splits.get('vs_left_iso'):
                    split_iso = splits['vs_left_iso']
                elif opposing_pitcher.throws == 'R' and splits.get('vs_right_iso'):
                    split_iso = splits['vs_right_iso']
            
            pid_str = str(player_id)
            p_st = prior_statcast_by_id.get(pid_str) if prior_statcast_by_id else None
            return HitterRow(
                player_id=pid_str,
                player_name=player_info.get('name', ''),
                team=team,
                opponent=opponent,
                game_id=game_id,
                game_time=game_time,
                bats=player_info.get('bats', 'R'),
                opposing_pitcher=opposing_pitcher,
                season_stats=season_stats,
                prior_season_year=prior_sy if prior_season_stats else None,
                prior_season_stats=prior_season_stats,
                recent_stats=recent_stats,
                split_iso_vs_hand=split_iso,
                venue_name=venue_name,
                venue_park_factor=None,
                statcast=statcast_by_id.get(pid_str),
                prior_statcast=p_st,
            )
        except Exception as e:
            print(f"Error creating hitter row: {e}")
            return None
    
    def _get_player_info(self, player_id: int) -> Optional[dict]:
        try:
            data = statsapi.get('person', {'personId': player_id})
            person = data.get('people', [{}])[0]
            
            bat_side = person.get('batSide', {}).get('code', 'R')
            if bat_side not in ['L', 'R', 'S']:
                bat_side = 'R'
            
            return {
                'id': str(person.get('id', '')),
                'name': person.get('fullName', ''),
                'first_name': person.get('firstName', ''),
                'last_name': person.get('lastName', ''),
                'position': person.get('primaryPosition', {}).get('abbreviation', ''),
                'bats': bat_side,
                'throws': person.get('pitchHand', {}).get('code', 'R'),
            }
        except Exception as e:
            print(f"Error fetching player info for {player_id}: {e}")
            return None

    def _memo_get_player_info(self, player_id: int) -> Optional[dict]:
        if not self._hitters_memo_active:
            return self._get_player_info(player_id)
        with self._hr_lock:
            if player_id in self._hr_person:
                return self._hr_person[player_id]
        info = self._get_player_info(player_id)
        with self._hr_lock:
            self._hr_person[player_id] = info
        return info

    def _memo_season_stats(
        self,
        player_id: int,
        season: Optional[int] = None,
        *,
        team_abbrev: Optional[str] = None,
        player_name: Optional[str] = None,
        allow_name_team_fallback: bool = False,
    ) -> HitterSeasonStats:
        if not self._hitters_memo_active:
            return self._get_player_season_stats(
                player_id,
                season=season,
                team_abbrev=team_abbrev,
                player_name=player_name,
                allow_name_team_fallback=allow_name_team_fallback,
            )
        key = (player_id, season)
        with self._hr_lock:
            if key in self._hr_season:
                return self._hr_season[key]
        stats = self._get_player_season_stats(
            player_id,
            season=season,
            team_abbrev=team_abbrev,
            player_name=player_name,
            allow_name_team_fallback=allow_name_team_fallback,
        )
        with self._hr_lock:
            self._hr_season[key] = stats
        return stats

    def _memo_recent_stats(self, player_id: int) -> Optional[HitterRecentStats]:
        if not self._hitters_memo_active:
            return self._get_player_recent_stats(player_id)
        with self._hr_lock:
            if player_id in self._hr_recent:
                return self._hr_recent[player_id]
        recent = self._get_player_recent_stats(player_id)
        with self._hr_lock:
            self._hr_recent[player_id] = recent
        return recent

    def _memo_splits(self, player_id: int) -> dict:
        if not self._hitters_memo_active:
            return self._get_player_splits(player_id)
        with self._hr_lock:
            if player_id in self._hr_splits:
                return self._hr_splits[player_id]
        splits = self._get_player_splits(player_id)
        with self._hr_lock:
            self._hr_splits[player_id] = splits
        return splits
    
    def _get_player_season_stats(
        self,
        player_id: int,
        season: Optional[int] = None,
        *,
        team_abbrev: Optional[str] = None,
        player_name: Optional[str] = None,
        allow_name_team_fallback: bool = False,
    ) -> HitterSeasonStats:
        archived = self._try_archive_hitter_stats(
            player_id,
            season,
            team_abbrev=team_abbrev,
            player_name=player_name,
            allow_name_team_fallback=allow_name_team_fallback,
        )
        if archived is not None and self._meaningful_hitter_season(archived):
            return archived
        if not _season_stats_api_fallback_allowed():
            archive_trace(
                f"hit_batter season={season} mlbam={player_id} src=empty_no_api_fallback"
            )
            return HitterSeasonStats()
        archive_trace(
            f"hit_batter season={season} mlbam={player_id} src=mlb_statsapi "
            f"(archive_miss or empty)"
        )
        try:
            stats = statsapi.player_stat_data(
                player_id, group="hitting", type="season", season=season
            )

            if not stats.get("stats"):
                return HitterSeasonStats()

            stat_data = stats["stats"][0].get("stats", {})
            return self._hitter_stats_from_dict(stat_data)
        except Exception as e:
            print(f"Error fetching season stats for {player_id}: {e}")
            return HitterSeasonStats()
    
    def _get_player_recent_stats(self, player_id: int, days: int = 14) -> Optional[HitterRecentStats]:
        try:
            stats = statsapi.player_stat_data(player_id, group='hitting', type='lastXGames')
            
            if not stats.get('stats'):
                return None
            
            stat_data = stats['stats'][0].get('stats', {})
            
            pa = safe_int(stat_data.get('plateAppearances'))
            hr = safe_int(stat_data.get('homeRuns'))
            avg = safe_float(stat_data.get('avg'))
            slg = safe_float(stat_data.get('slg'))
            
            iso = slg - avg if slg and avg else 0.0
            hr_per_pa = hr / pa if pa > 0 else 0.0
            
            return HitterRecentStats(
                games=safe_int(stat_data.get('gamesPlayed', 7)),
                days=days,
                plate_appearances=pa,
                at_bats=safe_int(stat_data.get('atBats')),
                hits=safe_int(stat_data.get('hits')),
                home_runs=hr,
                avg=avg,
                slg=slg,
                iso=round(iso, 3),
                hr_per_pa=round(hr_per_pa, 4)
            )
        except Exception as e:
            print(f"Error fetching recent stats for {player_id}: {e}")
            return None
    
    def _get_player_splits(self, player_id: int) -> dict:
        try:
            stats = statsapi.player_stat_data(player_id, group='hitting', type='vsPitcherType')
            
            splits = {}
            
            if stats.get('stats'):
                for split in stats['stats']:
                    split_name = split.get('type', {}).get('displayName', '')
                    stat_data = split.get('stats', {})
                    
                    avg = safe_float(stat_data.get('avg'))
                    slg = safe_float(stat_data.get('slg'))
                    iso = slg - avg if slg and avg else 0.0
                    
                    if 'Left' in split_name:
                        splits['vs_left_pa'] = safe_int(stat_data.get('plateAppearances'))
                        splits['vs_left_avg'] = avg
                        splits['vs_left_slg'] = slg
                        splits['vs_left_iso'] = round(iso, 3)
                        splits['vs_left_hr'] = safe_int(stat_data.get('homeRuns'))
                    elif 'Right' in split_name:
                        splits['vs_right_pa'] = safe_int(stat_data.get('plateAppearances'))
                        splits['vs_right_avg'] = avg
                        splits['vs_right_slg'] = slg
                        splits['vs_right_iso'] = round(iso, 3)
                        splits['vs_right_hr'] = safe_int(stat_data.get('homeRuns'))
            
            return splits
        except Exception as e:
            print(f"Error fetching splits for {player_id}: {e}")
            return {}
    
    def _get_pitcher_throws(self, pitcher_id: Optional[int]) -> str:
        if not pitcher_id:
            return 'R'
        pid_i = int(pitcher_id)
        if self._hitters_memo_active:
            with self._hr_lock:
                if pid_i in self._hr_pitcher_throws:
                    return self._hr_pitcher_throws[pid_i]
        try:
            data = statsapi.get('person', {'personId': pitcher_id})
            person = data.get('people', [{}])[0]
            throws = person.get('pitchHand', {}).get('code', 'R')
            if throws not in ('L', 'R'):
                throws = 'R'
        except Exception:
            throws = 'R'
        if self._hitters_memo_active:
            with self._hr_lock:
                self._hr_pitcher_throws[pid_i] = throws
        return throws
    
    def _get_team_abbrev(self, team_id: Optional[int]) -> str:
        TEAM_ABBREVS = {
            108: 'LAA', 109: 'ARI', 110: 'BAL', 111: 'BOS', 112: 'CHC',
            113: 'CIN', 114: 'CLE', 115: 'COL', 116: 'DET', 117: 'HOU',
            118: 'KC', 119: 'LAD', 120: 'WSH', 121: 'NYM', 133: 'OAK',
            134: 'PIT', 135: 'SD', 136: 'SEA', 137: 'SF', 138: 'STL',
            139: 'TB', 140: 'TEX', 141: 'TOR', 142: 'MIN', 143: 'PHI',
            144: 'ATL', 145: 'CWS', 146: 'MIA', 147: 'NYY', 158: 'MIL',
        }
        return TEAM_ABBREVS.get(team_id, 'UNK') if team_id else 'UNK'
    
    def get_player_detail(self, player_id: str, date: str) -> Optional[PlayerDetail]:
        try:
            pid = int(player_id)
            year = self._season_year_from_date(date)
            statcast = self._safe_batter_statcast_index(year).get(str(pid))
            prior_y = self._prior_season_year(year)
            prior_stats_out = None
            prior_year_out = None
            prior_sc = None
            if prior_y is not None:
                ps = self._get_player_season_stats(
                    pid,
                    season=prior_y,
                    allow_name_team_fallback=False,
                )
                if self._meaningful_hitter_season(ps):
                    prior_stats_out = ps
                    prior_year_out = prior_y
                if prior_y >= 2015:
                    prior_sc = self._safe_batter_statcast_index(prior_y).get(str(pid))
            player_info = self._get_player_info(pid)
            
            if not player_info:
                return None
            
            season_stats = self._get_player_season_stats(
                pid,
                season=year,
                team_abbrev=team.abbreviation,
                player_name=player_info["name"],
                allow_name_team_fallback=True,
            )
            recent_stats = self._get_player_recent_stats(pid)
            splits_data = self._get_player_splits(pid)
            
            splits = HitterSplitStats(
                vs_left_pa=splits_data.get('vs_left_pa'),
                vs_left_avg=splits_data.get('vs_left_avg'),
                vs_left_slg=splits_data.get('vs_left_slg'),
                vs_left_iso=splits_data.get('vs_left_iso'),
                vs_left_hr=splits_data.get('vs_left_hr'),
                vs_right_pa=splits_data.get('vs_right_pa'),
                vs_right_avg=splits_data.get('vs_right_avg'),
                vs_right_slg=splits_data.get('vs_right_slg'),
                vs_right_iso=splits_data.get('vs_right_iso'),
                vs_right_hr=splits_data.get('vs_right_hr'),
            )
            
            team_id = self._get_player_team_id(pid)
            team = Team(
                id=str(team_id) if team_id else '',
                name='',
                abbreviation=self._get_team_abbrev(team_id)
            )
            
            game_context = self._get_player_game_context(pid, date)
            
            return PlayerDetail(
                player=PlayerInfo(
                    id=player_info['id'],
                    name=player_info['name'],
                    first_name=player_info['first_name'],
                    last_name=player_info['last_name'],
                    team=team,
                    position=player_info['position'],
                    bats=player_info['bats'],
                    throws=player_info['throws']
                ),
                game_id=game_context.get('game_id'),
                opponent=game_context.get('opponent'),
                game_time=game_context.get('game_time'),
                venue=game_context.get('venue'),
                opposing_pitcher=game_context.get('opposing_pitcher'),
                season_stats=season_stats,
                prior_season_year=prior_year_out,
                prior_season_stats=prior_stats_out,
                recent_stats=recent_stats,
                splits=splits,
                statcast=statcast,
                prior_statcast=prior_sc,
            )
        except Exception as e:
            print(f"Error fetching player detail for {player_id}: {e}")
            return None
    
    def _get_player_team_id(self, player_id: int) -> Optional[int]:
        try:
            data = statsapi.get('person', {'personId': player_id})
            person = data.get('people', [{}])[0]
            return person.get('currentTeam', {}).get('id')
        except Exception:
            return None
    
    def _get_player_game_context(self, player_id: int, date: str) -> dict:
        try:
            team_id = self._get_player_team_id(player_id)
            if not team_id:
                return {}
            
            schedule = statsapi.schedule(date=date, team=team_id)
            if not schedule:
                return {}
            
            game_data = schedule[0]
            
            is_home = game_data.get('home_id') == team_id
            opponent_id = game_data.get('away_id') if is_home else game_data.get('home_id')
            opponent_name = game_data.get('away_name') if is_home else game_data.get('home_name')
            
            opposing_pitcher_id = game_data.get('away_pitcher_id') if is_home else game_data.get('home_pitcher_id')
            opposing_pitcher_name = game_data.get('away_probable_pitcher') if is_home else game_data.get('home_probable_pitcher')
            opp_team_id = game_data.get('away_id') if is_home else game_data.get('home_id')

            opposing_pitcher = None
            if opposing_pitcher_id:
                opposing_pitcher = Pitcher(
                    id=str(opposing_pitcher_id),
                    name=opposing_pitcher_name or '',
                    throws=self._get_pitcher_throws(opposing_pitcher_id)
                )
            elif opposing_pitcher_name:
                resolved_opp = self._resolve_player_id_by_name(
                    opposing_pitcher_name, opp_team_id
                )
                if resolved_opp:
                    opposing_pitcher = Pitcher(
                        id=str(resolved_opp),
                        name=opposing_pitcher_name.strip(),
                        throws=self._get_pitcher_throws(resolved_opp),
                    )
            
            return {
                'game_id': str(game_data.get('game_id', '')),
                'opponent': Team(
                    id=str(opponent_id),
                    name=opponent_name,
                    abbreviation=self._get_team_abbrev(opponent_id)
                ),
                'game_time': game_data.get('game_datetime', ''),
                'venue': Venue(
                    id=str(game_data.get('venue_id', '')),
                    name=game_data.get('venue_name', ''),
                    park_factor=None
                ),
                'opposing_pitcher': opposing_pitcher
            }
        except Exception as e:
            print(f"Error getting game context for player {player_id}: {e}")
            return {}

    # --- Pitcher Targeting ---

    def get_pitchers(self, date: str, game_ids: Optional[list[str]] = None) -> list[PitcherRow]:
        """Get probable starters from schedule; if unavailable, return empty or best-effort list."""
        try:
            year = self._season_year_from_date(date)
            prior_py = self._prior_season_year(year)
            self._archive_pitching_maps = {}
            self._archive_pitching_name_team = {}
            self._archive_slate_pitching_active = False
            if self._archive_reader:
                pbundle = self._archive_reader.load_pitching_slate_archive(year, prior_py)
                self._archive_pitching_maps = pbundle.by_mlb
                self._archive_pitching_name_team = pbundle.by_team_name
                self._archive_slate_pitching_active = True
            sc_pitch = self._safe_pitcher_statcast_index(year)
            prior_sc_pitch: dict[str, PitcherStatcastMetrics] = {}
            if prior_py is not None and prior_py >= 2015:
                prior_sc_pitch = self._safe_pitcher_statcast_index(prior_py)
            games = self.get_schedule(date)
            if game_ids:
                games = [g for g in games if g.id in game_ids]
            task_args: list[tuple] = []
            for game in games:
                # Probables for finished/postponed games are stale; slate date can
                # still include them after final — skip for "who's on tap" lists.
                if game.status in ("final", "postponed"):
                    continue
                if not game.probable_pitchers:
                    continue
                if game.probable_pitchers.home:
                    p = game.probable_pitchers.home
                    task_args.append(
                        (
                            p.id,
                            p.name,
                            game.home_team,
                            game.away_team,
                            game.id,
                            game.start_time,
                            p.throws,
                            True,
                            sc_pitch,
                            prior_sc_pitch,
                            year,
                        )
                    )
                if game.probable_pitchers.away:
                    p = game.probable_pitchers.away
                    task_args.append(
                        (
                            p.id,
                            p.name,
                            game.away_team,
                            game.home_team,
                            game.id,
                            game.start_time,
                            p.throws,
                            True,
                            sc_pitch,
                            prior_sc_pitch,
                            year,
                        )
                    )
            if not task_args:
                return []

            def _build_one(args: tuple) -> Optional[PitcherRow]:
                return self._build_pitcher_row(*args)

            workers = min(12, len(task_args))
            with ThreadPoolExecutor(max_workers=workers) as executor:
                rows = list(executor.map(_build_one, task_args))
            return [r for r in rows if r is not None]
        except Exception as e:
            print(f"Error fetching pitchers for {date}: {e}")
            return []
        finally:
            self._archive_pitching_maps = {}
            self._archive_pitching_name_team = {}
            self._archive_slate_pitching_active = False

    def _build_pitcher_row(
        self,
        pitcher_id: str,
        name: str,
        team: Team,
        opponent: Team,
        game_id: str,
        game_time: str,
        throws: str,
        is_probable: bool,
        statcast_by_id: dict[str, PitcherStatcastMetrics],
        prior_statcast_by_id: dict[str, PitcherStatcastMetrics],
        season_year: int,
    ) -> Optional[PitcherRow]:
        try:
            if not pitcher_id or not str(pitcher_id).strip():
                return None
            pid = int(pitcher_id)
            stats = self._get_pitcher_season_stats(
                pid,
                season_year,
                team_abbrev=team.abbreviation,
                player_name=name,
                allow_name_team_fallback=True,
            )
            p_year = self._prior_season_year(season_year)
            prior_ps = None
            prior_label = None
            if p_year is not None:
                pr = self._get_pitcher_season_stats(
                    pid, p_year, allow_name_team_fallback=False
                )
                if self._meaningful_pitcher_season(pr):
                    prior_ps = pr
                    prior_label = p_year
            return PitcherRow(
                pitcher_id=pitcher_id,
                pitcher_name=name,
                team=team,
                opponent=opponent,
                game_id=game_id,
                game_time=game_time,
                throws=throws,
                is_probable_starter=is_probable,
                season_stats=stats,
                prior_season_year=prior_label,
                prior_season_stats=prior_ps,
                data_source="mlb-statsapi",
                statcast=statcast_by_id.get(pitcher_id),
                prior_statcast=(
                    prior_statcast_by_id.get(pitcher_id)
                    if prior_statcast_by_id
                    else None
                ),
            )
        except Exception as e:
            print(f"Error building pitcher row for {pitcher_id}: {e}")
            return None

    def _pitching_season_stat_dict(self, pitcher_id: int, season: int) -> dict:
        """Raw pitching season stat object for a specific year via MLB hydrate (player_stat_data has no season param)."""
        try:
            r = statsapi.get(
                "person",
                {
                    "personId": pitcher_id,
                    "hydrate": f"stats(group=pitching,type=season,season={season},sportId=1)",
                },
            )
            people = r.get("people") or []
            if not people:
                return {}
            for s in people[0].get("stats", []) or []:
                for sp in s.get("splits") or []:
                    if str(sp.get("season")) == str(season):
                        st = sp.get("stat") or {}
                        if st:
                            return st
            for s in people[0].get("stats", []) or []:
                for sp in s.get("splits") or []:
                    st = sp.get("stat") or {}
                    if st:
                        return st
            return {}
        except Exception as e:
            print(f"Error fetching pitching season={season} for {pitcher_id}: {e}")
            return {}

    def _get_pitcher_season_stats(
        self,
        pitcher_id: int,
        season: int,
        *,
        team_abbrev: Optional[str] = None,
        player_name: Optional[str] = None,
        allow_name_team_fallback: bool = False,
    ) -> PitcherSeasonStats:
        """Fetch pitching season stats for one MLB season (calendar year)."""
        archived = self._try_archive_pitcher_stats(
            pitcher_id,
            season,
            team_abbrev=team_abbrev,
            player_name=player_name,
            allow_name_team_fallback=allow_name_team_fallback,
        )
        if archived is not None and self._meaningful_pitcher_season(archived):
            return archived
        if not _season_stats_api_fallback_allowed():
            archive_trace(
                f"hit_pitcher season={season} mlbam={pitcher_id} src=empty_no_api_fallback"
            )
            return PitcherSeasonStats()
        archive_trace(
            f"hit_pitcher season={season} mlbam={pitcher_id} src=mlb_statsapi "
            f"(archive_miss or empty)"
        )
        try:
            stat_data = self._pitching_season_stat_dict(pitcher_id, season)
            if not stat_data:
                return PitcherSeasonStats()

            ip = safe_float(stat_data.get('inningsPitched'))
            hr = safe_int(stat_data.get('homeRuns'))
            k = safe_int(stat_data.get('strikeOuts'))
            bb = safe_int(stat_data.get('baseOnBalls'))
            bfp = safe_int(stat_data.get('battersFaced')) or 1
            hits = safe_int(stat_data.get('hits'))
            ip_for_era = optional_float(stat_data.get("inningsPitched")) or 0.0
            era = era_from_pitching_stat_dict(stat_data, ip_for_era)
            slg = safe_float(stat_data.get('slg'))
            avg = safe_float(stat_data.get('avg'))
            iso = (slg - avg) if (slg is not None and avg is not None) else None
            gbpct = safe_float(stat_data.get('groundOutPct')) or safe_float(stat_data.get('groundBallPct'))

            hr_per_9 = (hr * 9.0 / ip) if ip and ip > 0 else None
            k_per_9 = (k * 9.0 / ip) if ip and ip > 0 else None
            bb_per_9 = (bb * 9.0 / ip) if ip and ip > 0 else None
            h_per_9 = (hits * 9.0 / ip) if ip and ip > 0 else None
            k_pct = (k / bfp) if bfp > 0 else None
            bb_pct = (bb / bfp) if bfp > 0 else None

            return PitcherSeasonStats(
                innings_pitched=ip if ip else None,
                era=era,
                home_runs=hr if hr else None,
                hr_per_9=round(hr_per_9, 2) if hr_per_9 is not None else None,
                strikeouts=k if k else None,
                k_per_9=round(k_per_9, 2) if k_per_9 is not None else None,
                k_pct=round(k_pct, 3) if k_pct is not None else None,
                walks=bb if bb else None,
                bb_per_9=round(bb_per_9, 2) if bb_per_9 is not None else None,
                bb_pct=round(bb_pct, 3) if bb_pct is not None else None,
                ground_ball_pct=round(gbpct, 3) if gbpct is not None else None,
                hits=hits if hits else None,
                h_per_9=round(h_per_9, 2) if h_per_9 is not None else None,
                slg_against=round(slg, 3) if slg is not None else None,
                iso_against=round(iso, 3) if iso is not None else None,
            )
        except Exception as e:
            print(f"Error fetching pitcher stats for {pitcher_id}: {e}")
            return PitcherSeasonStats()

    def get_pitcher_detail(self, pitcher_id: str, date: str) -> Optional[PitcherDetail]:
        """Get detailed pitcher info including stats, splits, recent form."""
        try:
            pid = int(pitcher_id)
            games = self.get_schedule(date)
            game_ctx = None
            for g in games:
                for side, p in [('home', g.probable_pitchers and g.probable_pitchers.home),
                               ('away', g.probable_pitchers and g.probable_pitchers.away)]:
                    if p and p.id == pitcher_id:
                        team = g.home_team if side == 'home' else g.away_team
                        opp = g.away_team if side == 'home' else g.home_team
                        game_ctx = {
                            'game_id': g.id,
                            'game_time': g.start_time,
                            'team': team,
                            'opponent': opp,
                            'venue': g.venue,
                        }
                        break
                if game_ctx:
                    break

            if not game_ctx:
                team_id = self._get_player_team_id(pid)
                team = Team(id=str(team_id or ''), name='', abbreviation=self._get_team_abbrev(team_id))
                opp = Team(id='', name='', abbreviation='')
                game_ctx = {'game_id': '', 'game_time': '', 'team': team, 'opponent': opp, 'venue': None}

            person = statsapi.get('person', {'personId': pid})
            person_data = person.get('people', [{}])[0]
            name = person_data.get('fullName', person_data.get('firstName', '') + ' ' + person_data.get('lastName', ''))
            throws = person_data.get('pitchHand', {}).get('code', 'R')

            year = self._season_year_from_date(date)
            pteam = game_ctx["team"]
            season_stats = self._get_pitcher_season_stats(
                pid,
                year,
                team_abbrev=pteam.abbreviation,
                player_name=name,
                allow_name_team_fallback=True,
            )
            splits = self._get_pitcher_splits(pid)
            recent_form = self._get_pitcher_recent_form(pid)
            p_statcast = self._safe_pitcher_statcast_index(year).get(pitcher_id)
            py = self._prior_season_year(year)
            p_stats_prior = None
            p_year_lbl = None
            p_sc_prior = None
            if py is not None:
                pp = self._get_pitcher_season_stats(
                    pid, py, allow_name_team_fallback=False
                )
                if self._meaningful_pitcher_season(pp):
                    p_stats_prior = pp
                    p_year_lbl = py
                if py >= 2015:
                    p_sc_prior = self._safe_pitcher_statcast_index(py).get(pitcher_id)

            return PitcherDetail(
                pitcher_id=pitcher_id,
                pitcher_name=name,
                team=game_ctx['team'],
                opponent=game_ctx['opponent'],
                game_id=game_ctx['game_id'],
                game_time=game_ctx['game_time'],
                throws=throws,
                venue=game_ctx.get('venue'),
                is_probable_starter=bool(game_ctx.get('game_id')),
                season_stats=season_stats,
                prior_season_year=p_year_lbl,
                prior_season_stats=p_stats_prior,
                splits=splits,
                recent_form=recent_form,
                data_source="mlb-statsapi",
                statcast=p_statcast,
                prior_statcast=p_sc_prior,
            )
        except Exception as e:
            print(f"Error fetching pitcher detail for {pitcher_id}: {e}")
            return None

    def _get_pitcher_splits(self, pitcher_id: int) -> Optional[PitcherSplits]:
        """Fetch pitcher splits vs LHB and RHB. Uses vsBatterType if available."""
        try:
            # Try vsBatterType first (splits by batter handedness)
            stats = statsapi.player_stat_data(pitcher_id, group='pitching', type='vsBatterType')
            if not stats.get('stats'):
                return None
            splits_data = {}
            for sg in stats['stats']:
                stype = str(sg.get('type', {})).lower()
                if isinstance(sg.get('type'), dict):
                    stype = sg.get('type', {}).get('displayName', '')
                s = sg.get('stats', sg.get('stat', {}))
                slg = safe_float(s.get('slg'))
                avg = safe_float(s.get('avg'))
                iso = (slg - avg) if (slg and avg) else None
                ops = safe_float(s.get('ops'))
                hr = safe_int(s.get('homeRuns'))
                if 'left' in stype.lower():
                    splits_data['vs_lhb_hr'] = hr
                    splits_data['vs_lhb_iso'] = round(iso, 3) if iso else None
                    splits_data['vs_lhb_ops'] = round(ops, 3) if ops else None
                elif 'right' in stype.lower():
                    splits_data['vs_rhb_hr'] = hr
                    splits_data['vs_rhb_iso'] = round(iso, 3) if iso else None
                    splits_data['vs_rhb_ops'] = round(ops, 3) if ops else None
            if not splits_data:
                return None
            return PitcherSplits(**splits_data)
        except Exception:
            return None

    def _get_pitcher_recent_form(self, pitcher_id: int) -> Optional[PitcherRecentForm]:
        """Fetch last X games or last 30 days pitching stats."""
        try:
            stats = statsapi.player_stat_data(pitcher_id, group='pitching', type='lastXGames')
            if not stats.get('stats'):
                return None
            sg = stats['stats'][0]
            s = sg.get('stats', sg.get('stat', {}))
            ip = optional_float(s.get('inningsPitched')) or 0.0
            hr = safe_int(s.get('homeRuns'))
            k = safe_int(s.get('strikeOuts'))
            bb = safe_int(s.get('baseOnBalls'))
            era = era_from_pitching_stat_dict(s, ip)
            k_per_9 = (k * 9.0 / ip) if ip and ip > 0 else None
            bb_per_9 = (bb * 9.0 / ip) if ip and ip > 0 else None
            k_per_bb = (k / bb) if bb and bb > 0 else None
            return PitcherRecentForm(
                games=safe_int(s.get('gamesPlayed', 3)),
                innings_pitched=ip if ip > 0 else None,
                era=era,
                home_runs=hr,
                k_per_9=round(k_per_9, 2) if k_per_9 else None,
                bb_per_9=round(bb_per_9, 2) if bb_per_9 else None,
                k_per_bb=round(k_per_bb, 2) if k_per_bb else None,
            )
        except Exception as e:
            return None
