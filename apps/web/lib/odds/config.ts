import { OddsMarketType } from './types';

/**
 * Configuration schema for odds providers.
 * This allows any odds API to be mapped to our normalized schema.
 */

export type AuthType = 'none' | 'api_key_header' | 'api_key_query' | 'bearer' | 'basic';

export type HttpMethod = 'GET' | 'POST';

export interface ProviderAuthConfig {
  type: AuthType;
  headerName?: string;
  queryParamName?: string;
  username?: string;
  password?: string;
}

export interface FieldMapping {
  path: string;
  transform?: 'string' | 'number' | 'boolean' | 'timestamp';
  default?: string | number | boolean | null;
}

export interface MarketTypeMapping {
  field: string;
  values: Record<string, OddsMarketType>;
  default: OddsMarketType;
}

export interface ResponseMapping {
  rootPath?: string;
  
  book: FieldMapping;
  eventId: FieldMapping;
  playerId: FieldMapping;
  playerName?: FieldMapping;
  line?: FieldMapping;
  priceAmerican: FieldMapping;
  timestamp: FieldMapping;
  marketType?: MarketTypeMapping;
}

export interface RequestConfig {
  method: HttpMethod;
  endpoint: string;
  
  queryParams?: Record<string, string>;
  bodyTemplate?: Record<string, unknown>;
  
  dateParam?: {
    name: string;
    format: 'YYYY-MM-DD' | 'YYYYMMDD' | 'ISO' | 'UNIX';
    location: 'query' | 'path' | 'body';
  };
  
  playerIdsParam?: {
    name: string;
    format: 'comma' | 'array' | 'repeated';
    location: 'query' | 'body';
  };
  
  headers?: Record<string, string>;
}

export interface ProviderConfig {
  id: string;
  name: string;
  enabled: boolean;
  priority: number;
  
  baseUrl: string;
  auth: ProviderAuthConfig;
  
  request: RequestConfig;
  response: ResponseMapping;
  
  rateLimit?: {
    requestsPerMinute: number;
    requestsPerHour?: number;
  };
  
  cache?: {
    ttlSeconds: number;
    staleThresholdSeconds: number;
  };
  
  healthCheck?: {
    endpoint: string;
    expectedStatus: number;
  };
}

export interface OddsConfig {
  providers: ProviderConfig[];
  
  defaults: {
    staleThresholdSeconds: number;
    cacheTtlSeconds: number;
    requestTimeoutMs: number;
    retryAttempts: number;
    retryDelayMs: number;
  };
  
  fallbackToMock: boolean;
  
  debug: {
    logRequests: boolean;
    logResponses: boolean;
    logMappingErrors: boolean;
  };
}

export const DEFAULT_ODDS_CONFIG: OddsConfig = {
  providers: [],
  defaults: {
    staleThresholdSeconds: 300,
    cacheTtlSeconds: 60,
    requestTimeoutMs: 10000,
    retryAttempts: 2,
    retryDelayMs: 1000,
  },
  fallbackToMock: false,
  debug: {
    logRequests: process.env.NODE_ENV === 'development',
    logResponses: false,
    logMappingErrors: true,
  },
};

export function validateProviderConfig(config: ProviderConfig): string[] {
  const errors: string[] = [];
  
  if (!config.id) errors.push('Provider id is required');
  if (!config.name) errors.push('Provider name is required');
  if (!config.baseUrl) errors.push('Provider baseUrl is required');
  
  if (!config.request?.endpoint) {
    errors.push('Provider request.endpoint is required');
  }
  
  if (!config.response?.book?.path) {
    errors.push('Response mapping for book is required');
  }
  if (!config.response?.playerId?.path) {
    errors.push('Response mapping for playerId is required');
  }
  if (!config.response?.priceAmerican?.path) {
    errors.push('Response mapping for priceAmerican is required');
  }
  
  return errors;
}
