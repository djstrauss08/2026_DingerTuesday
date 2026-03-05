import { OddsProvider, OddsQuote, OddsMarketType } from './types';
import { americanToImplied, createOddsId } from './utils';

const BOOKS = ['draftkings', 'fanduel', 'betmgm', 'caesars'];

function getRandomPrice(): number {
  const baseOdds = [200, 250, 300, 350, 400, 450, 500, 550, 600, 700, 800];
  return baseOdds[Math.floor(Math.random() * baseOdds.length)];
}

function shouldHaveOdds(): boolean {
  return Math.random() > 0.3;
}

export class MockOddsProvider implements OddsProvider {
  name = 'mock';
  
  async isAvailable(): Promise<boolean> {
    return true;
  }
  
  async fetchOdds(date: string, playerIds: string[]): Promise<OddsQuote[]> {
    const quotes: OddsQuote[] = [];
    const now = new Date().toISOString();
    
    for (const playerId of playerIds) {
      if (!shouldHaveOdds()) {
        continue;
      }
      
      const numBooks = Math.floor(Math.random() * 3) + 1;
      const selectedBooks = BOOKS.slice(0, numBooks);
      
      for (const book of selectedBooks) {
        const priceAmerican = getRandomPrice();
        const marketType: OddsMarketType = 'PLAYER_HOME_RUN';
        
        quotes.push({
          id: createOddsId(book, playerId, marketType, now),
          book,
          marketType,
          eventId: `${date}-game`,
          playerId,
          playerName: undefined,
          line: 0.5,
          priceAmerican,
          impliedProb: americanToImplied(priceAmerican),
          timestamp: now,
          source: 'mock',
        });
      }
    }
    
    return quotes;
  }
}

export const mockOddsProvider = new MockOddsProvider();
