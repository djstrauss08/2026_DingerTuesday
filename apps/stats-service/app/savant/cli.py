"""CLI: map Baseball Savant with Firecrawl and scrape pages to disk."""

from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

from .firecrawl_client import map_site, scrape_url
from .seed_urls import DEFAULT_SEED_URLS, SAVANT_ORIGIN


def _slug_from_url(url: str) -> str:
    path = url.removeprefix("https://").removeprefix("http://")
    path = re.sub(r"[^a-zA-Z0-9]+", "_", path).strip("_")
    return path[:180] or "index"


def cmd_map(args: argparse.Namespace) -> int:
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    payload = map_site(
        args.url,
        limit=args.limit,
        include_subdomains=args.include_subdomains,
        ignore_sitemap=args.ignore_sitemap,
    )
    out.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    links = payload.get("links") or []
    print(f"Wrote {out} ({len(links)} links)")
    return 0 if payload.get("success") is not False else 1


def cmd_scrape(args: argparse.Namespace) -> int:
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    formats = [s.strip() for s in args.formats.split(",") if s.strip()]
    result = scrape_url(
        args.url,
        formats=formats or None,
        only_main_content=args.only_main_content,
    )
    if result.get("success") is False:
        print(json.dumps(result, indent=2), file=sys.stderr)
        return 1
    data = result.get("data") or {}
    stem = _slug_from_url(args.url)
    meta = {
        "scraped_at": datetime.now(timezone.utc).isoformat(),
        "url": args.url,
        "formats": formats,
    }
    (out_dir / f"{stem}.meta.json").write_text(
        json.dumps({"meta": meta, "metadata": data.get("metadata")}, indent=2),
        encoding="utf-8",
    )
    for key in formats:
        raw = data.get(key)
        if raw is None:
            continue
        ext = "json" if key == "json" else "md" if key == "markdown" else "txt"
        (out_dir / f"{stem}.{key}.{ext}").write_text(
            raw if isinstance(raw, str) else json.dumps(raw, indent=2),
            encoding="utf-8",
        )
    (out_dir / f"{stem}.full.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(f"Wrote artifacts under {out_dir} (prefix {stem})")
    return 0


def cmd_scrape_seeds(args: argparse.Namespace) -> int:
    seeds = DEFAULT_SEED_URLS if args.use_defaults else []
    if args.urls_file:
        seeds.extend(
            u.strip()
            for u in Path(args.urls_file).read_text(encoding="utf-8").splitlines()
            if u.strip() and not u.strip().startswith("#")
        )
    if args.extra:
        seeds.extend(args.extra)
    seen: set[str] = set()
    unique = [u for u in seeds if not (u in seen or seen.add(u))]
    fail = 0
    for url in unique:
        ns = argparse.Namespace(
            url=url,
            out_dir=args.out_dir,
            formats=args.formats,
            only_main_content=args.only_main_content,
        )
        code = cmd_scrape(ns)
        fail += code
    return 1 if fail else 0


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="Baseball Savant + Firecrawl helpers")
    sub = p.add_subparsers(dest="cmd", required=True)

    m = sub.add_parser("map", help="Discover URLs via Firecrawl /v1/map")
    m.add_argument("--url", default=SAVANT_ORIGIN, help="Base URL (default: Savant home)")
    m.add_argument("--out", default="data/savant/map.json", help="Output JSON path")
    m.add_argument("--limit", type=int, default=5000)
    m.add_argument("--include-subdomains", action="store_true", default=True)
    m.add_argument("--no-include-subdomains", action="store_false", dest="include_subdomains")
    m.add_argument("--ignore-sitemap", action="store_true", default=True)
    m.add_argument("--use-sitemap", action="store_false", dest="ignore_sitemap")
    m.set_defaults(func=cmd_map)

    s = sub.add_parser("scrape", help="Scrape a single URL via Firecrawl /v1/scrape")
    s.add_argument("--url", required=True)
    s.add_argument("--out-dir", default="data/savant/raw", help="Directory for outputs")
    s.add_argument(
        "--formats",
        default="markdown,links",
        help="Comma-separated: markdown, html, rawHtml, links, json, ...",
    )
    s.add_argument("--only-main-content", action="store_true")
    s.set_defaults(func=cmd_scrape)

    b = sub.add_parser("scrape-seeds", help="Scrape DEFAULT_SEED_URLS and optional list file")
    b.add_argument("--out-dir", default="data/savant/raw")
    b.add_argument("--formats", default="markdown,links")
    b.add_argument("--only-main-content", action="store_true")
    b.add_argument("--use-defaults", action="store_true", default=True)
    b.add_argument("--no-defaults", action="store_false", dest="use_defaults")
    b.add_argument("--urls-file", help="Text file: one URL per line, # comments allowed")
    b.add_argument("extra", nargs="*", help="Additional URLs")
    b.set_defaults(func=cmd_scrape_seeds)

    args = p.parse_args(argv)
    return int(args.func(args))


if __name__ == "__main__":
    raise SystemExit(main())
