import { OddsProvider, OddsSnapshot } from './types';
import { groupQuotesToSnapshot } from './utils';
import { mockOddsProvider } from './mock-provider';
import { getOddsRegistry } from './provider-registry';
import { loadOddsConfig } from './config-loader';

/**
 * Main entry point for odds fetching.
 * 
 * This module provides backward-compatible functions while using
 * the new provider registry system under the hood.
 * 
 * For advanced usage (multiple providers, movement tracking, etc.),
 * use the OddsProviderRegistry directly.
 */

let initialized = false;

function ensureInitialized(): void {
  if (initialized) return;
  
  const config = loadOddsConfig();
  const registry = getOddsRegistry(config);
  
  initialized = true;
  console.log('[OddsAdapter] Initialized with config:', {
    providers: config.providers.map(p => p.id),
    fallbackToMock: config.fallbackToMock,
  });
}

export function getOddsProvider(): OddsProvider {
  const useMock = process.env.MOCK_ODDS === 'true' || !process.env.ODDS_API_BASE_URL;
  
  if (useMock) {
    return mockOddsProvider;
  }
  
  ensureInitialized();
  
  const registry = getOddsRegistry();
  const stats = registry.getStats();
  
  const firstProvider = Object.keys(stats.providers)[0];
  if (firstProvider) {
    return registry.getProvider(firstProvider) || mockOddsProvider;
  }
  
  return mockOddsProvider;
}

export async function fetchOddsForPlayers(
  date: string,
  playerIds: string[],
  eventId: string
): Promise<Map<string, OddsSnapshot>> {
  const useMock = process.env.MOCK_ODDS === 'true' || !process.env.ODDS_API_BASE_URL;
  
  if (useMock) {
    const quotes = await mockOddsProvider.fetchOdds(date, playerIds);
    const snapshots = new Map<string, OddsSnapshot>();
    
    for (const playerId of playerIds) {
      const snapshot = groupQuotesToSnapshot(
        quotes,
        playerId,
        eventId,
        'PLAYER_HOME_RUN'
      );
      snapshots.set(playerId, snapshot);
    }
    
    return snapshots;
  }
  
  ensureInitialized();
  
  const registry = getOddsRegistry();
  return registry.fetchOddsSnapshots(date, playerIds, eventId);
}
