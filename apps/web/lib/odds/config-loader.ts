import { OddsConfig, ProviderConfig, DEFAULT_ODDS_CONFIG } from './config';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Loads odds configuration from environment variables and config files.
 * 
 * Configuration priority (highest to lowest):
 * 1. Environment variables
 * 2. Local config file (odds.config.json)
 * 3. Default config
 */

const CONFIG_FILE_NAMES = [
  'odds.config.json',
  'odds.config.local.json',
];

export function loadOddsConfig(): OddsConfig {
  let config: OddsConfig = { ...DEFAULT_ODDS_CONFIG };
  
  const fileConfig = loadConfigFromFile();
  if (fileConfig) {
    config = mergeConfigs(config, fileConfig);
  }
  
  config = applyEnvironmentOverrides(config);
  
  return config;
}

function loadConfigFromFile(): Partial<OddsConfig> | null {
  for (const fileName of CONFIG_FILE_NAMES) {
    const filePath = path.join(process.cwd(), fileName);
    
    if (fs.existsSync(filePath)) {
      try {
        const content = fs.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(content);
        console.log(`[OddsConfig] Loaded config from ${fileName}`);
        return parsed;
      } catch (err) {
        console.error(`[OddsConfig] Failed to parse ${fileName}:`, err);
      }
    }
  }
  
  return null;
}

function applyEnvironmentOverrides(config: OddsConfig): OddsConfig {
  if (process.env.MOCK_ODDS === 'true') {
    config.fallbackToMock = true;
  } else if (process.env.MOCK_ODDS === 'false') {
    config.fallbackToMock = false;
  }
  
  if (process.env.ODDS_STALE_THRESHOLD) {
    const threshold = parseInt(process.env.ODDS_STALE_THRESHOLD, 10);
    if (!isNaN(threshold)) {
      config.defaults.staleThresholdSeconds = threshold;
    }
  }
  
  if (process.env.ODDS_CACHE_TTL) {
    const ttl = parseInt(process.env.ODDS_CACHE_TTL, 10);
    if (!isNaN(ttl)) {
      config.defaults.cacheTtlSeconds = ttl;
    }
  }
  
  if (process.env.ODDS_DEBUG === 'true') {
    config.debug.logRequests = true;
    config.debug.logResponses = true;
    config.debug.logMappingErrors = true;
  }
  
  if (process.env.ODDS_API_BASE_URL) {
    const envProvider = createProviderFromEnv();
    if (envProvider) {
      const existingIndex = config.providers.findIndex(p => p.id === 'env');
      if (existingIndex >= 0) {
        config.providers[existingIndex] = envProvider;
      } else {
        config.providers.unshift(envProvider);
      }
    }
  }
  
  return config;
}

function createProviderFromEnv(): ProviderConfig | null {
  const baseUrl = process.env.ODDS_API_BASE_URL;
  if (!baseUrl) return null;
  
  return {
    id: 'env',
    name: 'Environment Provider',
    enabled: true,
    priority: 1,
    baseUrl,
    auth: {
      type: process.env.ODDS_API_AUTH_TYPE as any || 'bearer',
      headerName: process.env.ODDS_API_AUTH_HEADER || 'X-API-Key',
    },
    request: {
      method: (process.env.ODDS_API_METHOD as any) || 'GET',
      endpoint: process.env.ODDS_API_ENDPOINT || '/player-props',
      dateParam: {
        name: process.env.ODDS_API_DATE_PARAM || 'date',
        format: 'YYYY-MM-DD',
        location: 'query',
      },
      playerIdsParam: {
        name: process.env.ODDS_API_PLAYERS_PARAM || 'playerIds',
        format: 'comma',
        location: 'query',
      },
    },
    response: {
      rootPath: process.env.ODDS_API_ROOT_PATH || '',
      book: { path: process.env.ODDS_API_BOOK_PATH || 'book' },
      eventId: { path: process.env.ODDS_API_EVENT_PATH || 'eventId' },
      playerId: { path: process.env.ODDS_API_PLAYER_PATH || 'playerId' },
      playerName: { path: process.env.ODDS_API_PLAYER_NAME_PATH || 'playerName' },
      priceAmerican: { path: process.env.ODDS_API_PRICE_PATH || 'price' },
      timestamp: { path: process.env.ODDS_API_TIMESTAMP_PATH || 'timestamp' },
    },
    cache: {
      ttlSeconds: 60,
      staleThresholdSeconds: 300,
    },
  };
}

function mergeConfigs(base: OddsConfig, override: Partial<OddsConfig>): OddsConfig {
  return {
    providers: override.providers || base.providers,
    defaults: { ...base.defaults, ...override.defaults },
    fallbackToMock: override.fallbackToMock ?? base.fallbackToMock,
    debug: { ...base.debug, ...override.debug },
  };
}

export function createSampleConfigFile(): string {
  const sampleConfig: OddsConfig = {
    providers: [
      {
        id: 'my-odds-api',
        name: 'My Odds API',
        enabled: true,
        priority: 1,
        baseUrl: 'https://api.example.com',
        auth: {
          type: 'bearer',
        },
        request: {
          method: 'GET',
          endpoint: '/v1/mlb/player-props',
          dateParam: {
            name: 'date',
            format: 'YYYY-MM-DD',
            location: 'query',
          },
          playerIdsParam: {
            name: 'players',
            format: 'comma',
            location: 'query',
          },
          queryParams: {
            market: 'home_run',
            sport: 'mlb',
          },
        },
        response: {
          rootPath: 'data.props',
          book: { path: 'sportsbook' },
          eventId: { path: 'game.id' },
          playerId: { path: 'player.mlbamId', transform: 'string' },
          playerName: { path: 'player.fullName' },
          line: { path: 'line', default: 0.5 },
          priceAmerican: { path: 'odds.american', transform: 'number' },
          timestamp: { path: 'updatedAt', transform: 'timestamp' },
          marketType: {
            field: 'marketType',
            values: {
              'home_run': 'PLAYER_HOME_RUN',
              'hr': 'PLAYER_HOME_RUN',
              'total_bases': 'PLAYER_TOTAL_BASES',
              'hits': 'PLAYER_HITS',
            },
            default: 'PLAYER_HOME_RUN',
          },
        },
        rateLimit: {
          requestsPerMinute: 30,
          requestsPerHour: 500,
        },
        cache: {
          ttlSeconds: 60,
          staleThresholdSeconds: 300,
        },
        healthCheck: {
          endpoint: '/health',
          expectedStatus: 200,
        },
      },
    ],
    defaults: {
      staleThresholdSeconds: 300,
      cacheTtlSeconds: 60,
      requestTimeoutMs: 10000,
      retryAttempts: 2,
      retryDelayMs: 1000,
    },
    fallbackToMock: true,
    debug: {
      logRequests: true,
      logResponses: false,
      logMappingErrors: true,
    },
  };
  
  return JSON.stringify(sampleConfig, null, 2);
}
