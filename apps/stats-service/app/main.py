from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from datetime import datetime
from typing import Optional
import time

from .models import (
    SlateResponse, PlayersResponse, PlayerDetailResponse, HealthResponse,
    PitchersResponse, PitcherDetailResponse,
)
from .cache import cache
from .providers import MlbStatsApiProvider, DirectStatsApiProvider, SampleDataProvider, is_sample_data_mode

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
sample_provider = SampleDataProvider()


def get_provider():
    """Get the best available stats provider. Use sample data when USE_SAMPLE_DATA=true."""
    if is_sample_data_mode():
        return sample_provider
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
    
    return HealthResponse(
        status="healthy" if (mlb_available or is_sample_data_mode()) else "degraded",
        mlb_api_available=mlb_available and not is_sample_data_mode(),
        cache_entries=cache.count(),
        uptime_seconds=round(time.time() - START_TIME, 2),
        use_sample_data=is_sample_data_mode()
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
    use_sample = is_sample_data_mode()
    if not use_sample and not skip_cache:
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
            sample_data=True if use_sample else None
        )
        
        if not use_sample:
            cache.set("slate", {"date": date}, response, ttl_seconds=300)
        
        return response
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch slate: {str(e)}")


@app.get("/players", response_model=PlayersResponse)
async def get_players(
    date: str = Query(..., description="Date in YYYY-MM-DD format"),
    game_ids: Optional[str] = Query(None, description="Comma-separated list of game IDs")
):
    """
    Get hitters for the specified games.
    Returns player stats relevant to HR handicapping.
    """
    game_id_list = game_ids.split(",") if game_ids else []
    use_sample = is_sample_data_mode()
    
    cache_key = {"date": date, "game_ids": ",".join(sorted(game_id_list))}
    if not use_sample:
        cached = cache.get("players", cache_key)
        if cached:
            return cached
    
    try:
        provider = get_provider()
        
        if not game_id_list:
            games = provider.get_schedule(date)
            game_id_list = [g.id for g in games]
        
        hitters = provider.get_hitters_for_games(date, game_id_list)
        
        response = PlayersResponse(
            date=date,
            hitters=hitters,
            last_updated=datetime.now().isoformat(),
            sample_data=True if use_sample else None
        )
        
        if not use_sample:
            cache.set("players", cache_key, response, ttl_seconds=300)
        
        return response
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch players: {str(e)}")


@app.get("/player/{player_id}", response_model=PlayerDetailResponse)
async def get_player_detail(
    player_id: str,
    date: str = Query(..., description="Date in YYYY-MM-DD format")
):
    """
    Get detailed player information including stats and matchup context.
    """
    use_sample = is_sample_data_mode()
    cache_key = {"player_id": player_id, "date": date}
    if not use_sample:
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
            sample_data=True if use_sample else None
        )
        
        if not use_sample:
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
    use_sample = is_sample_data_mode()

    cache_key = {"date": date, "game_ids": ",".join(sorted(game_id_list))}
    if not use_sample and not skip_cache:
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
            sample_data=True if use_sample else None
        )

        if not use_sample:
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
    use_sample = is_sample_data_mode()
    cache_key = {"pitcher_id": pitcher_id, "date": date}
    if not use_sample and not skip_cache:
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
            sample_data=True if use_sample else None
        )

        if not use_sample:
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
