import type { OddsProvider, OddsQuote } from './types';

/** No fabricated lines — used when no paid provider and no public feed data. */
export const emptyOddsProvider: OddsProvider = {
  name: 'none',
  async isAvailable() {
    return true;
  },
  async fetchOdds(): Promise<OddsQuote[]> {
    return [];
  },
};
