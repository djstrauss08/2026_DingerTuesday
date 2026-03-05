import { OddsProvider, OddsQuote } from './types';
import { ProviderConfig } from './config';
import { mapResponseToQuotes, MappingResult } from './field-mapper';
import { format, parse } from 'date-fns';

/**
 * A configurable odds provider that can be set up via JSON config.
 * Handles authentication, request building, and response mapping.
 */

export interface RequestLog {
  timestamp: string;
  provider: string;
  url: string;
  method: string;
  status?: number;
  durationMs?: number;
  error?: string;
}

export interface ProviderStats {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  avgResponseTimeMs: number;
  lastRequestAt?: string;
  lastError?: string;
}

export class ConfigurableOddsProvider implements OddsProvider {
  name: string;
  private config: ProviderConfig;
  private stats: ProviderStats = {
    totalRequests: 0,
    successfulRequests: 0,
    failedRequests: 0,
    avgResponseTimeMs: 0,
  };
  private requestLogs: RequestLog[] = [];
  private maxLogEntries = 100;
  
  constructor(config: ProviderConfig) {
    this.config = config;
    this.name = config.id;
  }
  
  getStats(): ProviderStats {
    return { ...this.stats };
  }
  
  getRecentLogs(limit: number = 10): RequestLog[] {
    return this.requestLogs.slice(-limit);
  }
  
  async isAvailable(): Promise<boolean> {
    if (!this.config.enabled) {
      return false;
    }
    
    if (!this.config.healthCheck) {
      return true;
    }
    
    try {
      const url = `${this.config.baseUrl}${this.config.healthCheck.endpoint}`;
      const response = await fetch(url, {
        method: 'GET',
        headers: this.buildAuthHeaders(),
        signal: AbortSignal.timeout(5000),
      });
      
      return response.status === this.config.healthCheck.expectedStatus;
    } catch {
      return false;
    }
  }
  
  async fetchOdds(date: string, playerIds: string[]): Promise<OddsQuote[]> {
    const startTime = Date.now();
    const url = this.buildUrl(date, playerIds);
    const method = this.config.request.method;
    
    const log: RequestLog = {
      timestamp: new Date().toISOString(),
      provider: this.name,
      url,
      method,
    };
    
    this.stats.totalRequests++;
    
    try {
      const response = await this.makeRequest(url, date, playerIds);
      
      log.status = response.status;
      log.durationMs = Date.now() - startTime;
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      const rawData = await response.json();
      const result = this.mapResponse(rawData);
      
      this.stats.successfulRequests++;
      this.updateAvgResponseTime(log.durationMs);
      this.stats.lastRequestAt = log.timestamp;
      
      this.addLog(log);
      
      return result.quotes;
    } catch (error) {
      log.durationMs = Date.now() - startTime;
      log.error = error instanceof Error ? error.message : 'Unknown error';
      
      this.stats.failedRequests++;
      this.stats.lastError = log.error;
      this.stats.lastRequestAt = log.timestamp;
      
      this.addLog(log);
      
      throw error;
    }
  }
  
  private buildUrl(date: string, playerIds: string[]): string {
    let endpoint = this.config.request.endpoint;
    
    if (this.config.request.dateParam?.location === 'path') {
      const formattedDate = this.formatDate(date);
      endpoint = endpoint.replace(`{${this.config.request.dateParam.name}}`, formattedDate);
    }
    
    const url = new URL(endpoint, this.config.baseUrl);
    
    if (this.config.request.queryParams) {
      for (const [key, value] of Object.entries(this.config.request.queryParams)) {
        url.searchParams.set(key, value);
      }
    }
    
    if (this.config.request.dateParam?.location === 'query') {
      const formattedDate = this.formatDate(date);
      url.searchParams.set(this.config.request.dateParam.name, formattedDate);
    }
    
    if (this.config.request.playerIdsParam?.location === 'query') {
      const { name, format } = this.config.request.playerIdsParam;
      if (format === 'comma') {
        url.searchParams.set(name, playerIds.join(','));
      } else if (format === 'repeated') {
        for (const id of playerIds) {
          url.searchParams.append(name, id);
        }
      }
    }
    
    if (this.config.auth.type === 'api_key_query' && this.config.auth.queryParamName) {
      const apiKey = this.getApiKey();
      if (apiKey) {
        url.searchParams.set(this.config.auth.queryParamName, apiKey);
      }
    }
    
    return url.toString();
  }
  
  private async makeRequest(
    url: string,
    date: string,
    playerIds: string[]
  ): Promise<Response> {
    const method = this.config.request.method;
    const headers = this.buildHeaders();
    
    const options: RequestInit = {
      method,
      headers,
      signal: AbortSignal.timeout(this.config.cache?.ttlSeconds 
        ? this.config.cache.ttlSeconds * 1000 
        : 10000
      ),
    };
    
    if (method === 'POST') {
      options.body = this.buildRequestBody(date, playerIds);
      headers['Content-Type'] = 'application/json';
    }
    
    return fetch(url, options);
  }
  
  private buildHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Accept': 'application/json',
      ...this.config.request.headers,
    };
    
    return { ...headers, ...this.buildAuthHeaders() };
  }
  
  private buildAuthHeaders(): Record<string, string> {
    const headers: Record<string, string> = {};
    const apiKey = this.getApiKey();
    
    switch (this.config.auth.type) {
      case 'api_key_header':
        if (apiKey && this.config.auth.headerName) {
          headers[this.config.auth.headerName] = apiKey;
        }
        break;
      case 'bearer':
        if (apiKey) {
          headers['Authorization'] = `Bearer ${apiKey}`;
        }
        break;
      case 'basic':
        if (this.config.auth.username && this.config.auth.password) {
          const credentials = btoa(
            `${this.config.auth.username}:${this.config.auth.password}`
          );
          headers['Authorization'] = `Basic ${credentials}`;
        }
        break;
    }
    
    return headers;
  }
  
  private buildRequestBody(date: string, playerIds: string[]): string {
    const body: Record<string, unknown> = {
      ...this.config.request.bodyTemplate,
    };
    
    if (this.config.request.dateParam?.location === 'body') {
      body[this.config.request.dateParam.name] = this.formatDate(date);
    }
    
    if (this.config.request.playerIdsParam?.location === 'body') {
      const { name, format } = this.config.request.playerIdsParam;
      if (format === 'array') {
        body[name] = playerIds;
      } else if (format === 'comma') {
        body[name] = playerIds.join(',');
      }
    }
    
    return JSON.stringify(body);
  }
  
  private formatDate(date: string): string {
    const dateFormat = this.config.request.dateParam?.format || 'YYYY-MM-DD';
    const parsed = parse(date, 'yyyy-MM-dd', new Date());
    
    switch (dateFormat) {
      case 'YYYYMMDD':
        return format(parsed, 'yyyyMMdd');
      case 'ISO':
        return parsed.toISOString();
      case 'UNIX':
        return String(Math.floor(parsed.getTime() / 1000));
      case 'YYYY-MM-DD':
      default:
        return date;
    }
  }
  
  private getApiKey(): string | undefined {
    const envKey = `ODDS_API_KEY_${this.config.id.toUpperCase().replace(/-/g, '_')}`;
    return process.env[envKey] || process.env.ODDS_API_KEY;
  }
  
  private mapResponse(rawData: unknown): MappingResult {
    return mapResponseToQuotes(
      rawData,
      this.config.response,
      this.name,
      true
    );
  }
  
  private updateAvgResponseTime(newTime: number): void {
    const total = this.stats.avgResponseTimeMs * (this.stats.successfulRequests - 1);
    this.stats.avgResponseTimeMs = (total + newTime) / this.stats.successfulRequests;
  }
  
  private addLog(log: RequestLog): void {
    this.requestLogs.push(log);
    if (this.requestLogs.length > this.maxLogEntries) {
      this.requestLogs.shift();
    }
  }
}
