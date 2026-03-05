import { FieldMapping, MarketTypeMapping, ResponseMapping } from './config';
import { OddsMarketType, OddsQuote } from './types';
import { americanToImplied, createOddsId } from './utils';

/**
 * Maps raw API responses to normalized OddsQuote objects.
 * Handles nested paths, type transformations, and defaults.
 */

export function getNestedValue(obj: unknown, path: string): unknown {
  if (!path || path === '') return obj;
  
  const parts = path.split('.');
  let current: unknown = obj;
  
  for (const part of parts) {
    if (current === null || current === undefined) {
      return undefined;
    }
    
    if (part.includes('[')) {
      const [key, indexStr] = part.split('[');
      const index = parseInt(indexStr.replace(']', ''), 10);
      current = (current as Record<string, unknown>)[key];
      if (Array.isArray(current)) {
        current = current[index];
      }
    } else {
      current = (current as Record<string, unknown>)[part];
    }
  }
  
  return current;
}

export function applyTransform(
  value: unknown,
  transform?: FieldMapping['transform']
): string | number | boolean | null {
  if (value === null || value === undefined) {
    return null;
  }
  
  switch (transform) {
    case 'string':
      return String(value);
    case 'number':
      const num = Number(value);
      return isNaN(num) ? null : num;
    case 'boolean':
      return Boolean(value);
    case 'timestamp':
      if (typeof value === 'number') {
        return new Date(value * 1000).toISOString();
      }
      return String(value);
    default:
      if (typeof value === 'object') {
        return JSON.stringify(value);
      }
      return value as string | number | boolean;
  }
}

export function extractField(
  obj: unknown,
  mapping: FieldMapping
): string | number | boolean | null {
  const rawValue = getNestedValue(obj, mapping.path);
  
  if (rawValue === null || rawValue === undefined) {
    return mapping.default ?? null;
  }
  
  return applyTransform(rawValue, mapping.transform);
}

export function extractMarketType(
  obj: unknown,
  mapping?: MarketTypeMapping
): OddsMarketType {
  if (!mapping) {
    return 'PLAYER_HOME_RUN';
  }
  
  const rawValue = getNestedValue(obj, mapping.field);
  if (rawValue === null || rawValue === undefined) {
    return mapping.default;
  }
  
  const strValue = String(rawValue).toLowerCase();
  
  for (const [pattern, marketType] of Object.entries(mapping.values)) {
    if (strValue.includes(pattern.toLowerCase())) {
      return marketType;
    }
  }
  
  return mapping.default;
}

export interface MappingResult {
  quotes: OddsQuote[];
  errors: MappingError[];
}

export interface MappingError {
  index: number;
  field: string;
  message: string;
  rawValue?: unknown;
}

export function mapResponseToQuotes(
  rawResponse: unknown,
  mapping: ResponseMapping,
  source: string,
  logErrors: boolean = true
): MappingResult {
  const quotes: OddsQuote[] = [];
  const errors: MappingError[] = [];
  
  let items: unknown[];
  
  if (mapping.rootPath) {
    const root = getNestedValue(rawResponse, mapping.rootPath);
    items = Array.isArray(root) ? root : [root];
  } else if (Array.isArray(rawResponse)) {
    items = rawResponse;
  } else {
    items = [rawResponse];
  }
  
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    
    try {
      const book = extractField(item, mapping.book);
      const playerId = extractField(item, mapping.playerId);
      const priceAmericanRaw = extractField(item, mapping.priceAmerican);
      const eventId = extractField(item, mapping.eventId);
      const timestamp = extractField(item, mapping.timestamp);
      
      if (!book) {
        errors.push({ index: i, field: 'book', message: 'Missing book' });
        continue;
      }
      if (!playerId) {
        errors.push({ index: i, field: 'playerId', message: 'Missing playerId' });
        continue;
      }
      if (priceAmericanRaw === null) {
        errors.push({ index: i, field: 'priceAmerican', message: 'Missing price' });
        continue;
      }
      
      const priceAmerican = Number(priceAmericanRaw);
      if (isNaN(priceAmerican)) {
        errors.push({ 
          index: i, 
          field: 'priceAmerican', 
          message: 'Invalid price', 
          rawValue: priceAmericanRaw 
        });
        continue;
      }
      
      const playerName = mapping.playerName 
        ? extractField(item, mapping.playerName) 
        : undefined;
      
      const line = mapping.line 
        ? Number(extractField(item, mapping.line) ?? 0.5) 
        : 0.5;
      
      const marketType = extractMarketType(item, mapping.marketType);
      const timestampStr = String(timestamp || new Date().toISOString());
      
      quotes.push({
        id: createOddsId(String(book), String(playerId), marketType, timestampStr),
        book: String(book),
        marketType,
        eventId: String(eventId || 'unknown'),
        playerId: String(playerId),
        playerName: playerName ? String(playerName) : undefined,
        line: isNaN(line) ? 0.5 : line,
        priceAmerican,
        impliedProb: americanToImplied(priceAmerican),
        timestamp: timestampStr,
        source,
      });
    } catch (err) {
      errors.push({
        index: i,
        field: 'unknown',
        message: err instanceof Error ? err.message : 'Unknown error',
      });
    }
  }
  
  if (logErrors && errors.length > 0) {
    console.warn(`[OddsMapper] ${errors.length} mapping errors for ${source}:`, errors.slice(0, 5));
  }
  
  return { quotes, errors };
}
