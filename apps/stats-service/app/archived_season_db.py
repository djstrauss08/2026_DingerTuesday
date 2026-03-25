"""
Read archived Fangraphs season stats from the same SQLite DB Prisma uses (apps/web).

Configure ARCHIVED_SEASON_DATABASE_URL (recommended) or DATABASE_URL as file:...
Relative paths resolve against ARCHIVED_SEASON_DB_CWD (default: process cwd).

Slate load: 2 SQLite reads per HTTP request (batting + pitching), each single query
WHERE season IN (slate_year, prior_year).
"""

from __future__ import annotations

import logging
import os
import re
import sqlite3
import sys
from dataclasses import dataclass
from typing import Any, Optional

from .models import HitterSeasonStats, PitcherSeasonStats

logger = logging.getLogger(__name__)

# Set STATS_ARCHIVE_TRACE=1 for INFO-level hit/miss/fallback lines (noisy).
_ARCHIVE_TRACE = os.environ.get("STATS_ARCHIVE_TRACE", "").lower() in (
    "1",
    "true",
    "yes",
)


def _trace(msg: str) -> None:
    if _ARCHIVE_TRACE:
        print(f"season_archive {msg}", file=sys.stderr, flush=True)
    logger.debug("season_archive %s", msg)


def archive_trace(msg: str) -> None:
    """Public alias for tooling/tests; uses STATS_ARCHIVE_TRACE=1 for INFO noise."""
    _trace(msg)


def _resolve_sqlite_path(url: str) -> str:
    raw = url.strip()
    if raw.startswith("file:"):
        raw = raw[5:]
    raw = raw.split("?", 1)[0]
    if not os.path.isabs(raw) and ":" not in raw[:3]:
        base = os.environ.get("ARCHIVED_SEASON_DB_CWD") or os.getcwd()
        raw = os.path.normpath(os.path.join(base, raw))
    return raw


def env_database_url() -> Optional[str]:
    url = (
        os.environ.get("ARCHIVED_SEASON_DATABASE_URL")
        or os.environ.get("DATABASE_URL")
    )
    return url.strip() if url and url.strip() else None


def diagnose_archive_config() -> str:
    """Human-readable hint when archive is unavailable."""
    url = env_database_url()
    if not url:
        return (
            "No ARCHIVED_SEASON_DATABASE_URL or DATABASE_URL set for stats-service. "
            "Set ARCHIVED_SEASON_DATABASE_URL=file:/absolute/path/to/apps/web/dev.db"
        )
    try:
        path = _resolve_sqlite_path(url)
    except OSError as e:
        return f"Invalid database URL/path: {e}"
    if not os.path.isfile(path):
        return (
            f"SQLite file not found at resolved path {path!r} (from URL {url!r}). "
            f"CWD={os.getcwd()!r}; set ARCHIVED_SEASON_DB_CWD if using a relative file: URL."
        )
    return f"OK: archive DB at {path}"


def normalize_player_name(name: str) -> str:
    n = (name or "").strip().lower()
    n = re.sub(r"\s+", " ", n)
    return n


# Fangraphs / MLB / common feed mismatches → canonical team bucket for matching.
_TEAM_UNIFY: dict[str, str] = {
    "ATH": "OAK",
    "OAK": "OAK",
    "WSN": "WSH",
    "WSH": "WSH",
    "TBR": "TB",
    "TB": "TB",
    "SFG": "SF",
    "SF": "SF",
    "KCR": "KC",
    "KC": "KC",
    "SDP": "SD",
    "SD": "SD",
    "CHW": "CWS",
    "CWS": "CWS",
    "NYM": "NYM",
    "NYY": "NYY",
}


def unify_team_code(abbr: str) -> str:
    u = (abbr or "").strip().upper()
    return _TEAM_UNIFY.get(u, u)


def team_lookup_keys(mlb_team_abbrev: str) -> frozenset[str]:
    """Variants to match archive teamAbbrev against MLB roster abbrev."""
    u = (mlb_team_abbrev or "").strip().upper()
    keys = {u, unify_team_code(u)}
    rev = [fg for fg, m in _TEAM_UNIFY.items() if m == u or unify_team_code(fg) == unify_team_code(u)]
    keys.update(rev)
    return frozenset(k for k in keys if k)


@dataclass
class BattingSlateArchive:
    by_mlb: dict[int, dict[str, HitterSeasonStats]]
    by_team_name: dict[int, dict[tuple[str, str], HitterSeasonStats]]


@dataclass
class PitchingSlateArchive:
    by_mlb: dict[int, dict[str, PitcherSeasonStats]]
    by_team_name: dict[int, dict[tuple[str, str], PitcherSeasonStats]]


def _build_batting_name_team_map_for_rows(
    rows: list[sqlite3.Row],
    season: int,
) -> dict[tuple[str, str], HitterSeasonStats]:
    """(unify_team, norm_name) -> stats for rows with NULL/empty MLBAM only. Drop ambiguous keys."""
    out: dict[tuple[str, str], HitterSeasonStats] = {}
    ambiguous: set[tuple[str, str]] = set()
    for row in rows:
        if int(row["season"]) != season:
            continue
        pid = row["mlbamPlayerId"]
        if pid is not None and str(pid).strip() != "":
            continue
        team_u = unify_team_code(str(row["teamAbbrev"] or ""))
        key = (team_u, normalize_player_name(str(row["playerName"] or "")))
        if not key[1]:
            continue
        if key in ambiguous:
            continue
        if key in out:
            del out[key]
            ambiguous.add(key)
            continue
        out[key] = _hitter_from_row(row)
    return out


def _build_pitching_name_team_map_for_rows(
    rows: list[sqlite3.Row],
    season: int,
) -> dict[tuple[str, str], PitcherSeasonStats]:
    out: dict[tuple[str, str], PitcherSeasonStats] = {}
    ambiguous: set[tuple[str, str]] = set()
    for row in rows:
        if int(row["season"]) != season:
            continue
        pid = row["mlbamPlayerId"]
        if pid is not None and str(pid).strip() != "":
            continue
        team_u = unify_team_code(str(row["teamAbbrev"] or ""))
        key = (team_u, normalize_player_name(str(row["playerName"] or "")))
        if not key[1]:
            continue
        if key in ambiguous:
            continue
        if key in out:
            del out[key]
            ambiguous.add(key)
            continue
        out[key] = _pitcher_from_row(row)
    return out


@dataclass
class ArchivedSeasonReader:
    """SQLite reader for Prisma ArchivedSeason* tables."""

    db_path: str

    @classmethod
    def from_env(cls) -> Optional[ArchivedSeasonReader]:
        url = env_database_url()
        if not url:
            return None
        try:
            path = _resolve_sqlite_path(url)
        except OSError:
            logger.warning("archived season: could not resolve DB path: %s", diagnose_archive_config())
            return None
        if not os.path.isfile(path):
            logger.warning("%s", diagnose_archive_config())
            return None
        return cls(db_path=path)

    def is_configured(self) -> bool:
        return bool(self.db_path and os.path.isfile(self.db_path))

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        return conn

    def load_batting_slate_archive(
        self, year: int, prior_year: Optional[int]
    ) -> BattingSlateArchive:
        """One SQL round-trip; build MLB maps + name/team fallback maps per season."""
        seasons = tuple({s for s in (year, prior_year) if s is not None})
        if not seasons:
            return BattingSlateArchive(by_mlb={}, by_team_name={})
        by_mlb: dict[int, dict[str, HitterSeasonStats]] = {s: {} for s in seasons}
        by_team: dict[int, dict[tuple[str, str], HitterSeasonStats]] = {
            s: {} for s in seasons
        }
        qmarks = ",".join("?" * len(seasons))
        try:
            with self._connect() as conn:
                cur = conn.execute(
                    f"SELECT * FROM ArchivedSeasonBatting WHERE season IN ({qmarks})",
                    seasons,
                )
                rows = cur.fetchall()
        except sqlite3.Error as e:
            logger.warning("archived season batting slate load failed: %s", e)
            return BattingSlateArchive(by_mlb=by_mlb, by_team_name=by_team)

        rows_by_season: dict[int, list[sqlite3.Row]] = {s: [] for s in seasons}
        for row in rows:
            sy = int(row["season"])
            if sy not in rows_by_season:
                continue
            rows_by_season[sy].append(row)
            pid = row["mlbamPlayerId"]
            if pid is not None and str(pid).strip() != "":
                by_mlb[sy][str(pid)] = _hitter_from_row(row)

        for sy in seasons:
            by_team[sy] = _build_batting_name_team_map_for_rows(rows_by_season[sy], sy)

        return BattingSlateArchive(by_mlb=by_mlb, by_team_name=by_team)

    def load_pitching_slate_archive(
        self, year: int, prior_year: Optional[int]
    ) -> PitchingSlateArchive:
        seasons = tuple({s for s in (year, prior_year) if s is not None})
        if not seasons:
            return PitchingSlateArchive(by_mlb={}, by_team_name={})
        by_mlb: dict[int, dict[str, PitcherSeasonStats]] = {s: {} for s in seasons}
        by_team: dict[int, dict[tuple[str, str], PitcherSeasonStats]] = {
            s: {} for s in seasons
        }
        qmarks = ",".join("?" * len(seasons))
        try:
            with self._connect() as conn:
                cur = conn.execute(
                    f"SELECT * FROM ArchivedSeasonPitching WHERE season IN ({qmarks})",
                    seasons,
                )
                rows = cur.fetchall()
        except sqlite3.Error as e:
            logger.warning("archived season pitching slate load failed: %s", e)
            return PitchingSlateArchive(by_mlb=by_mlb, by_team_name=by_team)

        rows_by_season: dict[int, list[sqlite3.Row]] = {s: [] for s in seasons}
        for row in rows:
            sy = int(row["season"])
            if sy not in rows_by_season:
                continue
            rows_by_season[sy].append(row)
            pid = row["mlbamPlayerId"]
            if pid is not None and str(pid).strip() != "":
                by_mlb[sy][str(pid)] = _pitcher_from_row(row)

        for sy in seasons:
            by_team[sy] = _build_pitching_name_team_map_for_rows(rows_by_season[sy], sy)

        return PitchingSlateArchive(by_mlb=by_mlb, by_team_name=by_team)

    def get_batter_season_stats(
        self, season: int, player_id: int
    ) -> Optional[HitterSeasonStats]:
        pid = str(player_id)
        try:
            with self._connect() as conn:
                cur = conn.execute(
                    """
                    SELECT * FROM ArchivedSeasonBatting
                    WHERE season = ? AND mlbamPlayerId = ?
                    LIMIT 1
                    """,
                    (season, pid),
                )
                row = cur.fetchone()
                if row:
                    return _hitter_from_row(row)
        except sqlite3.Error as e:
            logger.warning("archived season batting lookup failed: %s", e)
        return None

    def get_batter_by_team_name(
        self,
        season: int,
        mlb_team_abbrev: str,
        player_name: str,
    ) -> Optional[HitterSeasonStats]:
        """Detail path: rare; one indexed-ish query with small IN list."""
        nn = normalize_player_name(player_name)
        if not nn:
            return None
        variants = sorted(team_lookup_keys(mlb_team_abbrev))
        if not variants:
            return None
        qmarks = ",".join("?" * len(variants))
        try:
            with self._connect() as conn:
                cur = conn.execute(
                    f"""
                    SELECT * FROM ArchivedSeasonBatting
                    WHERE season = ? AND teamAbbrev IN ({qmarks})
                      AND length(trim(ifnull(mlbamPlayerId, ''))) = 0
                      AND lower(trim(replace(playerName, '  ', ' '))) = ?
                    """,
                    (season, *variants, nn),
                )
                got = cur.fetchall()
        except sqlite3.Error as e:
            logger.warning("archived season batting name lookup failed: %s", e)
            return None
        if len(got) != 1:
            return None
        return _hitter_from_row(got[0])

    def get_pitcher_season_stats(
        self, season: int, pitcher_id: int
    ) -> Optional[PitcherSeasonStats]:
        pid = str(pitcher_id)
        try:
            with self._connect() as conn:
                cur = conn.execute(
                    """
                    SELECT * FROM ArchivedSeasonPitching
                    WHERE season = ? AND mlbamPlayerId = ?
                    LIMIT 1
                    """,
                    (season, pid),
                )
                row = cur.fetchone()
                if row:
                    return _pitcher_from_row(row)
        except sqlite3.Error as e:
            logger.warning("archived season pitching lookup failed: %s", e)
        return None

    def get_pitcher_by_team_name(
        self,
        season: int,
        mlb_team_abbrev: str,
        player_name: str,
    ) -> Optional[PitcherSeasonStats]:
        nn = normalize_player_name(player_name)
        if not nn:
            return None
        variants = sorted(team_lookup_keys(mlb_team_abbrev))
        if not variants:
            return None
        qmarks = ",".join("?" * len(variants))
        try:
            with self._connect() as conn:
                cur = conn.execute(
                    f"""
                    SELECT * FROM ArchivedSeasonPitching
                    WHERE season = ? AND teamAbbrev IN ({qmarks})
                      AND length(trim(ifnull(mlbamPlayerId, ''))) = 0
                      AND lower(trim(replace(playerName, '  ', ' '))) = ?
                    """,
                    (season, *variants, nn),
                )
                got = cur.fetchall()
        except sqlite3.Error as e:
            logger.warning("archived season pitching name lookup failed: %s", e)
            return None
        if len(got) != 1:
            return None
        return _pitcher_from_row(got[0])

    def coverage_counts(
        self, season: int
    ) -> tuple[int, int, int, int, int, int]:
        """
        batting_total, batting_with_mlbam, batting_name_team_keys,
        pitching_total, pitching_with_mlbam, pitching_name_team_keys
        """
        try:
            with self._connect() as conn:
                b_total = int(
                    conn.execute(
                        "SELECT COUNT(*) FROM ArchivedSeasonBatting WHERE season = ?",
                        (season,),
                    ).fetchone()[0]
                )
                b_mlb = int(
                    conn.execute(
                        """
                        SELECT COUNT(*) FROM ArchivedSeasonBatting
                        WHERE season = ? AND mlbamPlayerId IS NOT NULL
                          AND trim(mlbamPlayerId) != ''
                        """,
                        (season,),
                    ).fetchone()[0]
                )
                p_total = int(
                    conn.execute(
                        "SELECT COUNT(*) FROM ArchivedSeasonPitching WHERE season = ?",
                        (season,),
                    ).fetchone()[0]
                )
                p_mlb = int(
                    conn.execute(
                        """
                        SELECT COUNT(*) FROM ArchivedSeasonPitching
                        WHERE season = ? AND mlbamPlayerId IS NOT NULL
                          AND trim(mlbamPlayerId) != ''
                        """,
                        (season,),
                    ).fetchone()[0]
                )
                brow = conn.execute(
                    "SELECT * FROM ArchivedSeasonBatting WHERE season = ?",
                    (season,),
                ).fetchall()
                prow = conn.execute(
                    "SELECT * FROM ArchivedSeasonPitching WHERE season = ?",
                    (season,),
                ).fetchall()
        except sqlite3.Error:
            return (0, 0, 0, 0, 0, 0)
        fb_b = len(_build_batting_name_team_map_for_rows(list(brow), season))
        fb_p = len(_build_pitching_name_team_map_for_rows(list(prow), season))
        return (b_total, b_mlb, fb_b, p_total, p_mlb, fb_p)


def _num(row: sqlite3.Row, key: str, default: float = 0.0) -> float:
    v = row[key]
    if v is None:
        return default
    try:
        return float(v)
    except (TypeError, ValueError):
        return default


def _int(row: sqlite3.Row, key: str, default: int = 0) -> int:
    v = row[key]
    if v is None:
        return default
    try:
        return int(v)
    except (TypeError, ValueError):
        return default


def _hitter_from_row(row: sqlite3.Row) -> HitterSeasonStats:
    pa = _int(row, "pa", 0)
    hr = _int(row, "hr", 0)
    hr_per_pa = (hr / pa) if pa > 0 else 0.0
    return HitterSeasonStats(
        games_played=_int(row, "games", 0),
        plate_appearances=pa,
        at_bats=_int(row, "ab", 0),
        hits=_int(row, "h", 0),
        home_runs=hr,
        rbi=_int(row, "rbi", 0),
        avg=_num(row, "avg", 0.0),
        obp=_num(row, "obp", 0.0),
        slg=_num(row, "slg", 0.0),
        iso=_num(row, "iso", 0.0),
        hr_per_pa=round(hr_per_pa, 4),
    )


def _row_optional_float(row: sqlite3.Row, key: str) -> Optional[float]:
    try:
        v: Any = row[key]
    except (KeyError, IndexError):
        return None
    if v is None:
        return None
    try:
        x = float(v)
    except (TypeError, ValueError):
        return None
    return x


def _pitcher_from_row(row: sqlite3.Row) -> PitcherSeasonStats:
    ip = _row_optional_float(row, "ip") or 0.0
    hr = _int(row, "hr", 0)
    k = _int(row, "so", 0)
    bb = _int(row, "bb", 0)
    hits = _int(row, "ha", 0)
    tbf = _int(row, "tbf", 0)
    hr_per_9 = _row_optional_float(row, "hrPer9")
    if hr_per_9 is None and ip > 0:
        hr_per_9 = (hr * 9.0 / ip)
    k9 = _row_optional_float(row, "k9")
    if k9 is None and ip > 0:
        k9 = (k * 9.0 / ip)
    bb9 = _row_optional_float(row, "bb9")
    if bb9 is None and ip > 0:
        bb9 = (bb * 9.0 / ip)
    h9 = (hits * 9.0 / ip) if ip > 0 else None
    k_pct = (k / tbf) if tbf > 0 else None
    bb_pct = (bb / tbf) if tbf > 0 else None
    era = _row_optional_float(row, "era")
    return PitcherSeasonStats(
        innings_pitched=ip if ip > 0 else None,
        era=round(era, 2) if era is not None else None,
        home_runs=hr if hr else None,
        hr_per_9=round(hr_per_9, 2) if hr_per_9 is not None else None,
        strikeouts=k if k else None,
        k_per_9=round(k9, 2) if k9 is not None else None,
        k_pct=round(k_pct, 3) if k_pct is not None else None,
        walks=bb if bb else None,
        bb_per_9=round(bb9, 2) if bb9 is not None else None,
        bb_pct=round(bb_pct, 3) if bb_pct is not None else None,
        ground_ball_pct=None,
        hits=hits if hits else None,
        h_per_9=round(h9, 2) if h9 is not None else None,
        slg_against=None,
        iso_against=None,
    )
