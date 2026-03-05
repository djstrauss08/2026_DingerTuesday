import { OddsSnapshot } from './types';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Stores odds snapshots for movement tracking and history.
 * Uses in-memory storage with optional file persistence.
 * 
 * In production, this would be replaced with a database (SQLite/Postgres).
 */

export interface StoredSnapshot {
  snapshot: OddsSnapshot;
  storedAt: string;
}

export interface SnapshotKey {
  playerId: string;
  date: string;
}

const MAX_HISTORY_PER_PLAYER = 50;

export class OddsSnapshotStore {
  private memoryStore: Map<string, StoredSnapshot[]> = new Map();
  private persistPath?: string;
  private persistEnabled: boolean = false;
  
  constructor(persistPath?: string) {
    if (persistPath) {
      this.persistPath = persistPath;
      this.persistEnabled = true;
      this.loadFromDisk();
    }
  }
  
  private makeKey(playerId: string, date: string): string {
    return `${playerId}:${date}`;
  }
  
  save(playerId: string, date: string, snapshot: OddsSnapshot): void {
    const key = this.makeKey(playerId, date);
    const stored: StoredSnapshot = {
      snapshot,
      storedAt: new Date().toISOString(),
    };
    
    const existing = this.memoryStore.get(key) || [];
    
    if (existing.length > 0) {
      const last = existing[existing.length - 1];
      if (this.snapshotsEqual(last.snapshot, snapshot)) {
        return;
      }
    }
    
    existing.push(stored);
    
    if (existing.length > MAX_HISTORY_PER_PLAYER) {
      existing.shift();
    }
    
    this.memoryStore.set(key, existing);
    
    if (this.persistEnabled) {
      this.saveToDisk();
    }
  }
  
  getLatest(playerId: string, date: string): OddsSnapshot | null {
    const key = this.makeKey(playerId, date);
    const history = this.memoryStore.get(key);
    
    if (!history || history.length === 0) {
      return null;
    }
    
    return history[history.length - 1].snapshot;
  }
  
  getPrevious(playerId: string, date: string): OddsSnapshot | null {
    const key = this.makeKey(playerId, date);
    const history = this.memoryStore.get(key);
    
    if (!history || history.length < 2) {
      return null;
    }
    
    return history[history.length - 2].snapshot;
  }
  
  getHistory(playerId: string, date: string, limit?: number): OddsSnapshot[] {
    const key = this.makeKey(playerId, date);
    const history = this.memoryStore.get(key) || [];
    
    const snapshots = history.map(h => h.snapshot);
    
    if (limit) {
      return snapshots.slice(-limit);
    }
    
    return snapshots;
  }
  
  getHistoryWithTimestamps(
    playerId: string, 
    date: string, 
    limit?: number
  ): StoredSnapshot[] {
    const key = this.makeKey(playerId, date);
    const history = this.memoryStore.get(key) || [];
    
    if (limit) {
      return history.slice(-limit);
    }
    
    return [...history];
  }
  
  getAllForDate(date: string): Map<string, OddsSnapshot> {
    const result = new Map<string, OddsSnapshot>();
    
    for (const [key, history] of this.memoryStore) {
      if (key.endsWith(`:${date}`) && history.length > 0) {
        const playerId = key.split(':')[0];
        result.set(playerId, history[history.length - 1].snapshot);
      }
    }
    
    return result;
  }
  
  clear(): void {
    this.memoryStore.clear();
    
    if (this.persistEnabled && this.persistPath) {
      try {
        fs.unlinkSync(this.persistPath);
      } catch {
        // File may not exist
      }
    }
  }
  
  clearForDate(date: string): void {
    for (const key of this.memoryStore.keys()) {
      if (key.endsWith(`:${date}`)) {
        this.memoryStore.delete(key);
      }
    }
    
    if (this.persistEnabled) {
      this.saveToDisk();
    }
  }
  
  getStats(): {
    totalPlayers: number;
    totalSnapshots: number;
    datesCovered: string[];
  } {
    const dates = new Set<string>();
    let totalSnapshots = 0;
    
    for (const [key, history] of this.memoryStore) {
      const date = key.split(':')[1];
      dates.add(date);
      totalSnapshots += history.length;
    }
    
    return {
      totalPlayers: this.memoryStore.size,
      totalSnapshots,
      datesCovered: Array.from(dates).sort(),
    };
  }
  
  private snapshotsEqual(a: OddsSnapshot, b: OddsSnapshot): boolean {
    if (!a.best && !b.best) return true;
    if (!a.best || !b.best) return false;
    
    return (
      a.best.priceAmerican === b.best.priceAmerican &&
      a.best.book === b.best.book &&
      a.books.length === b.books.length
    );
  }
  
  private saveToDisk(): void {
    if (!this.persistPath) return;
    
    try {
      const data: Record<string, StoredSnapshot[]> = {};
      for (const [key, value] of this.memoryStore) {
        data[key] = value;
      }
      
      const dir = path.dirname(this.persistPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      
      fs.writeFileSync(this.persistPath, JSON.stringify(data, null, 2));
    } catch (err) {
      console.error('[SnapshotStore] Failed to save to disk:', err);
    }
  }
  
  private loadFromDisk(): void {
    if (!this.persistPath || !fs.existsSync(this.persistPath)) {
      return;
    }
    
    try {
      const content = fs.readFileSync(this.persistPath, 'utf-8');
      const data = JSON.parse(content) as Record<string, StoredSnapshot[]>;
      
      for (const [key, value] of Object.entries(data)) {
        this.memoryStore.set(key, value);
      }
      
      console.log(`[SnapshotStore] Loaded ${this.memoryStore.size} player histories from disk`);
    } catch (err) {
      console.error('[SnapshotStore] Failed to load from disk:', err);
    }
  }
  
  exportToJson(): string {
    const data: Record<string, StoredSnapshot[]> = {};
    for (const [key, value] of this.memoryStore) {
      data[key] = value;
    }
    return JSON.stringify(data, null, 2);
  }
  
  importFromJson(json: string): void {
    try {
      const data = JSON.parse(json) as Record<string, StoredSnapshot[]>;
      for (const [key, value] of Object.entries(data)) {
        this.memoryStore.set(key, value);
      }
    } catch (err) {
      console.error('[SnapshotStore] Failed to import JSON:', err);
    }
  }
}

let storeInstance: OddsSnapshotStore | null = null;

export function getSnapshotStore(persistPath?: string): OddsSnapshotStore {
  if (!storeInstance) {
    storeInstance = new OddsSnapshotStore(persistPath);
  }
  return storeInstance;
}

export function resetSnapshotStore(): void {
  storeInstance = null;
}
