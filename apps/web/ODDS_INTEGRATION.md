# Odds API Integration Guide

This guide explains how to integrate your odds API with Dinger Tuesday.

## Quick Start

1. Copy the example config and customize it:
   ```bash
   cp odds.config.example.json odds.config.json
   ```

2. Set your API key in environment:
   ```bash
   export ODDS_API_KEY=your_api_key_here
   export MOCK_ODDS=false
   ```

3. Restart the app

## Configuration Options

### Provider Configuration

Each provider in the `providers` array has these fields:

| Field | Required | Description |
|-------|----------|-------------|
| `id` | Yes | Unique identifier (used for API key env var) |
| `name` | Yes | Display name for logs/debugging |
| `enabled` | Yes | Whether this provider is active |
| `priority` | Yes | Lower number = tried first |
| `baseUrl` | Yes | Base URL for the API |
| `auth` | Yes | Authentication configuration |
| `request` | Yes | How to make requests |
| `response` | Yes | How to map responses |
| `rateLimit` | No | Rate limiting settings |
| `cache` | No | Caching settings |
| `healthCheck` | No | Health check endpoint |

### Authentication Types

```json
// Bearer token (Authorization: Bearer <token>)
{
  "type": "bearer"
}

// API key in header
{
  "type": "api_key_header",
  "headerName": "X-API-Key"
}

// API key in query string
{
  "type": "api_key_query",
  "queryParamName": "apiKey"
}

// Basic auth
{
  "type": "basic",
  "username": "user",
  "password": "pass"
}
```

### Request Configuration

```json
{
  "method": "GET",           // or "POST"
  "endpoint": "/v1/props",   // path after baseUrl
  
  // How to pass the date
  "dateParam": {
    "name": "date",          // parameter name
    "format": "YYYY-MM-DD",  // YYYY-MM-DD, YYYYMMDD, ISO, or UNIX
    "location": "query"      // query, path, or body
  },
  
  // How to pass player IDs
  "playerIdsParam": {
    "name": "playerIds",
    "format": "comma",       // comma, array, or repeated
    "location": "query"      // query or body
  },
  
  // Additional static parameters
  "queryParams": {
    "market": "home_run"
  },
  
  // For POST requests, template for body
  "bodyTemplate": {
    "sport": "MLB"
  }
}
```

### Response Mapping

The response mapping tells the system how to extract data from your API's response.

```json
{
  // Path to the array of prop data (empty string if root is array)
  "rootPath": "data.props",
  
  // Required fields
  "book": {
    "path": "sportsbook",      // dot notation path
    "transform": "string"       // optional: string, number, boolean, timestamp
  },
  "playerId": {
    "path": "player.mlbamId",
    "transform": "string"
  },
  "priceAmerican": {
    "path": "odds.american",
    "transform": "number"
  },
  "eventId": {
    "path": "game.id"
  },
  "timestamp": {
    "path": "updatedAt"
  },
  
  // Optional fields
  "playerName": {
    "path": "player.name"
  },
  "line": {
    "path": "line",
    "default": 0.5
  },
  
  // Market type mapping (for multi-market APIs)
  "marketType": {
    "field": "market",
    "values": {
      "home_run": "PLAYER_HOME_RUN",
      "total_bases": "PLAYER_TOTAL_BASES"
    },
    "default": "PLAYER_HOME_RUN"
  }
}
```

## Environment Variables

Instead of a config file, you can use environment variables for simple setups:

```bash
# Required
ODDS_API_BASE_URL=https://api.example.com
ODDS_API_KEY=your_key

# Optional
ODDS_API_ENDPOINT=/v1/props
ODDS_API_METHOD=GET
ODDS_API_AUTH_TYPE=bearer
ODDS_API_DATE_PARAM=date
ODDS_API_PLAYERS_PARAM=playerIds

# Response mapping
ODDS_API_ROOT_PATH=data
ODDS_API_BOOK_PATH=book
ODDS_API_PLAYER_PATH=playerId
ODDS_API_PRICE_PATH=price
ODDS_API_TIMESTAMP_PATH=timestamp
```

## Per-Provider API Keys

If you have multiple providers, set keys per provider:

```bash
ODDS_API_KEY_PRIMARY_ODDS_API=key_for_primary
ODDS_API_KEY_BACKUP_ODDS_API=key_for_backup
```

The environment variable name is `ODDS_API_KEY_` + provider ID in uppercase with hyphens replaced by underscores.

## Debug Endpoints

In development mode, these endpoints are available:

```bash
# Get system status
GET /api/debug/odds?action=status

# Check provider health
GET /api/debug/odds?action=health

# View current config (sanitized)
GET /api/debug/odds?action=config

# Download sample config
GET /api/debug/odds?action=sample-config

# View snapshots for a date
GET /api/debug/odds?action=snapshots&date=2024-07-15

# View price history for a player
GET /api/debug/odds?action=history&playerId=592450&date=2024-07-15

# Test fetching odds
POST /api/debug/odds?action=test-fetch
Body: { "date": "2024-07-15", "playerIds": ["592450", "545361"] }

# Clear snapshot history
POST /api/debug/odds?action=clear-snapshots&date=2024-07-15
```

## Example API Response Formats

### Format A: Flat Array

```json
[
  {
    "book": "draftkings",
    "eventId": "mlb-2024-07-15-nyy-bos",
    "playerId": "592450",
    "playerName": "Aaron Judge",
    "line": 0.5,
    "price": 320,
    "updatedAt": "2024-07-15T18:30:00Z"
  }
]
```

Config:
```json
{
  "rootPath": "",
  "book": { "path": "book" },
  "eventId": { "path": "eventId" },
  "playerId": { "path": "playerId" },
  "priceAmerican": { "path": "price" },
  "timestamp": { "path": "updatedAt" }
}
```

### Format B: Nested Structure

```json
{
  "status": "ok",
  "data": {
    "props": [
      {
        "sportsbook": "FanDuel",
        "game": { "id": "12345", "teams": "NYY @ BOS" },
        "player": { "mlbamId": 592450, "name": "Aaron Judge" },
        "market": "home_run",
        "odds": { "american": 280, "decimal": 3.8 },
        "meta": { "updatedAt": 1721068200 }
      }
    ]
  }
}
```

Config:
```json
{
  "rootPath": "data.props",
  "book": { "path": "sportsbook" },
  "eventId": { "path": "game.id" },
  "playerId": { "path": "player.mlbamId", "transform": "string" },
  "playerName": { "path": "player.name" },
  "priceAmerican": { "path": "odds.american" },
  "timestamp": { "path": "meta.updatedAt", "transform": "timestamp" }
}
```

## Movement Tracking

The system automatically tracks price movements:

1. When odds are fetched, the current snapshot is compared to the previous
2. Movement direction (UP/DOWN/FLAT) is calculated
3. History is stored in memory (up to 50 snapshots per player per day)
4. The UI displays movement indicators

To persist history across restarts, enable snapshot persistence (coming in Milestone 3).

## Troubleshooting

### No odds showing

1. Check provider health: `/api/debug/odds?action=health`
2. Check config: `/api/debug/odds?action=config`
3. Test fetch: `POST /api/debug/odds?action=test-fetch`
4. Check logs for mapping errors

### Wrong data being extracted

1. Enable response logging: `"logResponses": true` in config
2. Check the debug endpoint output
3. Verify your field paths match the actual response structure

### Rate limiting issues

Configure rate limits in the provider config:
```json
{
  "rateLimit": {
    "requestsPerMinute": 30,
    "requestsPerHour": 500
  }
}
```

## Next Steps (Milestone 3)

- SQLite persistence for snapshots
- Background refresh jobs
- Alerts for significant price movements
- Historical analysis tools
