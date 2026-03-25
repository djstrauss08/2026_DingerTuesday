"""Live Statcast leaderboards from Baseball Savant CSV exports (public, no API key)."""

from __future__ import annotations

import csv
import io
import logging
import time
from datetime import datetime
from typing import Any, Optional

import httpx

from ..cache import cache
from ..timing import timing_enabled
from ..models import BatterStatcastMetrics, PitcherStatcastMetrics

logger = logging.getLogger(__name__)

USER_AGENT = (
    "Mozilla/5.0 (compatible; DingerTuesdayStats/1.0; +https://github.com/) "
    "statcast-enrichment"
)
DEFAULT_MIN_QUAL = "q"
REQUEST_TIMEOUT = 60.0


def _get_text(url: str) -> str:
    with httpx.Client(
        timeout=REQUEST_TIMEOUT,
        headers={"User-Agent": USER_AGENT, "Accept": "text/csv,*/*"},
        follow_redirects=True,
    ) as client:
        r = client.get(url)
        r.raise_for_status()
        return r.text


def _parse_csv_rows(text: str) -> list[dict[str, str]]:
    text = text.lstrip("\ufeff")
    reader = csv.DictReader(io.StringIO(text))
    return [dict(row) for row in reader if any(v and v.strip() for v in row.values())]


def _f(row: dict[str, str], *keys: str) -> Optional[float]:
    for k in keys:
        if k not in row:
            continue
        v = row.get(k)
        if v is None or str(v).strip() in ("", "NA", "null"):
            continue
        try:
            return float(v)
        except (TypeError, ValueError):
            continue
    return None


def _i(row: dict[str, str], *keys: str) -> Optional[int]:
    for k in keys:
        if k not in row:
            continue
        v = row.get(k)
        if v is None or str(v).strip() in ("", "NA", "null"):
            continue
        try:
            return int(float(v))
        except (TypeError, ValueError):
            continue
    return None


def _urls_batter(year: int, min_qual: str) -> tuple[str, str]:
    base = "https://baseballsavant.mlb.com/leaderboard"
    stat = f"{base}/statcast?type=batter&year={year}&position=&team=&min={min_qual}&csv=true"
    exp = f"{base}/expected_statistics?type=batter&year={year}&position=&team=&min={min_qual}&csv=true"
    return stat, exp


def _urls_pitcher(year: int, min_qual: str) -> tuple[str, str]:
    base = "https://baseballsavant.mlb.com/leaderboard"
    stat = f"{base}/statcast?type=pitcher&year={year}&position=&team=&min={min_qual}&csv=true"
    exp = f"{base}/expected_statistics?type=pitcher&year={year}&position=&team=&min={min_qual}&csv=true"
    return stat, exp


def savant_reachable(year: Optional[int] = None) -> bool:
    """Best-effort: Savant CSV responds for qualified batter statcast."""
    y = year if year is not None else datetime.now().year
    url, _ = _urls_batter(y, DEFAULT_MIN_QUAL)
    try:
        with httpx.Client(
            timeout=10.0,
            headers={"User-Agent": USER_AGENT},
            follow_redirects=True,
        ) as client:
            r = client.get(url)
            return r.status_code == 200 and "player_id" in r.text[:2000]
    except Exception:
        return False


def get_batter_statcast_index(
    year: int,
    *,
    min_qual: str = DEFAULT_MIN_QUAL,
    ttl_seconds: int = 3600,
) -> dict[str, BatterStatcastMetrics]:
    """Player_id -> Statcast + expected stats for qualified (or min) batters."""
    params: dict[str, Any] = {"year": year, "min": min_qual, "kind": "batter"}
    cached = cache.get("savant_batter_lb", params)
    if cached is not None:
        return cached

    stat_url, exp_url = _urls_batter(year, min_qual)
    t_fetch = time.perf_counter()
    stat_rows = _parse_csv_rows(_get_text(stat_url))
    exp_rows = _parse_csv_rows(_get_text(exp_url))
    if timing_enabled():
        logger.info(
            "savant_batter_csv_fetch year=%s ms=%.2f rows=%s",
            year,
            (time.perf_counter() - t_fetch) * 1000,
            len(stat_rows),
        )
    exp_by_id = {r.get("player_id", "").strip(): r for r in exp_rows if r.get("player_id")}

    out: dict[str, BatterStatcastMetrics] = {}
    for row in stat_rows:
        pid = (row.get("player_id") or "").strip()
        if not pid:
            continue
        e = exp_by_id.get(pid, {})
        out[pid] = BatterStatcastMetrics(
            season_year=year,
            player_id=pid,
            avg_exit_velocity=_f(row, "avg_hit_speed"),
            max_exit_velocity=_f(row, "max_hit_speed"),
            sweet_spot_pct=_f(row, "anglesweetspotpercent"),
            hard_hit_pct=_f(row, "ev95percent"),
            barrels=_i(row, "barrels"),
            barrel_pct=_f(row, "brl_percent"),
            barrel_pa_pct=_f(row, "brl_pa"),
            xba=_f(e, "est_ba"),
            xslg=_f(e, "est_slg"),
            xwoba=_f(e, "est_woba"),
            expected_bip=_i(e, "bip"),
        )

    cache.set("savant_batter_lb", params, out, ttl_seconds=ttl_seconds)
    return out


def get_pitcher_statcast_index(
    year: int,
    *,
    min_qual: str = DEFAULT_MIN_QUAL,
    ttl_seconds: int = 3600,
) -> dict[str, PitcherStatcastMetrics]:
    params = {"year": year, "min": min_qual, "kind": "pitcher"}
    cached = cache.get("savant_pitcher_lb", params)
    if cached is not None:
        return cached

    stat_url, exp_url = _urls_pitcher(year, min_qual)
    stat_rows = _parse_csv_rows(_get_text(stat_url))
    exp_rows = _parse_csv_rows(_get_text(exp_url))
    exp_by_id = {r.get("player_id", "").strip(): r for r in exp_rows if r.get("player_id")}

    out: dict[str, PitcherStatcastMetrics] = {}
    for row in stat_rows:
        pid = (row.get("player_id") or "").strip()
        if not pid:
            continue
        e = exp_by_id.get(pid, {})
        out[pid] = PitcherStatcastMetrics(
            season_year=year,
            player_id=pid,
            avg_exit_velocity_allowed=_f(row, "avg_hit_speed"),
            max_exit_velocity_allowed=_f(row, "max_hit_speed"),
            sweet_spot_pct_allowed=_f(row, "anglesweetspotpercent"),
            hard_hit_pct_allowed=_f(row, "ev95percent"),
            barrels_allowed=_i(row, "barrels"),
            barrel_pct_allowed=_f(row, "brl_percent"),
            barrel_pa_pct_allowed=_f(row, "brl_pa"),
            xba_allowed=_f(e, "est_ba"),
            xslg_allowed=_f(e, "est_slg"),
            xwoba_allowed=_f(e, "est_woba"),
            xera=_f(e, "xera"),
        )

    cache.set("savant_pitcher_lb", params, out, ttl_seconds=ttl_seconds)
    return out
