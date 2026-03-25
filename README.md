# Dinger Tuesday

MLB Home Run Prop Handicapping Web App - A modern, data-driven tool for analyzing MLB HR prop bets.

## Overview

Dinger Tuesday combines MLB player statistics with prop betting odds to help you make informed decisions about home run props. The app provides:

- **Today's Slate**: View all scheduled games with probable pitchers
- **Hitters Table**: Sortable, filterable table of all hitters with HR-relevant stats
- **Player Detail**: Deep dive into individual players with splits, recent form, and odds
- **Shortlist**: Save and track your potential plays with notes
- **Real-time Odds**: Best available odds with staleness indicators and movement tracking

## Architecture

```
├── apps/
│   ├── web/              # Next.js frontend + BFF
│   │   ├── app/          # App Router pages and API routes
│   │   ├── components/   # React components
│   │   └── lib/          # Utils, types, adapters
│   └── stats-service/    # FastAPI Python service
│       └── app/          # FastAPI app with MLB Stats providers
└── packages/
    └── shared/           # Shared TypeScript types
```

## Prerequisites

- Node.js 18+ and npm/pnpm
- Python 3.10+
- pip (Python package manager)

## Quick Start

### 1. Clone and install dependencies

```bash
# Install Node dependencies
npm install

# Install Python dependencies
cd apps/stats-service
pip install -r requirements.txt
cd ../..
```

### 2. Set up environment variables

The web app comes with a pre-configured `.env.local` file with demo mode enabled. No additional setup needed for local development.

```bash
# Optional: Copy root env example for reference
cp .env.example .env
```

### 3. Start both services

```bash
# Option A: Run both concurrently (recommended)
npm run dev

# Option B: Run separately in two terminals
# Terminal 1 - Stats Service
cd apps/stats-service && uvicorn app.main:app --reload --port 8000

# Terminal 2 - Web App
cd apps/web && npm run dev
```

### 4. Open the app

Navigate to [http://localhost:3000](http://localhost:3000)

### Season stats archive (optional, faster season totals)

For **historical archive imports**, **daily active-season refresh**, DB freshness (`lastSyncedAt`), and **when MLB API is allowed** for season lines, see **[docs/season-stats-pipeline.md](docs/season-stats-pipeline.md)**. Operational details (traces, SQL counts, name+team fallback) remain in **[docs/season-archive.md](docs/season-archive.md)**.

## Odds data

Stats always come from live MLB providers. Odds use a **paid API** when `ODDS_API_BASE_URL` is set and `MOCK_ODDS` is not `true`; otherwise the [public home run props JSON feed](https://djstrauss08.github.io/HomeRunOdds/api/v1/homerun-props.json) is used when enabled, with **no fabricated sportsbook lines** as fallback (empty odds when nothing is available).

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `NEXT_PUBLIC_COMING_SOON` | Show coming soon page and block app access (for pre-launch teasers) | `false` |
| `STATS_SERVICE_URL` | URL to the Python stats service | `http://localhost:8000` |
| `MOCK_ODDS` | Set to `true` to force-disable the paid odds registry (feed / empty only) | `false` |
| `ODDS_API_BASE_URL` | Base URL for real odds API | - |
| `ODDS_API_KEY` | API key for odds provider | - |
| `HOMERUN_ODDS_FEED_URL` | Public HR props JSON (`false` / empty disables). When unset, uses the [HomeRunOdds GitHub Pages feed](https://djstrauss08.github.io/HomeRunOdds/api/v1/homerun-props.json) if no paid `ODDS_API_BASE_URL` is active | default URL |

## Key Features

### Hitters Table

The main table displays all hitters for selected games with these columns:

| Column | Description |
|--------|-------------|
| Player | Name and team |
| Matchup | Opponent and game time |
| Bats | L/R/S hitting side |
| Pitcher | Opposing starter with throwing hand |
| HR | Season home runs |
| HR/PA | Home run rate (HR ÷ PA) |
| ISO | Isolated power (SLG - AVG) |
| L14 HR | Home runs in last 14 days |
| Split ISO | ISO vs pitcher handedness |
| Best Odds | Best available HR prop odds |

### Shortlist

- Save players by clicking the star icon
- Data persists in localStorage (no account needed)
- Add notes to track your reasoning
- See current odds with staleness warnings

### Player Detail

- Full season and recent statistics
- Splits vs left/right-handed pitchers
- Current game matchup context
- Odds by sportsbook with best price highlighted
- Park factor information

## Tech Stack

### Frontend
- Next.js 14 (App Router)
- TypeScript
- Tailwind CSS
- shadcn/ui components
- TanStack Query (data fetching)
- TanStack Table (data tables)

### Backend
- Next.js API Routes (BFF layer)
- FastAPI (Python stats service)
- python-mlb-statsapi library

### Storage
- SQLite via Prisma for server-side caching
- localStorage for user shortlist
- In-memory caching for hot data

## API Endpoints

### BFF (Next.js) - `/api/`

| Endpoint | Description |
|----------|-------------|
| `GET /api/slate?date=YYYY-MM-DD` | Get games for date |
| `GET /api/hitters?date=YYYY-MM-DD&gameIds=...` | Get hitters with odds |
| `GET /api/player/:playerId?date=YYYY-MM-DD` | Get player detail |
| `GET /api/health` | Service health check |

### Stats Service - `:8000/`

| Endpoint | Description |
|----------|-------------|
| `GET /health` | Health check |
| `GET /slate?date=YYYY-MM-DD` | Get MLB schedule |
| `GET /players?date=YYYY-MM-DD&game_ids=...` | Get hitters for games |
| `GET /player/:playerId?date=YYYY-MM-DD` | Get player detail |

## Plugging In Your Own Odds API

The app uses a powerful configurable adapter system for odds data. See `apps/web/ODDS_INTEGRATION.md` for the complete guide.

### Quick Setup

1. Copy the example config:
   ```bash
   cd apps/web
   cp odds.config.example.json odds.config.json
   ```

2. Edit `odds.config.json` to match your API's structure

3. Set environment variables:
   ```bash
   export ODDS_API_KEY=your_api_key
   export MOCK_ODDS=false
   ```

4. Restart the app

### Features

- **Multiple providers** with priority-based fallback
- **Flexible field mapping** for any JSON structure
- **Movement tracking** with snapshot history
- **Debug endpoints** for testing and troubleshooting
- **Automatic staleness detection**

### Debug Tools

In development, use these endpoints to test your integration:

```bash
# Check provider health
curl http://localhost:3000/api/debug/odds?action=health

# View current config
curl http://localhost:3000/api/debug/odds?action=config

# Test fetching odds
curl -X POST http://localhost:3000/api/debug/odds?action=test-fetch \
  -H "Content-Type: application/json" \
  -d '{"date":"2024-07-15","playerIds":["592450"]}'
```

## Power Score

The Power Score is a composite metric (0-100) that evaluates a player's HR potential for a given day. It combines:

| Component | Weight | Description |
|-----------|--------|-------------|
| Season Power | 30% | Based on ISO and HR/PA rate |
| Recent Form | 25% | Last 14 days performance trend |
| Matchup | 20% | Handedness advantage vs pitcher |
| Venue | 15% | Park factor favorability |
| Odds Value | 10% | Expected vs implied probability |

### Score Interpretation

- **80-100** (Elite): Strong play candidate
- **60-79** (Strong): Worth considering
- **40-59** (Average): Neutral outlook
- **20-39** (Below Avg): Less favorable
- **0-19** (Weak): Avoid

### Filter Presets

Quick filters to find specific player profiles:

- **Hot Hitters**: 2+ HR in last 14 days
- **Favorable Parks**: Playing in hitter-friendly venues (1.05+ PF)
- **Power Elite**: Top power hitters (ISO .220+)
- **Platoon Edge**: Favorable handedness matchup
- **Value Plays**: Good power with odds available
- **High Volume**: Established power (15+ season HR)

## Cache Management

The app uses SQLite (via Prisma) to cache API responses, reducing load on external services and improving response times.

### Cache API Endpoints

```bash
# Get cache status and stats
curl http://localhost:3000/api/cache?action=status

# Refresh all data for a date
curl -X POST "http://localhost:3000/api/cache?action=refresh-all&date=2024-07-15"

# Refresh just the slate
curl -X POST "http://localhost:3000/api/cache?action=refresh-slate&date=2024-07-15"

# Refresh hitters
curl -X POST "http://localhost:3000/api/cache?action=refresh-hitters&date=2024-07-15"

# Clean expired cache entries
curl -X POST http://localhost:3000/api/cache?action=clean-expired

# Clear all cache
curl -X DELETE http://localhost:3000/api/cache

# Clear cache for specific date
curl -X DELETE "http://localhost:3000/api/cache?date=2024-07-15"

# Start auto-refresh (refreshes every 5 minutes)
curl -X POST "http://localhost:3000/api/cache?action=start-auto-refresh&date=2024-07-15"

# Stop auto-refresh
curl -X POST http://localhost:3000/api/cache?action=stop-auto-refresh
```

### Cache TTLs

| Data Type | Default TTL |
|-----------|-------------|
| Slate (games) | 5 minutes |
| Hitters | 5 minutes |
| Player details | 10 minutes |
| Odds | 1 minute |

### Stale-While-Revalidate

If the upstream service fails, the BFF will serve stale cached data (if available) with `_stale: true` in the response.

## Roadmap

### Milestone 2: Real Odds Integration - COMPLETED
- [x] Configurable odds adapter with JSON config
- [x] Multiple provider support with fallback
- [x] Odds history and movement tracking
- [x] Debug endpoints for testing

### Milestone 3: Persistence Layer - COMPLETED
- [x] Prisma + SQLite for caching
- [x] Store games, hitters, player details
- [x] Track odds snapshots with movement
- [x] Background refresh service
- [x] Cache management API and UI

### Milestone 4: Advanced Filters & Analytics - COMPLETED
- [x] Power Score composite metric (0-100)
- [x] Advanced filter panel with sliders
- [x] Quick filter presets (Hot Hitters, Favorable Parks, etc.)
- [x] Color-coded stat values
- [x] Sortable columns with direction indicators
- [x] Power score breakdown on player detail page

### Future Enhancements
- [ ] User accounts and cloud shortlist sync
- [ ] Statcast integration (exit velocity, launch angle, barrel rate)
- [ ] Custom alerts and notifications
- [ ] Scheduled background jobs (cron)
- [ ] Historical analysis and trends
- [ ] Player comparison tool
- [ ] Export to CSV

## Disclaimer

This is an informational tool only, not betting advice. Always gamble responsibly. Data is sourced from MLB Stats API. Odds displayed are for reference only.

## License

Private - All rights reserved.
