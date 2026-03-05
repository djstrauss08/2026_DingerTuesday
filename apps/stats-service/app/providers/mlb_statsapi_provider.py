import statsapi
from typing import Optional
from datetime import datetime, timedelta
from concurrent.futures import ThreadPoolExecutor, as_completed
from .base import StatsProvider
from ..models import (
    Game, Team, Venue, Pitcher, ProbablePitchers,
    HitterRow, HitterSeasonStats, HitterRecentStats, HitterSplitStats,
    PlayerDetail, PlayerInfo,
    PitcherRow, PitcherDetail, PitcherSeasonStats, PitcherSplits, PitcherRecentForm,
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


class MlbStatsApiProvider(StatsProvider):
    """Provider using python-mlb-statsapi library"""
    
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
                    home_pitcher = None
                    away_pitcher = None
                    
                    if game_data.get('home_probable_pitcher'):
                        home_pitcher = Pitcher(
                            id=str(game_data.get('home_pitcher_id', '')),
                            name=game_data.get('home_probable_pitcher', ''),
                            throws=self._get_pitcher_throws(game_data.get('home_pitcher_id'))
                        )
                    
                    if game_data.get('away_probable_pitcher'):
                        away_pitcher = Pitcher(
                            id=str(game_data.get('away_pitcher_id', '')),
                            name=game_data.get('away_probable_pitcher', ''),
                            throws=self._get_pitcher_throws(game_data.get('away_pitcher_id'))
                        )
                    
                    probable_pitchers = ProbablePitchers(home=home_pitcher, away=away_pitcher)
                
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
    
    def get_hitters_for_games(self, date: str, game_ids: list[str]) -> list[HitterRow]:
        hitters = []
        with ThreadPoolExecutor(max_workers=4) as executor:
            futures = {executor.submit(self._get_hitters_for_game, date, gid): gid for gid in game_ids}
            for future in as_completed(futures):
                try:
                    game_hitters = future.result()
                    hitters.extend(game_hitters)
                except Exception as e:
                    print(f"Error fetching hitters for game {futures[future]}: {e}")
        return hitters
    
    def _get_hitters_for_game(self, date: str, game_id: str) -> list[HitterRow]:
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
            
            home_pitcher = None
            if game_data.get('home_pitcher_id'):
                home_pitcher = Pitcher(
                    id=str(game_data.get('home_pitcher_id', '')),
                    name=game_data.get('home_probable_pitcher', ''),
                    throws=self._get_pitcher_throws(game_data.get('home_pitcher_id'))
                )
            
            away_pitcher = None
            if game_data.get('away_pitcher_id'):
                away_pitcher = Pitcher(
                    id=str(game_data.get('away_pitcher_id', '')),
                    name=game_data.get('away_probable_pitcher', ''),
                    throws=self._get_pitcher_throws(game_data.get('away_pitcher_id'))
                )
            
            home_roster = self._get_team_roster_hitters(game_data.get('home_id'))
            away_roster = self._get_team_roster_hitters(game_data.get('away_id'))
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
                        self._create_hitter_row, pd, t, o, game_id, game_time, vn, opp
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
    
    def _get_team_roster_hitters(self, team_id: int) -> list[dict]:
        try:
            roster_data = statsapi.get('team_roster', {'teamId': team_id, 'rosterType': 'active'})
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
        self, player_data: dict, team: Team, opponent: Team,
        game_id: str, game_time: str, venue_name: str,
        opposing_pitcher: Optional[Pitcher]
    ) -> Optional[HitterRow]:
        try:
            player_id = player_data.get('id')
            if not player_id:
                return None
            
            player_info = self._get_player_info(player_id)
            if not player_info:
                return None
            
            season_stats = self._get_player_season_stats(player_id)
            recent_stats = self._get_player_recent_stats(player_id)
            
            split_iso = None
            if opposing_pitcher and opposing_pitcher.throws:
                splits = self._get_player_splits(player_id)
                if opposing_pitcher.throws == 'L' and splits.get('vs_left_iso'):
                    split_iso = splits['vs_left_iso']
                elif opposing_pitcher.throws == 'R' and splits.get('vs_right_iso'):
                    split_iso = splits['vs_right_iso']
            
            return HitterRow(
                player_id=str(player_id),
                player_name=player_info.get('name', ''),
                team=team,
                opponent=opponent,
                game_id=game_id,
                game_time=game_time,
                bats=player_info.get('bats', 'R'),
                opposing_pitcher=opposing_pitcher,
                season_stats=season_stats,
                recent_stats=recent_stats,
                split_iso_vs_hand=split_iso,
                venue_name=venue_name,
                venue_park_factor=None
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
    
    def _get_player_season_stats(self, player_id: int) -> HitterSeasonStats:
        try:
            stats = statsapi.player_stat_data(player_id, group='hitting', type='season')
            
            if not stats.get('stats'):
                return HitterSeasonStats()
            
            stat_data = stats['stats'][0].get('stats', {})
            
            pa = safe_int(stat_data.get('plateAppearances'))
            hr = safe_int(stat_data.get('homeRuns'))
            avg = safe_float(stat_data.get('avg'))
            slg = safe_float(stat_data.get('slg'))
            
            iso = slg - avg if slg and avg else 0.0
            hr_per_pa = hr / pa if pa > 0 else 0.0
            
            return HitterSeasonStats(
                games_played=safe_int(stat_data.get('gamesPlayed')),
                plate_appearances=pa,
                at_bats=safe_int(stat_data.get('atBats')),
                hits=safe_int(stat_data.get('hits')),
                home_runs=hr,
                rbi=safe_int(stat_data.get('rbi')),
                avg=avg,
                obp=safe_float(stat_data.get('obp')),
                slg=slg,
                iso=round(iso, 3),
                hr_per_pa=round(hr_per_pa, 4)
            )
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
        try:
            data = statsapi.get('person', {'personId': pitcher_id})
            person = data.get('people', [{}])[0]
            return person.get('pitchHand', {}).get('code', 'R')
        except Exception:
            return 'R'
    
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
            player_info = self._get_player_info(pid)
            
            if not player_info:
                return None
            
            season_stats = self._get_player_season_stats(pid)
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
                recent_stats=recent_stats,
                splits=splits,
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
            
            opposing_pitcher = None
            if opposing_pitcher_id:
                opposing_pitcher = Pitcher(
                    id=str(opposing_pitcher_id),
                    name=opposing_pitcher_name or '',
                    throws=self._get_pitcher_throws(opposing_pitcher_id)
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
            games = self.get_schedule(date)
            if game_ids:
                games = [g for g in games if g.id in game_ids]
            pitchers = []
            for game in games:
                if game.probable_pitchers:
                    if game.probable_pitchers.home:
                        p = game.probable_pitchers.home
                        opp = game.away_team
                        team = game.home_team
                        pitchers.append(self._build_pitcher_row(
                            p.id, p.name, team, opp, game.id, game.start_time,
                            p.throws, True
                        ))
                    if game.probable_pitchers.away:
                        p = game.probable_pitchers.away
                        opp = game.home_team
                        team = game.away_team
                        pitchers.append(self._build_pitcher_row(
                            p.id, p.name, team, opp, game.id, game.start_time,
                            p.throws, True
                        ))
            return [r for r in pitchers if r is not None]
        except Exception as e:
            print(f"Error fetching pitchers for {date}: {e}")
            return []

    def _build_pitcher_row(
        self, pitcher_id: str, name: str, team: Team, opponent: Team,
        game_id: str, game_time: str, throws: str, is_probable: bool
    ) -> Optional[PitcherRow]:
        try:
            pid = int(pitcher_id)
            stats = self._get_pitcher_season_stats(pid)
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
                data_source="mlb-statsapi"
            )
        except Exception as e:
            print(f"Error building pitcher row for {pitcher_id}: {e}")
            return None

    def _get_pitcher_season_stats(self, pitcher_id: int) -> PitcherSeasonStats:
        """Fetch pitching season stats from MLB Stats API."""
        try:
            stats = statsapi.player_stat_data(pitcher_id, group='pitching', type='season')
            if not stats.get('stats'):
                return PitcherSeasonStats()

            # Find pitching season stat group (stats is list of {type, group, stats})
            stat_data = {}
            for sg in stats['stats']:
                if 'pitching' in str(sg.get('group', '')).lower():
                    stat_data = sg.get('stats', sg.get('stat', {}))
                    break
            if not stat_data:
                stat_data = stats['stats'][0].get('stats', stats['stats'][0].get('stat', {}))
            ip = safe_float(stat_data.get('inningsPitched'))
            hr = safe_int(stat_data.get('homeRuns'))
            k = safe_int(stat_data.get('strikeOuts'))
            bb = safe_int(stat_data.get('baseOnBalls'))
            bfp = safe_int(stat_data.get('battersFaced')) or 1
            hits = safe_int(stat_data.get('hits'))
            era = safe_float(stat_data.get('earnedRunAvg'))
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

            season_stats = self._get_pitcher_season_stats(pid)
            splits = self._get_pitcher_splits(pid)
            recent_form = self._get_pitcher_recent_form(pid)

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
                splits=splits,
                recent_form=recent_form,
                data_source="mlb-statsapi"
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
            ip = safe_float(s.get('inningsPitched'))
            hr = safe_int(s.get('homeRuns'))
            k = safe_int(s.get('strikeOuts'))
            bb = safe_int(s.get('baseOnBalls'))
            er = safe_int(s.get('earnedRuns'))
            era = (er * 9.0 / ip) if ip and ip > 0 else None
            k_per_9 = (k * 9.0 / ip) if ip and ip > 0 else None
            bb_per_9 = (bb * 9.0 / ip) if ip and ip > 0 else None
            k_per_bb = (k / bb) if bb and bb > 0 else None
            return PitcherRecentForm(
                games=safe_int(s.get('gamesPlayed', 3)),
                innings_pitched=ip,
                era=round(era, 2) if era else None,
                home_runs=hr,
                k_per_9=round(k_per_9, 2) if k_per_9 else None,
                bb_per_9=round(bb_per_9, 2) if bb_per_9 else None,
                k_per_bb=round(k_per_bb, 2) if k_per_bb else None,
            )
        except Exception as e:
            return None
