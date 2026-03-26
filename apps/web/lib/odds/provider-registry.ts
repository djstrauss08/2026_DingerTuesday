import { OddsProvider, OddsQuote, OddsSnapshot } from './types';
import { OddsConfig, ProviderConfig, DEFAULT_ODDS_CONFIG, validateProviderConfig } from './config';
import { ConfigurableOddsProvider, ProviderStats } from './configurable-provider';
import { MockOddsProvider } from './mock-provider';
import { groupQuotesToSnapshot, computeMovement } from './utils';
import { OddsSnapshotStore } from './snapshot-store';

/**
 * Registry that manages multiple odds providers with fallback logic.
 * Handles provider health checks, fallback to mock, and snapshot management.
 */

export interface RegistryStats {
  providers: Record<string, {
    config: { id: string; name: string; enabled: boolean; priority: number };
    stats: ProviderStats;
    available: boolean;
  }>;
  lastFetchAt?: string;
  lastFetchProvider?: string;
  totalFetches: number;
  fallbacksToMock: number;
}

export class OddsProviderRegistry {
  private providers: Map<string, OddsProvider> = new Map();
  private providerConfigs: Map<string, ProviderConfig> = new Map();
  private config: OddsConfig;
  private mockProvider: MockOddsProvider;
  private snapshotStore: OddsSnapshotStore;
  
  private stats = {
    totalFetches: 0,
    fallbacksToMock: 0,
    lastFetchAt: undefined as string | undefined,
    lastFetchProvider: undefined as string | undefined,
  };
  
  constructor(config?: Partial<OddsConfig>) {
    this.config = { ...DEFAULT_ODDS_CONFIG, ...config };
    this.mockProvider = new MockOddsProvider();
    this.snapshotStore = new OddsSnapshotStore();
    
    this.initializeProviders();
  }
  
  private initializeProviders(): void {
    for (const providerConfig of this.config.providers) {
      this.registerProvider(providerConfig);
    }
  }
  
  registerProvider(config: ProviderConfig): void {
    const errors = validateProviderConfig(config);
    if (errors.length > 0) {
      console.error(`[OddsRegistry] Invalid provider config for ${config.id}:`, errors);
      return;
    }
    
    const provider = new ConfigurableOddsProvider(config);
    this.providers.set(config.id, provider);
    this.providerConfigs.set(config.id, config);
    
    console.log(`[OddsRegistry] Registered provider: ${config.id} (priority: ${config.priority})`);
  }
  
  unregisterProvider(id: string): void {
    this.providers.delete(id);
    this.providerConfigs.delete(id);
  }
  
  getProvider(id: string): OddsProvider | undefined {
    return this.providers.get(id);
  }
  
  private getSortedProviders(): Array<{ id: string; provider: OddsProvider; config: ProviderConfig }> {
    const entries: Array<{ id: string; provider: OddsProvider; config: ProviderConfig }> = [];
    
    for (const [id, provider] of this.providers) {
      const config = this.providerConfigs.get(id);
      if (config && config.enabled) {
        entries.push({ id, provider, config });
      }
    }
    
    return entries.sort((a, b) => a.config.priority - b.config.priority);
  }
  
  async fetchOdds(date: string, playerIds: string[]): Promise<OddsQuote[]> {
    this.stats.totalFetches++;
    
    const sortedProviders = this.getSortedProviders();
    
    for (const { id, provider } of sortedProviders) {
      try {
        const isAvailable = await provider.isAvailable();
        if (!isAvailable) {
          console.log(`[OddsRegistry] Provider ${id} unavailable, trying next`);
          continue;
        }
        
        if (this.config.debug.logRequests) {
          console.log(`[OddsRegistry] Fetching from ${id} for ${playerIds.length} players`);
        }
        
        const quotes = await provider.fetchOdds(date, playerIds);
        
        this.stats.lastFetchAt = new Date().toISOString();
        this.stats.lastFetchProvider = id;
        
        if (this.config.debug.logResponses) {
          console.log(`[OddsRegistry] Got ${quotes.length} quotes from ${id}`);
        }
        
        return quotes;
      } catch (error) {
        console.error(`[OddsRegistry] Provider ${id} failed:`, error);
        continue;
      }
    }
    
    if (this.config.fallbackToMock) {
      console.log('[OddsRegistry] All providers failed, falling back to mock');
      this.stats.fallbacksToMock++;
      return this.mockProvider.fetchOdds(date, playerIds);
    }
    
    return [];
  }
  
  async fetchOddsSnapshots(
    date: string,
    playerIds: string[],
    eventId: string
  ): Promise<Map<string, OddsSnapshot>> {
    const quotes = await this.fetchOdds(date, playerIds);
    // BFF always groups by a slate-scoped id (e.g. `${date}-slate`). Provider
    // payloads use per-game event ids, so quotes would never match without this.
    const quotesForSlate = quotes.map((q) => ({ ...q, eventId }));
    const snapshots = new Map<string, OddsSnapshot>();
    const staleThreshold = this.config.defaults.staleThresholdSeconds * 1000;
    
    for (const playerId of playerIds) {
      const snapshot = groupQuotesToSnapshot(
        quotesForSlate,
        playerId,
        eventId,
        'PLAYER_HOME_RUN',
        staleThreshold
      );
      
      const previousSnapshot = this.snapshotStore.getLatest(playerId, date);
      const snapshotWithMovement = previousSnapshot 
        ? computeMovement(snapshot, previousSnapshot)
        : snapshot;
      
      if (snapshot.best) {
        this.snapshotStore.save(playerId, date, snapshotWithMovement);
      }
      
      snapshots.set(playerId, snapshotWithMovement);
    }
    
    return snapshots;
  }
  
  async checkHealth(): Promise<Record<string, boolean>> {
    const health: Record<string, boolean> = {};
    
    for (const [id, provider] of this.providers) {
      try {
        health[id] = await provider.isAvailable();
      } catch {
        health[id] = false;
      }
    }
    
    health['mock'] = await this.mockProvider.isAvailable();
    
    return health;
  }
  
  getStats(): RegistryStats {
    const providerStats: RegistryStats['providers'] = {};
    
    for (const [id, provider] of this.providers) {
      const config = this.providerConfigs.get(id)!;
      const stats = (provider as ConfigurableOddsProvider).getStats?.() || {
        totalRequests: 0,
        successfulRequests: 0,
        failedRequests: 0,
        avgResponseTimeMs: 0,
      };
      
      providerStats[id] = {
        config: {
          id: config.id,
          name: config.name,
          enabled: config.enabled,
          priority: config.priority,
        },
        stats,
        available: config.enabled,
      };
    }
    
    return {
      providers: providerStats,
      ...this.stats,
    };
  }
  
  getSnapshotHistory(playerId: string, date: string, limit?: number): OddsSnapshot[] {
    return this.snapshotStore.getHistory(playerId, date, limit);
  }
  
  clearSnapshotHistory(): void {
    this.snapshotStore.clear();
  }
}

let registryInstance: OddsProviderRegistry | null = null;

export function getOddsRegistry(config?: Partial<OddsConfig>): OddsProviderRegistry {
  if (!registryInstance) {
    registryInstance = new OddsProviderRegistry(config);
  }
  return registryInstance;
}

export function resetOddsRegistry(): void {
  registryInstance = null;
}
