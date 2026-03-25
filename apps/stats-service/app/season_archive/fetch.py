from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import pybaseball as pb


@dataclass
class SeasonArchiveResult:
    out_dir: Path
    batting_path: Path
    pitching_path: Path
    manifest_path: Path
    batting_rows: int
    pitching_rows: int
    batting_with_mlb_id: int
    pitching_with_mlb_id: int


def _service_root() -> Path:
    return Path(__file__).resolve().parents[2]


def _fangraphs_id_lookup() -> pd.DataFrame:
    reg = pb.chadwick_register()
    reg = reg.dropna(subset=["key_fangraphs"]).copy()
    reg["fangraphs_id"] = reg["key_fangraphs"].astype(int)
    reg = reg.drop_duplicates(subset=["fangraphs_id"], keep="last")
    return reg[["fangraphs_id", "key_mlbam"]]


def _attach_mlb_ids(df: pd.DataFrame, lookup: pd.DataFrame) -> pd.DataFrame:
    out = df.merge(
        lookup,
        left_on="IDfg",
        right_on="fangraphs_id",
        how="left",
    )
    if "fangraphs_id" in out.columns:
        out = out.drop(columns=["fangraphs_id"])
    return out


def _num(v: Any) -> float | None:
    if v is None or (isinstance(v, float) and np.isnan(v)):
        return None
    if isinstance(v, (np.floating, np.integer)):
        v = v.item()
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def _int(v: Any) -> int | None:
    n = _num(v)
    if n is None:
        return None
    return int(round(n))


def _batting_records(df: pd.DataFrame) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for _, r in df.iterrows():
        pa = _int(r.get("PA")) or 0
        hr = _int(r.get("HR")) or 0
        hr_per_pa = round(hr / pa, 6) if pa else None
        pid = r.get("key_mlbam")
        player_id = str(int(pid)) if pid is not None and not pd.isna(pid) else None
        rows.append(
            {
                "player_id": player_id,
                "fangraphs_id": _int(r.get("IDfg")),
                "player_name": r.get("Name"),
                "team_abbrev": r.get("Team"),
                "season": _int(r.get("Season")),
                "age": _int(r.get("Age")),
                "games": _int(r.get("G")),
                "pa": pa,
                "ab": _int(r.get("AB")) or 0,
                "h": _int(r.get("H")) or 0,
                "hr": hr,
                "rbi": _int(r.get("RBI")) or 0,
                "bb": _int(r.get("BB")) or 0,
                "so": _int(r.get("SO")) or 0,
                "avg": _num(r.get("AVG")),
                "obp": _num(r.get("OBP")),
                "slg": _num(r.get("SLG")),
                "iso": _num(r.get("ISO")),
                "woba": _num(r.get("wOBA")),
                "wrc_plus": _num(r.get("wRC+")),
                "babip": _num(r.get("BABIP")),
                "hr_per_pa": hr_per_pa,
            }
        )
    return rows


def _pitching_records(df: pd.DataFrame) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for _, r in df.iterrows():
        pid = r.get("key_mlbam")
        player_id = str(int(pid)) if pid is not None and not pd.isna(pid) else None
        rows.append(
            {
                "player_id": player_id,
                "fangraphs_id": _int(r.get("IDfg")),
                "player_name": r.get("Name"),
                "team_abbrev": r.get("Team"),
                "season": _int(r.get("Season")),
                "age": _int(r.get("Age")),
                "games": _int(r.get("G")),
                "games_started": _int(r.get("GS")),
                "wins": _int(r.get("W")),
                "losses": _int(r.get("L")),
                "saves": _int(r.get("SV")),
                "holds": _int(r.get("HLD")),
                "ip": _num(r.get("IP")),
                "tbf": _int(r.get("TBF")),
                "ha": _int(r.get("H")),
                "hr": _int(r.get("HR")) or 0,
                "bb": _int(r.get("BB")) or 0,
                "so": _int(r.get("SO")) or 0,
                "era": _num(r.get("ERA")),
                "whip": _num(r.get("WHIP")),
                "hr_per_9": _num(r.get("HR/9")),
                "k_9": _num(r.get("K/9")),
                "bb_9": _num(r.get("BB/9")),
                "xera": _num(r.get("xERA")),
                "fip": _num(r.get("FIP")),
                "xfip": _num(r.get("xFIP")),
            }
        )
    return rows


def fetch_season_archive(
    season: int,
    out_root: Path | None = None,
    *,
    batting_qual: int | None = 0,
    pitching_qual: int | None = 0,
) -> SeasonArchiveResult:
    """
    Pull full Fangraphs batting/pitching leaderboards for one season and write JSON.

    qual=0 includes all rows Fangraphs returns (minimum PA/IP filter effectively off).
    """
    root = out_root or (_service_root() / "data" / "pybaseball")
    out_dir = root / str(season)
    out_dir.mkdir(parents=True, exist_ok=True)

    lookup = _fangraphs_id_lookup()

    batting = pb.batting_stats(
        season,
        split_seasons=True,
        qual=batting_qual,
    )
    batting = _attach_mlb_ids(batting, lookup)
    batting_records = _batting_records(batting)
    batting_path = out_dir / "batting.json"
    batting_path.write_text(
        json.dumps(batting_records, indent=2, sort_keys=False),
        encoding="utf-8",
    )

    pitching = pb.pitching_stats(
        season,
        split_seasons=True,
        qual=pitching_qual,
    )
    pitching = _attach_mlb_ids(pitching, lookup)
    pitching_records = _pitching_records(pitching)
    pitching_path = out_dir / "pitching.json"
    pitching_path.write_text(
        json.dumps(pitching_records, indent=2, sort_keys=False),
        encoding="utf-8",
    )

    now = datetime.now(timezone.utc).isoformat()
    b_mlb = sum(1 for r in batting_records if r.get("player_id"))
    p_mlb = sum(1 for r in pitching_records if r.get("player_id"))
    manifest = {
        "generated_at": now,
        "season": season,
        "source": "pybaseball.fangraphs_leaderboards",
        "batting_rows": len(batting_records),
        "pitching_rows": len(pitching_records),
        "batting_rows_with_mlb_id": b_mlb,
        "pitching_rows_with_mlb_id": p_mlb,
        "id_lookup": "chadwick_register(key_fangraphs -> key_mlbam)",
        "outputs": {
            "batting": f"{season}/batting.json",
            "pitching": f"{season}/pitching.json",
        },
    }
    manifest_path = out_dir / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    return SeasonArchiveResult(
        out_dir=out_dir,
        batting_path=batting_path,
        pitching_path=pitching_path,
        manifest_path=manifest_path,
        batting_rows=len(batting_records),
        pitching_rows=len(pitching_records),
        batting_with_mlb_id=b_mlb,
        pitching_with_mlb_id=p_mlb,
    )
