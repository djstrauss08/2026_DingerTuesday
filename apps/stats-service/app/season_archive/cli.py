from __future__ import annotations

import argparse
import sys
from pathlib import Path

from .fetch import _service_root, fetch_season_archive


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=(
            "Download full-season batting and pitching stats from Fangraphs via pybaseball. "
            "Writes JSON under apps/stats-service/data/pybaseball/<season>/ (gitignored)."
        )
    )
    parser.add_argument(
        "--season",
        type=int,
        default=2025,
        help="Season year (default: 2025)",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=None,
        help="Output root directory (default: stats-service/data/pybaseball)",
    )
    parser.add_argument(
        "--batting-qual",
        type=int,
        default=0,
        help="Fangraphs min PA filter (0 = include all returned rows; default: 0)",
    )
    parser.add_argument(
        "--pitching-qual",
        type=int,
        default=0,
        help="Fangraphs min IP filter (0 = include all returned rows; default: 0)",
    )
    args = parser.parse_args(argv)

    bq: int | None = args.batting_qual
    pq: int | None = args.pitching_qual
    out = args.out
    if out is not None:
        out = out.expanduser().resolve()
    else:
        out = _service_root() / "data" / "pybaseball"

    result = fetch_season_archive(
        args.season,
        out_root=out,
        batting_qual=bq,
        pitching_qual=pq,
    )
    print(
        f"Wrote {result.batting_rows} batting / {result.pitching_rows} pitching rows under {result.out_dir}\n"
        f"  MLB-id coverage: batting {result.batting_with_mlb_id}/{result.batting_rows}, "
        f"pitching {result.pitching_with_mlb_id}/{result.pitching_rows}\n"
        f"  Manifest: {result.manifest_path}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
