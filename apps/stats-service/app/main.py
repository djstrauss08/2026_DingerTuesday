from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from datetime import datetime, date
from typing import Optional
import logging
import os
import threading
import time

from .models import (
    SlateResponse, PlayersResponse, PlayerDetailResponse, HealthResponse,
    PitchersResponse, PitcherDetailResponse,
)
from .cache import cache
from .archived_season_db import ArchivedSeasonReader
from .providers import MlbStatsApiProvider, DirectStatsApiProvider
from .savant.leaderboard_fetch import savant_reachable
from .timing import RequestTimer, timing_enabled

logger = logging.getLogger(__name__)

app = FastAPI(
    title="Dinger Tuesday Stats Service",
    description="MLB stats service wrapping python-mlb-statsapi",
    version="0.1.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

START_TIME = time.time()

primary_provider = MlbStatsApiProvider()
fallback_provider = DirectStatsApiProvider()


def get_provider():
    """Resolve MLB (or direct API) provider; 503 if nothing is available."""
    if primary_provider.is_available():
        return primary_provider
    if fallback_provider.is_available():
        return fallback_provider
    raise HTTPException(status_code=503, detail="No stats providers available")


@app.get("/health", response_model=HealthResponse)
async def health_check():
    """Health check endpoint"""
    mlb_available = False
    try:
        mlb_available = primary_provider.is_available()
    except Exception:
        pass

    archive = ArchivedSeasonReader.from_env()
    archive_ok = bool(archive and archive.is_configured())

    fb = (os.environ.get("SEASON_STATS_API_FALLBACK") or "if_missing").strip()
    return HealthResponse(
        status="healthy" if mlb_available else "degraded",
        mlb_api_available=mlb_available,
        cache_entries=cache.count(),
        uptime_seconds=round(time.time() - START_TIME, 2),
        use_sample_data=False,
        savant_leaderboards_available=savant_reachable(),
        season_archive_database_configured=archive_ok,
        season_stats_api_fallback=fb,
        active_season=os.environ.get("ACTIVE_SEASON") or None,
    )


@app.get("/slate", response_model=SlateResponse)
async def get_slate(
    date: str = Query(..., description="Date in YYYY-MM-DD format"),
    skip_cache: bool = Query(False, alias="skipCache", description="Bypass cache")
):
    """
    Get the slate of games for a given date.
    Returns games with teams, venues, and probable pitchers.
    """
    if not skip_cache:
        cached = cache.get("slate", {"date": date})
        if cached:
            return cached

    try:
        provider = get_provider()
        games = provider.get_schedule(date)

        response = SlateResponse(
            date=date,
            games=games,
            last_updated=datetime.now().isoformat(),
            sample_data=None,
        )

        cache.set("slate", {"date": date}, response, ttl_seconds=300)

        return response
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch slate: {str(e)}")


@app.get("/players", response_model=PlayersResponse)
async def get_players(
    date: str = Query(..., description="Date in YYYY-MM-DD format"),
    game_ids: Optional[str] = Query(None, description="Comma-separated list of game IDs"),
    depth: str = Query(
        "full",
        description="full (default) or summary (faster: season stats + matchup context only)",
    ),
):
    """
    Get hitters for the specified games.
    Returns player stats relevant to HR handicapping.
    Use depth=summary for fast first paint; depth=full for prior-year, recent, splits, Statcast.
    """
    game_id_list = [g for g in (game_ids.split(",") if game_ids else []) if g]
    if depth not in ("full", "summary"):
        depth = "full"

    cache_key = {
        "date": date,
        "game_ids": ",".join(sorted(game_id_list)),
        "depth": depth,
    }
    timer = RequestTimer()

    with timer.span("cache_get_players"):
        cached = cache.get("players", cache_key)
    if cached:
        timer.log_json(
            "/players",
            {"cache": "hit", "depth": depth, "games": len(game_id_list)},
        )
        return cached

    try:
        provider = get_provider()
        if not game_id_list:
            with timer.span("provider_get_schedule"):
                games = provider.get_schedule(date)
                game_id_list = [g.id for g in games]

        with timer.span("provider_get_hitters"):
            hitters = provider.get_hitters_for_games(
                date, game_id_list, depth=depth
            )

        timing_payload = timer.to_dict() if timing_enabled() else None
        response = PlayersResponse(
            date=date,
            hitters=hitters,
            last_updated=datetime.now().isoformat(),
            sample_data=None,
            depth=depth,
            timing_ms=timing_payload,
        )

        ttl = 600 if depth == "summary" else 300
        cache.set("players", cache_key, response, ttl_seconds=ttl)

        timer.log_json(
            "/players",
            {
                "cache": "miss",
                "depth": depth,
                "hitters": len(hitters),
                "games": len(game_id_list),
            },
        )
        return response
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch players: {str(e)}")


def _prewarm_job() -> None:
    """Background: warm slate + summary hitters for local date (best-effort)."""
    if os.environ.get("STATS_PREWARM", "").lower() not in ("1", "true", "yes"):
        return
    try:
        prov = primary_provider if primary_provider.is_available() else None
        if not prov:
            return
        d = date.today().isoformat()
        t = RequestTimer()
        with t.span("prewarm_schedule"):
            games = prov.get_schedule(d)
        gids = [g.id for g in games]
        if not gids:
            logger.info("stats_prewarm skip no games for %s", d)
            return
        prov.get_hitters_for_games(d, gids, depth="summary")
        logger.info(
            "stats_prewarm ok date=%s games=%s timings=%s",
            d,
            len(gids),
            t.to_dict(),
        )
    except Exception as e:
        logger.warning("stats_prewarm failed: %s", e)


@app.on_event("startup")
async def _startup_prewarm() -> None:
    threading.Thread(target=_prewarm_job, daemon=True).start()


@app.get("/player/{player_id}", response_model=PlayerDetailResponse)
async def get_player_detail(
    player_id: str,
    date: str = Query(..., description="Date in YYYY-MM-DD format")
):
    """
    Get detailed player information including stats and matchup context.
    """
    cache_key = {"player_id": player_id, "date": date}
    cached = cache.get("player_detail", cache_key)
    if cached:
        return cached

    try:
        provider = get_provider()
        player = provider.get_player_detail(player_id, date)

        if not player:
            raise HTTPException(status_code=404, detail=f"Player {player_id} not found")

        response = PlayerDetailResponse(
            player=player,
            last_updated=datetime.now().isoformat(),
            sample_data=None,
        )

        cache.set("player_detail", cache_key, response, ttl_seconds=600)

        return response
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch player: {str(e)}")


@app.get("/pitchers", response_model=PitchersResponse)
async def get_pitchers(
    date: str = Query(..., description="Date in YYYY-MM-DD format"),
    game_ids: Optional[str] = Query(None, description="Comma-separated list of game IDs"),
    skip_cache: bool = Query(False, alias="skipCache", description="Bypass cache")
):
    """
    Get probable starters (or best-effort pitchers) for the slate.
    Returns pitchers with season stats for attackability assessment.
    """
    game_id_list = game_ids.split(",") if game_ids else []

    cache_key = {"date": date, "game_ids": ",".join(sorted(game_id_list))}
    if not skip_cache:
        cached = cache.get("pitchers", cache_key)
        if cached:
            return cached

    try:
        provider = get_provider()
        pitchers = provider.get_pitchers(date, game_id_list if game_id_list else None)

        response = PitchersResponse(
            date=date,
            pitchers=pitchers,
            last_updated=datetime.now().isoformat(),
            sample_data=None,
        )

        cache.set("pitchers", cache_key, response, ttl_seconds=600)  # 10m TTL

        return response
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch pitchers: {str(e)}")


@app.get("/pitcher/{pitcher_id}", response_model=PitcherDetailResponse)
async def get_pitcher_detail(
    pitcher_id: str,
    date: str = Query(..., description="Date in YYYY-MM-DD format"),
    skip_cache: bool = Query(False, alias="skipCache", description="Bypass cache")
):
    """
    Get detailed pitcher information including stats, splits, and recent form.
    """
    cache_key = {"pitcher_id": pitcher_id, "date": date}
    if not skip_cache:
        cached = cache.get("pitcher_detail", cache_key)
        if cached:
            return cached

    try:
        provider = get_provider()
        pitcher = provider.get_pitcher_detail(pitcher_id, date)

        if not pitcher:
            raise HTTPException(status_code=404, detail=f"Pitcher {pitcher_id} not found")

        response = PitcherDetailResponse(
            pitcher=pitcher,
            last_updated=datetime.now().isoformat(),
            sample_data=None,
        )

        cache.set("pitcher_detail", cache_key, response, ttl_seconds=900)  # 15m TTL

        return response
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch pitcher: {str(e)}")


@app.post("/cache/clear")
async def clear_cache():
    """Clear all cached data"""
    cache.clear()
    return {"status": "ok", "message": "Cache cleared"}


@app.get("/")
async def root():
    return {
        "service": "Dinger Tuesday Stats Service",
        "version": "0.1.0",
        "endpoints": ["/health", "/slate", "/players", "/player/{player_id}", "/pitchers", "/pitcher/{pitcher_id}"]
    }
