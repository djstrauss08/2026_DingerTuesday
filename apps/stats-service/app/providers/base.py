from abc import ABC, abstractmethod
from typing import Optional

from ..models import Game, HitterRow, PlayerDetail, PitcherRow, PitcherDetail


class StatsProvider(ABC):
    """Abstract base class for MLB stats providers"""
    
    @abstractmethod
    def get_schedule(self, date: str) -> list[Game]:
        """Get games scheduled for a given date (YYYY-MM-DD)"""
        pass
    
    @abstractmethod
    def get_hitters_for_games(
        self,
        date: str,
        game_ids: list[str],
        *,
        depth: str = "full",
    ) -> list[HitterRow]:
        """Get hitters expected to play in the specified games.

        depth:
          - full: season + recent + prior + splits + Statcast (default)
          - summary: roster + season hitting only (far fewer MLB calls; no Savant)
        """
        pass
    
    @abstractmethod
    def get_player_detail(self, player_id: str, date: str) -> Optional[PlayerDetail]:
        """Get detailed player information including stats and matchup context"""
        pass
    
    @abstractmethod
    def get_pitchers(self, date: str, game_ids: Optional[list[str]] = None) -> list[PitcherRow]:
        """Get probable starters (or best-effort pitchers) for the slate"""
        pass
    
    @abstractmethod
    def get_pitcher_detail(self, pitcher_id: str, date: str) -> Optional[PitcherDetail]:
        """Get detailed pitcher info including stats, splits, recent form"""
        pass
    
    @abstractmethod
    def is_available(self) -> bool:
        """Check if this provider is available/functional"""
        pass
