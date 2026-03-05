"""
Sample Data Provider

Returns realistic mock data for demo/preview purposes. Used when USE_SAMPLE_DATA=true.
All responses include _sampleData: true so the system can separate sample from real data.
"""

import os
from typing import Optional

from .base import StatsProvider
from ..models import (
    Game, Team, Venue, Pitcher, ProbablePitchers,
    HitterRow, HitterSeasonStats, HitterRecentStats, HitterSplitStats,
    PlayerDetail, PlayerInfo,
    PitcherRow, PitcherDetail, PitcherSeasonStats, PitcherSplits, PitcherRecentForm,
)


def _sample_team(team_id: str, name: str, abbrev: str) -> Team:
    return Team(id=team_id, name=name, abbreviation=abbrev)


def _sample_venue(venue_id: str, name: str, park_factor: Optional[float] = None) -> Venue:
    return Venue(id=venue_id, name=name, park_factor=park_factor)


# Sample games for 2025-07-15 (typical mid-season Tuesday)
SAMPLE_GAMES = [
    Game(
        id="202507151234",
        date="2025-07-15",
        start_time="2025-07-15T19:05:00Z",
        home_team=_sample_team("147", "New York Yankees", "NYY"),
        away_team=_sample_team("158", "Milwaukee Brewers", "MIL"),
        venue=_sample_venue("3313", "Yankee Stadium", 1.02),
        probable_pitchers=ProbablePitchers(
            home=Pitcher(id="622663", name="Carlos Rodón", throws="L"),
            away=Pitcher(id="594798", name="Freddy Peralta", throws="R")
        ),
        status="scheduled"
    ),
    Game(
        id="202507151235",
        date="2025-07-15",
        start_time="2025-07-15T19:10:00Z",
        home_team=_sample_team("119", "Los Angeles Dodgers", "LAD"),
        away_team=_sample_team("116", "Detroit Tigers", "DET"),
        venue=_sample_venue("22", "Dodger Stadium", 0.95),
        probable_pitchers=ProbablePitchers(
            home=Pitcher(id="605483", name="Walker Buehler", throws="R"),
            away=Pitcher(id="621111", name="Tarik Skubal", throws="L")
        ),
        status="scheduled"
    ),
    Game(
        id="202507151236",
        date="2025-07-15",
        start_time="2025-07-15T20:05:00Z",
        home_team=_sample_team("117", "Houston Astros", "HOU"),
        away_team=_sample_team("121", "New York Mets", "NYM"),
        venue=_sample_venue("2392", "Minute Maid Park", 1.06),
        probable_pitchers=ProbablePitchers(
            home=Pitcher(id="621002", name="Framber Valdez", throws="L"),
            away=Pitcher(id="596145", name="Kodai Senga", throws="R")
        ),
        status="scheduled"
    ),
]

# Sample hitters - mix of power hitters with realistic 2025-style stats
SAMPLE_HITTERS = [
    HitterRow(
        player_id="592450",
        player_name="Aaron Judge",
        team=_sample_team("147", "New York Yankees", "NYY"),
        opponent=_sample_team("158", "Milwaukee Brewers", "MIL"),
        game_id="202507151234",
        game_time="2025-07-15T19:05:00Z",
        bats="R",
        opposing_pitcher=Pitcher(id="594798", name="Freddy Peralta", throws="R"),
        season_stats=HitterSeasonStats(
            games_played=89, plate_appearances=385, at_bats=328, hits=102,
            home_runs=32, rbi=78, avg=0.311, obp=0.412, slg=0.658,
            iso=0.347, hr_per_pa=0.0831
        ),
        recent_stats=HitterRecentStats(
            games=12, days=14, plate_appearances=52, at_bats=44, hits=16,
            home_runs=5, avg=0.364, slg=0.682, iso=0.318, hr_per_pa=0.0962
        ),
        split_iso_vs_hand=0.312,
        venue_name="Yankee Stadium",
        venue_park_factor=1.02
    ),
    HitterRow(
        player_id="660271",
        player_name="Juan Soto",
        team=_sample_team("147", "New York Yankees", "NYY"),
        opponent=_sample_team("158", "Milwaukee Brewers", "MIL"),
        game_id="202507151234",
        game_time="2025-07-15T19:05:00Z",
        bats="L",
        opposing_pitcher=Pitcher(id="594798", name="Freddy Peralta", throws="R"),
        season_stats=HitterSeasonStats(
            games_played=92, plate_appearances=408, at_bats=342, hits=108,
            home_runs=28, rbi=72, avg=0.316, obp=0.424, slg=0.591,
            iso=0.275, hr_per_pa=0.0686
        ),
        recent_stats=HitterRecentStats(
            games=13, days=14, plate_appearances=58, at_bats=48, hits=18,
            home_runs=4, avg=0.375, slg=0.625, iso=0.250, hr_per_pa=0.0690
        ),
        split_iso_vs_hand=0.289,
        venue_name="Yankee Stadium",
        venue_park_factor=1.02
    ),
    HitterRow(
        player_id="660182",
        player_name="Shohei Ohtani",
        team=_sample_team("119", "Los Angeles Dodgers", "LAD"),
        opponent=_sample_team("116", "Detroit Tigers", "DET"),
        game_id="202507151235",
        game_time="2025-07-15T19:10:00Z",
        bats="L",
        opposing_pitcher=Pitcher(id="621111", name="Tarik Skubal", throws="L"),
        season_stats=HitterSeasonStats(
            games_played=91, plate_appearances=398, at_bats=345, hits=112,
            home_runs=35, rbi=88, avg=0.325, obp=0.412, slg=0.654,
            iso=0.329, hr_per_pa=0.0880
        ),
        recent_stats=HitterRecentStats(
            games=14, days=14, plate_appearances=62, at_bats=54, hits=20,
            home_runs=6, avg=0.370, slg=0.704, iso=0.334, hr_per_pa=0.0968
        ),
        split_iso_vs_hand=0.298,
        venue_name="Dodger Stadium",
        venue_park_factor=0.95
    ),
    HitterRow(
        player_id="605141",
        player_name="Mookie Betts",
        team=_sample_team("119", "Los Angeles Dodgers", "LAD"),
        opponent=_sample_team("116", "Detroit Tigers", "DET"),
        game_id="202507151235",
        game_time="2025-07-15T19:10:00Z",
        bats="R",
        opposing_pitcher=Pitcher(id="621111", name="Tarik Skubal", throws="L"),
        season_stats=HitterSeasonStats(
            games_played=88, plate_appearances=398, at_bats=348, hits=105,
            home_runs=24, rbi=68, avg=0.302, obp=0.398, slg=0.535,
            iso=0.233, hr_per_pa=0.0603
        ),
        recent_stats=HitterRecentStats(
            games=12, days=14, plate_appearances=55, at_bats=48, hits=14,
            home_runs=3, avg=0.292, slg=0.521, iso=0.229, hr_per_pa=0.0545
        ),
        split_iso_vs_hand=0.248,
        venue_name="Dodger Stadium",
        venue_park_factor=0.95
    ),
    HitterRow(
        player_id="547989",
        player_name="Yordan Alvarez",
        team=_sample_team("117", "Houston Astros", "HOU"),
        opponent=_sample_team("121", "New York Mets", "NYM"),
        game_id="202507151236",
        game_time="2025-07-15T20:05:00Z",
        bats="L",
        opposing_pitcher=Pitcher(id="596145", name="Kodai Senga", throws="R"),
        season_stats=HitterSeasonStats(
            games_played=85, plate_appearances=358, at_bats=312, hits=98,
            home_runs=30, rbi=82, avg=0.314, obp=0.402, slg=0.612,
            iso=0.298, hr_per_pa=0.0838
        ),
        recent_stats=HitterRecentStats(
            games=13, days=14, plate_appearances=56, at_bats=48, hits=17,
            home_runs=5, avg=0.354, slg=0.646, iso=0.292, hr_per_pa=0.0893
        ),
        split_iso_vs_hand=0.315,
        venue_name="Minute Maid Park",
        venue_park_factor=1.06
    ),
    HitterRow(
        player_id="642547",
        player_name="Pete Alonso",
        team=_sample_team("121", "New York Mets", "NYM"),
        opponent=_sample_team("117", "Houston Astros", "HOU"),
        game_id="202507151236",
        game_time="2025-07-15T20:05:00Z",
        bats="R",
        opposing_pitcher=Pitcher(id="621002", name="Framber Valdez", throws="L"),
        season_stats=HitterSeasonStats(
            games_played=90, plate_appearances=382, at_bats=328, hits=82,
            home_runs=28, rbi=72, avg=0.250, obp=0.342, slg=0.518,
            iso=0.268, hr_per_pa=0.0733
        ),
        recent_stats=HitterRecentStats(
            games=12, days=14, plate_appearances=51, at_bats=44, hits=12,
            home_runs=4, avg=0.273, slg=0.545, iso=0.272, hr_per_pa=0.0784
        ),
        split_iso_vs_hand=0.295,
        venue_name="Minute Maid Park",
        venue_park_factor=1.06
    ),
    # Add a few more for variety
    HitterRow(
        player_id="596146",
        player_name="William Contreras",
        team=_sample_team("158", "Milwaukee Brewers", "MIL"),
        opponent=_sample_team("147", "New York Yankees", "NYY"),
        game_id="202507151234",
        game_time="2025-07-15T19:05:00Z",
        bats="R",
        opposing_pitcher=Pitcher(id="622663", name="Carlos Rodón", throws="L"),
        season_stats=HitterSeasonStats(
            games_played=86, plate_appearances=342, at_bats=298, hits=88,
            home_runs=18, rbi=62, avg=0.295, obp=0.368, slg=0.490,
            iso=0.195, hr_per_pa=0.0526
        ),
        recent_stats=HitterRecentStats(
            games=11, days=14, plate_appearances=45, at_bats=39, hits=11,
            home_runs=2, avg=0.282, slg=0.462, iso=0.180, hr_per_pa=0.0444
        ),
        split_iso_vs_hand=0.212,
        venue_name="Yankee Stadium",
        venue_park_factor=1.02
    ),
    HitterRow(
        player_id="668678",
        player_name="Riley Greene",
        team=_sample_team("116", "Detroit Tigers", "DET"),
        opponent=_sample_team("119", "Los Angeles Dodgers", "LAD"),
        game_id="202507151235",
        game_time="2025-07-15T19:10:00Z",
        bats="L",
        opposing_pitcher=Pitcher(id="605483", name="Walker Buehler", throws="R"),
        season_stats=HitterSeasonStats(
            games_played=82, plate_appearances=348, at_bats=298, hits=78,
            home_runs=22, rbi=58, avg=0.262, obp=0.348, slg=0.497,
            iso=0.235, hr_per_pa=0.0632
        ),
        recent_stats=HitterRecentStats(
            games=12, days=14, plate_appearances=52, at_bats=45, hits=14,
            home_runs=3, avg=0.311, slg=0.533, iso=0.222, hr_per_pa=0.0577
        ),
        split_iso_vs_hand=0.258,
        venue_name="Dodger Stadium",
        venue_park_factor=0.95
    ),
]

# Player ID -> PlayerDetail for sample player pages
SAMPLE_PLAYER_DETAILS = {
    "592450": PlayerDetail(
        player=PlayerInfo(
            id="592450",
            name="Aaron Judge",
            first_name="Aaron",
            last_name="Judge",
            team=_sample_team("147", "New York Yankees", "NYY"),
            position="RF",
            bats="R",
            throws="R"
        ),
        game_id="202507151234",
        opponent=Team(id="158", name="Milwaukee Brewers", abbreviation="MIL"),
        game_time="2025-07-15T19:05:00Z",
        venue=Venue(id="3313", name="Yankee Stadium", park_factor=1.02),
        opposing_pitcher=Pitcher(id="594798", name="Freddy Peralta", throws="R"),
        season_stats=HitterSeasonStats(
            games_played=89, plate_appearances=385, at_bats=328, hits=102,
            home_runs=32, rbi=78, avg=0.311, obp=0.412, slg=0.658,
            iso=0.347, hr_per_pa=0.0831
        ),
        recent_stats=HitterRecentStats(
            games=12, days=14, plate_appearances=52, at_bats=44, hits=16,
            home_runs=5, avg=0.364, slg=0.682, iso=0.318, hr_per_pa=0.0962
        ),
        splits=HitterSplitStats(
            vs_left_pa=125, vs_left_avg=0.304, vs_left_slg=0.640, vs_left_iso=0.336, vs_left_hr=12,
            vs_right_pa=260, vs_right_avg=0.315, vs_right_slg=0.667, vs_right_iso=0.352, vs_right_hr=20
        )
    ),
    "660271": PlayerDetail(
        player=PlayerInfo(
            id="660271",
            name="Juan Soto",
            first_name="Juan",
            last_name="Soto",
            team=_sample_team("147", "New York Yankees", "NYY"),
            position="RF",
            bats="L",
            throws="L"
        ),
        game_id="202507151234",
        opponent=Team(id="158", name="Milwaukee Brewers", abbreviation="MIL"),
        game_time="2025-07-15T19:05:00Z",
        venue=Venue(id="3313", name="Yankee Stadium", park_factor=1.02),
        opposing_pitcher=Pitcher(id="594798", name="Freddy Peralta", throws="R"),
        season_stats=HitterSeasonStats(
            games_played=92, plate_appearances=408, at_bats=342, hits=108,
            home_runs=28, rbi=72, avg=0.316, obp=0.424, slg=0.591,
            iso=0.275, hr_per_pa=0.0686
        ),
        recent_stats=HitterRecentStats(
            games=13, days=14, plate_appearances=58, at_bats=48, hits=18,
            home_runs=4, avg=0.375, slg=0.625, iso=0.250, hr_per_pa=0.0690
        ),
        splits=HitterSplitStats(
            vs_left_pa=142, vs_left_avg=0.324, vs_left_slg=0.598, vs_left_iso=0.274, vs_left_hr=10,
            vs_right_pa=266, vs_right_avg=0.311, vs_right_slg=0.586, vs_right_iso=0.275, vs_right_hr=18
        )
    ),
    "660182": PlayerDetail(
        player=PlayerInfo(
            id="660182",
            name="Shohei Ohtani",
            first_name="Shohei",
            last_name="Ohtani",
            team=_sample_team("119", "Los Angeles Dodgers", "LAD"),
            position="DH",
            bats="L",
            throws="R"
        ),
        game_id="202507151235",
        opponent=Team(id="116", name="Detroit Tigers", abbreviation="DET"),
        game_time="2025-07-15T19:10:00Z",
        venue=Venue(id="22", name="Dodger Stadium", park_factor=0.95),
        opposing_pitcher=Pitcher(id="621111", name="Tarik Skubal", throws="L"),
        season_stats=HitterSeasonStats(
            games_played=91, plate_appearances=398, at_bats=345, hits=112,
            home_runs=35, rbi=88, avg=0.325, obp=0.412, slg=0.654,
            iso=0.329, hr_per_pa=0.0880
        ),
        recent_stats=HitterRecentStats(
            games=14, days=14, plate_appearances=62, at_bats=54, hits=20,
            home_runs=6, avg=0.370, slg=0.704, iso=0.334, hr_per_pa=0.0968
        ),
        splits=HitterSplitStats(
            vs_left_pa=98, vs_left_avg=0.306, vs_left_slg=0.612, vs_left_iso=0.306, vs_left_hr=8,
            vs_right_pa=300, vs_right_avg=0.330, vs_right_slg=0.667, vs_right_iso=0.337, vs_right_hr=27
        )
    ),
    "547989": PlayerDetail(
        player=PlayerInfo(
            id="547989",
            name="Yordan Alvarez",
            first_name="Yordan",
            last_name="Alvarez",
            team=_sample_team("117", "Houston Astros", "HOU"),
            position="DH",
            bats="L",
            throws="R"
        ),
        game_id="202507151236",
        opponent=Team(id="121", name="New York Mets", abbreviation="NYM"),
        game_time="2025-07-15T20:05:00Z",
        venue=Venue(id="2392", name="Minute Maid Park", park_factor=1.06),
        opposing_pitcher=Pitcher(id="596145", name="Kodai Senga", throws="R"),
        season_stats=HitterSeasonStats(
            games_played=85, plate_appearances=358, at_bats=312, hits=98,
            home_runs=30, rbi=82, avg=0.314, obp=0.402, slg=0.612,
            iso=0.298, hr_per_pa=0.0838
        ),
        recent_stats=HitterRecentStats(
            games=13, days=14, plate_appearances=56, at_bats=48, hits=17,
            home_runs=5, avg=0.354, slg=0.646, iso=0.292, hr_per_pa=0.0893
        ),
        splits=HitterSplitStats(
            vs_left_pa=95, vs_left_avg=0.295, vs_left_slg=0.578, vs_left_iso=0.283, vs_left_hr=7,
            vs_right_pa=263, vs_right_avg=0.321, vs_right_slg=0.624, vs_right_iso=0.303, vs_right_hr=23
        )
    ),
    "642547": PlayerDetail(
        player=PlayerInfo(
            id="642547",
            name="Pete Alonso",
            first_name="Pete",
            last_name="Alonso",
            team=_sample_team("121", "New York Mets", "NYM"),
            position="1B",
            bats="R",
            throws="R"
        ),
        game_id="202507151236",
        opponent=Team(id="117", name="Houston Astros", abbreviation="HOU"),
        game_time="2025-07-15T20:05:00Z",
        venue=Venue(id="2392", name="Minute Maid Park", park_factor=1.06),
        opposing_pitcher=Pitcher(id="621002", name="Framber Valdez", throws="L"),
        season_stats=HitterSeasonStats(
            games_played=90, plate_appearances=382, at_bats=328, hits=82,
            home_runs=28, rbi=72, avg=0.250, obp=0.342, slg=0.518,
            iso=0.268, hr_per_pa=0.0733
        ),
        recent_stats=HitterRecentStats(
            games=12, days=14, plate_appearances=51, at_bats=44, hits=12,
            home_runs=4, avg=0.273, slg=0.545, iso=0.272, hr_per_pa=0.0784
        ),
        splits=HitterSplitStats(
            vs_left_pa=128, vs_left_avg=0.266, vs_left_slg=0.547, vs_left_iso=0.281, vs_left_hr=10,
            vs_right_pa=254, vs_right_avg=0.242, vs_right_slg=0.502, vs_right_iso=0.260, vs_right_hr=18
        )
    ),
    "596146": PlayerDetail(
        player=PlayerInfo(
            id="596146",
            name="William Contreras",
            first_name="William",
            last_name="Contreras",
            team=_sample_team("158", "Milwaukee Brewers", "MIL"),
            position="C",
            bats="R",
            throws="R"
        ),
        game_id="202507151234",
        opponent=Team(id="147", name="New York Yankees", abbreviation="NYY"),
        game_time="2025-07-15T19:05:00Z",
        venue=Venue(id="3313", name="Yankee Stadium", park_factor=1.02),
        opposing_pitcher=Pitcher(id="622663", name="Carlos Rodón", throws="L"),
        season_stats=HitterSeasonStats(
            games_played=86, plate_appearances=342, at_bats=298, hits=88,
            home_runs=18, rbi=62, avg=0.295, obp=0.368, slg=0.490,
            iso=0.195, hr_per_pa=0.0526
        ),
        recent_stats=HitterRecentStats(
            games=11, days=14, plate_appearances=45, at_bats=39, hits=11,
            home_runs=2, avg=0.282, slg=0.462, iso=0.180, hr_per_pa=0.0444
        ),
        splits=HitterSplitStats(
            vs_left_pa=102, vs_left_avg=0.309, vs_left_slg=0.520, vs_left_iso=0.211, vs_left_hr=6,
            vs_right_pa=240, vs_right_avg=0.288, vs_right_slg=0.475, vs_right_iso=0.187, vs_right_hr=12
        )
    ),
    "605141": PlayerDetail(
        player=PlayerInfo(
            id="605141",
            name="Mookie Betts",
            first_name="Mookie",
            last_name="Betts",
            team=_sample_team("119", "Los Angeles Dodgers", "LAD"),
            position="SS",
            bats="R",
            throws="R"
        ),
        game_id="202507151235",
        opponent=Team(id="116", name="Detroit Tigers", abbreviation="DET"),
        game_time="2025-07-15T19:10:00Z",
        venue=Venue(id="22", name="Dodger Stadium", park_factor=0.95),
        opposing_pitcher=Pitcher(id="621111", name="Tarik Skubal", throws="L"),
        season_stats=HitterSeasonStats(
            games_played=88, plate_appearances=398, at_bats=348, hits=105,
            home_runs=24, rbi=68, avg=0.302, obp=0.398, slg=0.535,
            iso=0.233, hr_per_pa=0.0603
        ),
        recent_stats=HitterRecentStats(
            games=12, days=14, plate_appearances=55, at_bats=48, hits=14,
            home_runs=3, avg=0.292, slg=0.521, iso=0.229, hr_per_pa=0.0545
        ),
        splits=HitterSplitStats(
            vs_left_pa=118, vs_left_avg=0.322, vs_left_slg=0.559, vs_left_iso=0.237, vs_left_hr=8,
            vs_right_pa=230, vs_right_avg=0.291, vs_right_slg=0.522, vs_right_iso=0.231, vs_right_hr=16
        )
    ),
    "668678": PlayerDetail(
        player=PlayerInfo(
            id="668678",
            name="Riley Greene",
            first_name="Riley",
            last_name="Greene",
            team=_sample_team("116", "Detroit Tigers", "DET"),
            position="CF",
            bats="L",
            throws="L"
        ),
        game_id="202507151235",
        opponent=Team(id="119", name="Los Angeles Dodgers", abbreviation="LAD"),
        game_time="2025-07-15T19:10:00Z",
        venue=Venue(id="22", name="Dodger Stadium", park_factor=0.95),
        opposing_pitcher=Pitcher(id="605483", name="Walker Buehler", throws="R"),
        season_stats=HitterSeasonStats(
            games_played=82, plate_appearances=348, at_bats=298, hits=78,
            home_runs=22, rbi=58, avg=0.262, obp=0.348, slg=0.497,
            iso=0.235, hr_per_pa=0.0632
        ),
        recent_stats=HitterRecentStats(
            games=12, days=14, plate_appearances=52, at_bats=45, hits=14,
            home_runs=3, avg=0.311, slg=0.533, iso=0.222, hr_per_pa=0.0577
        ),
        splits=HitterSplitStats(
            vs_left_pa=95, vs_left_avg=0.253, vs_left_slg=0.474, vs_left_iso=0.221, vs_left_hr=5,
            vs_right_pa=203, vs_right_avg=0.266, vs_right_slg=0.507, vs_right_iso=0.241, vs_right_hr=17
        )
    ),
}


class SampleDataProvider(StatsProvider):
    """
    Provider that returns realistic sample data for demo purposes.
    All data is marked with _sampleData: true so it can be separated from real data.
    """

    def is_available(self) -> bool:
        return True

    def get_schedule(self, date: str) -> list[Game]:
        # For any date, return our sample games but adjust the date to match the request
        games = []
        for g in SAMPLE_GAMES:
            games.append(Game(
                id=g.id,
                date=date,
                start_time=g.start_time.replace("2025-07-15", date[:10]),
                home_team=g.home_team,
                away_team=g.away_team,
                venue=g.venue,
                probable_pitchers=g.probable_pitchers,
                status=g.status
            ))
        return games

    def get_hitters_for_games(self, date: str, game_ids: list[str]) -> list[HitterRow]:
        if not game_ids:
            game_ids = [g.id for g in SAMPLE_GAMES]
        # Filter hitters by requested game_ids
        hitters = [
            self._update_hitter_date(h, date)
            for h in SAMPLE_HITTERS
            if h.game_id in game_ids
        ]
        return hitters if hitters else list(SAMPLE_HITTERS)  # Fallback to all if no match

    def _update_hitter_date(self, h: HitterRow, date: str) -> HitterRow:
        return HitterRow(
            player_id=h.player_id,
            player_name=h.player_name,
            team=h.team,
            opponent=h.opponent,
            game_id=h.game_id,
            game_time=h.game_time.replace("2025-07-15", date[:10]),
            bats=h.bats,
            opposing_pitcher=h.opposing_pitcher,
            season_stats=h.season_stats,
            recent_stats=h.recent_stats,
            split_iso_vs_hand=h.split_iso_vs_hand,
            venue_name=h.venue_name,
            venue_park_factor=h.venue_park_factor
        )

    def get_player_detail(self, player_id: str, date: str) -> Optional[PlayerDetail]:
        detail = SAMPLE_PLAYER_DETAILS.get(player_id)
        if detail:
            return PlayerDetail(
                player=detail.player,
                game_id=detail.game_id,
                opponent=detail.opponent,
                game_time=detail.game_time,
                venue=detail.venue,
                opposing_pitcher=detail.opposing_pitcher,
                season_stats=detail.season_stats,
                recent_stats=detail.recent_stats,
                splits=detail.splits
            )
        return None

    def get_pitchers(self, date: str, game_ids: Optional[list[str]] = None) -> list[PitcherRow]:
        pitchers = SAMPLE_PITCHERS
        if game_ids:
            pitchers = [p for p in pitchers if p.game_id in game_ids]
        return pitchers if pitchers else list(SAMPLE_PITCHERS)

    def get_pitcher_detail(self, pitcher_id: str, date: str) -> Optional[PitcherDetail]:
        return SAMPLE_PITCHER_DETAILS.get(pitcher_id)


# Sample pitchers (probable starters from SAMPLE_GAMES) with attackability-relevant stats
SAMPLE_PITCHERS = [
    PitcherRow(
        pitcher_id="622663",
        pitcher_name="Carlos Rodón",
        team=_sample_team("147", "New York Yankees", "NYY"),
        opponent=_sample_team("158", "Milwaukee Brewers", "MIL"),
        game_id="202507151234",
        game_time="2025-07-15T19:05:00Z",
        throws="L",
        is_probable_starter=True,
        season_stats=PitcherSeasonStats(
            innings_pitched=95.1, era=4.15, home_runs=14,
            hr_per_9=1.32, strikeouts=98, k_per_9=9.26, k_pct=0.242,
            walks=32, bb_per_9=3.03, bb_pct=0.079,
            ground_ball_pct=0.38, hits=88, h_per_9=8.32,
            slg_against=0.428, iso_against=0.185
        ),
        data_source="sample",
    ),
    PitcherRow(
        pitcher_id="594798",
        pitcher_name="Freddy Peralta",
        team=_sample_team("158", "Milwaukee Brewers", "MIL"),
        opponent=_sample_team("147", "New York Yankees", "NYY"),
        game_id="202507151234",
        game_time="2025-07-15T19:05:00Z",
        throws="R",
        is_probable_starter=True,
        season_stats=PitcherSeasonStats(
            innings_pitched=102.0, era=3.53, home_runs=11,
            hr_per_9=0.97, strikeouts=118, k_per_9=10.41, k_pct=0.282,
            walks=28, bb_per_9=2.47, bb_pct=0.067,
            ground_ball_pct=0.42, hits=82, h_per_9=7.24,
            slg_against=0.385, iso_against=0.162
        ),
        data_source="sample",
    ),
    PitcherRow(
        pitcher_id="605483",
        pitcher_name="Walker Buehler",
        team=_sample_team("119", "Los Angeles Dodgers", "LAD"),
        opponent=_sample_team("116", "Detroit Tigers", "DET"),
        game_id="202507151235",
        game_time="2025-07-15T19:10:00Z",
        throws="R",
        is_probable_starter=True,
        season_stats=PitcherSeasonStats(
            innings_pitched=88.0, era=3.58, home_runs=9,
            hr_per_9=0.92, strikeouts=94, k_per_9=9.61, k_pct=0.254,
            walks=22, bb_per_9=2.25, bb_pct=0.059,
            ground_ball_pct=0.45, hits=78, h_per_9=7.98,
            slg_against=0.372, iso_against=0.148
        ),
        data_source="sample",
    ),
    PitcherRow(
        pitcher_id="621111",
        pitcher_name="Tarik Skubal",
        team=_sample_team("116", "Detroit Tigers", "DET"),
        opponent=_sample_team("119", "Los Angeles Dodgers", "LAD"),
        game_id="202507151235",
        game_time="2025-07-15T19:10:00Z",
        throws="L",
        is_probable_starter=True,
        season_stats=PitcherSeasonStats(
            innings_pitched=108.2, era=2.82, home_runs=8,
            hr_per_9=0.66, strikeouts=125, k_per_9=10.38, k_pct=0.298,
            walks=24, bb_per_9=1.99, bb_pct=0.057,
            ground_ball_pct=0.48, hits=85, h_per_9=7.06,
            slg_against=0.342, iso_against=0.132
        ),
        data_source="sample",
    ),
    PitcherRow(
        pitcher_id="621002",
        pitcher_name="Framber Valdez",
        team=_sample_team("117", "Houston Astros", "HOU"),
        opponent=_sample_team("121", "New York Mets", "NYM"),
        game_id="202507151236",
        game_time="2025-07-15T20:05:00Z",
        throws="L",
        is_probable_starter=True,
        season_stats=PitcherSeasonStats(
            innings_pitched=98.0, era=4.22, home_runs=16,
            hr_per_9=1.47, strikeouts=86, k_per_9=7.90, k_pct=0.208,
            walks=38, bb_per_9=3.49, bb_pct=0.094,
            ground_ball_pct=0.58, hits=96, h_per_9=8.82,
            slg_against=0.445, iso_against=0.198
        ),
        data_source="sample",
    ),
    PitcherRow(
        pitcher_id="596145",
        pitcher_name="Kodai Senga",
        team=_sample_team("121", "New York Mets", "NYM"),
        opponent=_sample_team("117", "Houston Astros", "HOU"),
        game_id="202507151236",
        game_time="2025-07-15T20:05:00Z",
        throws="R",
        is_probable_starter=True,
        season_stats=PitcherSeasonStats(
            innings_pitched=91.0, era=3.56, home_runs=12,
            hr_per_9=1.19, strikeouts=105, k_per_9=10.38, k_pct=0.268,
            walks=35, bb_per_9=3.46, bb_pct=0.089,
            ground_ball_pct=0.41, hits=79, h_per_9=7.81,
            slg_against=0.401, iso_against=0.175
        ),
        data_source="sample",
    ),
]

SAMPLE_PITCHER_DETAILS = {
    "622663": PitcherDetail(
        pitcher_id="622663",
        pitcher_name="Carlos Rodón",
        team=_sample_team("147", "New York Yankees", "NYY"),
        opponent=_sample_team("158", "Milwaukee Brewers", "MIL"),
        game_id="202507151234",
        game_time="2025-07-15T19:05:00Z",
        throws="L",
        venue=_sample_venue("3313", "Yankee Stadium", 1.02),
        is_probable_starter=True,
        season_stats=PitcherSeasonStats(
            innings_pitched=95.1, era=4.15, home_runs=14,
            hr_per_9=1.32, strikeouts=98, k_per_9=9.26, k_pct=0.242,
            walks=32, bb_per_9=3.03, bb_pct=0.079,
            ground_ball_pct=0.38, hits=88, h_per_9=8.32,
            slg_against=0.428, iso_against=0.185
        ),
        splits=PitcherSplits(
            vs_lhb_hr=8, vs_lhb_iso=0.195, vs_lhb_ops=0.812,
            vs_rhb_hr=6, vs_rhb_iso=0.178, vs_rhb_ops=0.745
        ),
        recent_form=PitcherRecentForm(
            games=3, innings_pitched=17.2, era=4.67, home_runs=3,
            k_per_9=9.95, bb_per_9=3.63, k_per_bb=2.74
        ),
        data_source="sample",
    ),
    "594798": PitcherDetail(
        pitcher_id="594798",
        pitcher_name="Freddy Peralta",
        team=_sample_team("158", "Milwaukee Brewers", "MIL"),
        opponent=_sample_team("147", "New York Yankees", "NYY"),
        game_id="202507151234",
        game_time="2025-07-15T19:05:00Z",
        throws="R",
        venue=_sample_venue("3313", "Yankee Stadium", 1.02),
        is_probable_starter=True,
        season_stats=PitcherSeasonStats(
            innings_pitched=102.0, era=3.53, home_runs=11,
            hr_per_9=0.97, strikeouts=118, k_per_9=10.41, k_pct=0.282,
            walks=28, bb_per_9=2.47, bb_pct=0.067,
            ground_ball_pct=0.42, hits=82, h_per_9=7.24,
            slg_against=0.385, iso_against=0.162
        ),
        splits=PitcherSplits(
            vs_lhb_hr=6, vs_lhb_iso=0.168, vs_lhb_ops=0.722,
            vs_rhb_hr=5, vs_rhb_iso=0.158, vs_rhb_ops=0.698
        ),
        recent_form=PitcherRecentForm(
            games=3, innings_pitched=19.0, era=2.84, home_runs=2,
            k_per_9=11.37, bb_per_9=1.89, k_per_bb=6.0
        ),
        data_source="sample",
    ),
    "621002": PitcherDetail(
        pitcher_id="621002",
        pitcher_name="Framber Valdez",
        team=_sample_team("117", "Houston Astros", "HOU"),
        opponent=_sample_team("121", "New York Mets", "NYM"),
        game_id="202507151236",
        game_time="2025-07-15T20:05:00Z",
        throws="L",
        venue=_sample_venue("2392", "Minute Maid Park", 1.06),
        is_probable_starter=True,
        season_stats=PitcherSeasonStats(
            innings_pitched=98.0, era=4.22, home_runs=16,
            hr_per_9=1.47, strikeouts=86, k_per_9=7.90, k_pct=0.208,
            walks=38, bb_per_9=3.49, bb_pct=0.094,
            ground_ball_pct=0.58, hits=96, h_per_9=8.82,
            slg_against=0.445, iso_against=0.198
        ),
        splits=PitcherSplits(
            vs_lhb_hr=6, vs_lhb_iso=0.182, vs_lhb_ops=0.758,
            vs_rhb_hr=10, vs_rhb_iso=0.208, vs_rhb_ops=0.825
        ),
        recent_form=PitcherRecentForm(
            games=3, innings_pitched=16.1, era=5.59, home_runs=4,
            k_per_9=7.53, bb_per_9=4.48, k_per_bb=1.68
        ),
        data_source="sample",
    ),
}


def is_sample_data_mode() -> bool:
    """Check if the stats service is configured to use sample data."""
    return os.environ.get("USE_SAMPLE_DATA", "").lower() in ("true", "1", "yes")
