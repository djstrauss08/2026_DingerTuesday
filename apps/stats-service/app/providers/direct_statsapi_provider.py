"""
Direct MLB Stats API Provider (Fallback)

This provider directly calls the MLB Stats API endpoints without using
the python-mlb-statsapi library. Use this as a fallback when the library
is unavailable or when specific endpoints are needed.

TODO: Implement full fallback support
- GET https://statsapi.mlb.com/api/v1/schedule
- GET https://statsapi.mlb.com/api/v1/people/{personId}
- GET https://statsapi.mlb.com/api/v1/teams/{teamId}/roster
- GET https://statsapi.mlb.com/api/v1/people/{personId}/stats
"""

import httpx
from typing import Optional
from .base import StatsProvider
from ..models import Game, HitterRow, PlayerDetail, PitcherRow, PitcherDetail


class DirectStatsApiProvider(StatsProvider):
    """
    Fallback provider that directly calls MLB Stats API endpoints.
    
    Base URL: https://statsapi.mlb.com/api/v1
    
    This is a stub implementation. Full implementation would:
    1. Use httpx to make async requests
    2. Parse MLB Stats API JSON responses
    3. Map to our internal models
    """
    
    BASE_URL = "https://statsapi.mlb.com/api/v1"
    
    def __init__(self):
        self._client = httpx.Client(timeout=30.0)
    
    def is_available(self) -> bool:
        try:
            response = self._client.get(f"{self.BASE_URL}/sports")
            return response.status_code == 200
        except Exception:
            return False
    
    def get_schedule(self, date: str) -> list[Game]:
        # TODO: Implement direct API call
        # GET /schedule?date={date}&sportId=1
        return []
    
    def get_hitters_for_games(
        self,
        date: str,
        game_ids: list[str],
        *,
        depth: str = "full",
    ) -> list[HitterRow]:
        # TODO: Implement direct API call
        # Would need to:
        # 1. Get rosters for each team in games
        # 2. Filter to position players
        # 3. Fetch stats for each player
        return []
    
    def get_player_detail(self, player_id: str, date: str) -> Optional[PlayerDetail]:
        # TODO: Implement direct API call
        # GET /people/{personId}?hydrate=stats(group=[hitting],type=[season,vsPlayer])
        return None

    def get_pitchers(self, date: str, game_ids: Optional[list[str]] = None) -> list[PitcherRow]:
        # TODO: Implement direct API - GET /schedule, extract probable pitchers
        return []

    def get_pitcher_detail(self, pitcher_id: str, date: str) -> Optional[PitcherDetail]:
        # TODO: Implement direct API - GET /people/{id}?hydrate=stats(group=pitching)
        return None
