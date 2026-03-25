"""Curated entry points on Baseball Savant for mapping and batch scraping."""

SAVANT_ORIGIN = "https://baseballsavant.mlb.com"

# High-signal seeds to map or scrape first (expand as you build the library).
DEFAULT_SEED_URLS: list[str] = [
    "https://baseballsavant.mlb.com/",
    "https://baseballsavant.mlb.com/statcast_search",
    "https://baseballsavant.mlb.com/leaderboard",
]
