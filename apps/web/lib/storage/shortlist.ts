import { ShortlistItem } from '../types';

const STORAGE_KEY = 'dinger-shortlist';

export interface ShortlistStore {
  getAll(): ShortlistItem[];
  add(item: Omit<ShortlistItem, 'savedAt'>): void;
  remove(playerId: string, date: string): void;
  has(playerId: string, date: string): boolean;
  updateNote(playerId: string, date: string, note: string): void;
  clear(): void;
}

class LocalStorageShortlistStore implements ShortlistStore {
  private getItems(): ShortlistItem[] {
    if (typeof window === 'undefined') {
      return [];
    }
    
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) {
        return [];
      }
      return JSON.parse(stored);
    } catch {
      return [];
    }
  }
  
  private saveItems(items: ShortlistItem[]): void {
    if (typeof window === 'undefined') {
      return;
    }
    
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      console.error('Failed to save shortlist to localStorage');
    }
  }
  
  getAll(): ShortlistItem[] {
    return this.getItems();
  }
  
  add(item: Omit<ShortlistItem, 'savedAt'>): void {
    const items = this.getItems();
    
    const existingIndex = items.findIndex(
      i => i.playerId === item.playerId && i.date === item.date
    );
    
    if (existingIndex >= 0) {
      return;
    }
    
    items.push({
      ...item,
      savedAt: new Date().toISOString(),
    });
    
    this.saveItems(items);
  }
  
  remove(playerId: string, date: string): void {
    const items = this.getItems();
    const filtered = items.filter(
      i => !(i.playerId === playerId && i.date === date)
    );
    this.saveItems(filtered);
  }
  
  has(playerId: string, date: string): boolean {
    const items = this.getItems();
    return items.some(i => i.playerId === playerId && i.date === date);
  }
  
  updateNote(playerId: string, date: string, note: string): void {
    const items = this.getItems();
    const item = items.find(i => i.playerId === playerId && i.date === date);
    
    if (item) {
      item.note = note;
      this.saveItems(items);
    }
  }
  
  clear(): void {
    if (typeof window === 'undefined') {
      return;
    }
    localStorage.removeItem(STORAGE_KEY);
  }
}

export const shortlistStore = new LocalStorageShortlistStore();

// Hook for React components
export function useShortlist() {
  return shortlistStore;
}
