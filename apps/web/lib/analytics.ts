import type { HitterDailyRow, PitcherRow, AttackScoreBreakdown } from './types';

/**
 * Analytics and computed metrics for HR prop handicapping
 */

export type PowerScore = {
  total: number;        // 0-100 composite score
  seasonPower: number;  // 0-100 based on ISO and HR rate
  recentForm: number;   // 0-100 based on recent performance
  matchup: number;      // 0-100 based on pitcher handedness edge
  venue: number;        // 0-100 based on park factor
  odds: number;         // 0-100 based on implied probability vs expected
};

export type FilterPreset = {
  id: string;
  name: string;
  description: string;
  icon: string;
  filters: HitterFilters;
};

export type HitterFilters = {
  minIso?: number;
  maxIso?: number;
  minHr?: number;
  minHrPerPa?: number;
  minParkFactor?: number;
  maxParkFactor?: number;
  pitcherThrows?: 'L' | 'R' | 'any';
  bats?: 'L' | 'R' | 'S' | 'any';
  hasOdds?: boolean;
  minRecentHr?: number;
  minPowerScore?: number;
  favorableMatchup?: boolean;
};

const WEIGHTS = {
  seasonPower: 0.30,
  recentForm: 0.25,
  matchup: 0.20,
  venue: 0.15,
  odds: 0.10,
};

const BENCHMARKS = {
  eliteIso: 0.250,
  goodIso: 0.180,
  avgIso: 0.140,
  eliteHrPerPa: 0.05,
  goodHrPerPa: 0.035,
  avgHrPerPa: 0.025,
  highParkFactor: 1.10,
  neutralParkFactor: 1.00,
  lowParkFactor: 0.90,
};

export function computePowerScore(hitter: HitterDailyRow): PowerScore {
  const seasonPower = computeSeasonPowerScore(hitter);
  const recentForm = computeRecentFormScore(hitter);
  const matchup = computeMatchupScore(hitter);
  const venue = computeVenueScore(hitter);
  const odds = computeOddsScore(hitter);
  
  const total = Math.round(
    seasonPower * WEIGHTS.seasonPower +
    recentForm * WEIGHTS.recentForm +
    matchup * WEIGHTS.matchup +
    venue * WEIGHTS.venue +
    odds * WEIGHTS.odds
  );
  
  return {
    total: Math.min(100, Math.max(0, total)),
    seasonPower,
    recentForm,
    matchup,
    venue,
    odds,
  };
}

function computeSeasonPowerScore(hitter: HitterDailyRow): number {
  const { iso, hrPerPA } = hitter.seasonStats;
  
  let isoScore = 0;
  if (iso >= BENCHMARKS.eliteIso) {
    isoScore = 90 + ((iso - BENCHMARKS.eliteIso) / 0.05) * 10;
  } else if (iso >= BENCHMARKS.goodIso) {
    isoScore = 70 + ((iso - BENCHMARKS.goodIso) / (BENCHMARKS.eliteIso - BENCHMARKS.goodIso)) * 20;
  } else if (iso >= BENCHMARKS.avgIso) {
    isoScore = 50 + ((iso - BENCHMARKS.avgIso) / (BENCHMARKS.goodIso - BENCHMARKS.avgIso)) * 20;
  } else {
    isoScore = (iso / BENCHMARKS.avgIso) * 50;
  }
  
  let hrScore = 0;
  if (hrPerPA >= BENCHMARKS.eliteHrPerPa) {
    hrScore = 90 + ((hrPerPA - BENCHMARKS.eliteHrPerPa) / 0.02) * 10;
  } else if (hrPerPA >= BENCHMARKS.goodHrPerPa) {
    hrScore = 70 + ((hrPerPA - BENCHMARKS.goodHrPerPa) / (BENCHMARKS.eliteHrPerPa - BENCHMARKS.goodHrPerPa)) * 20;
  } else if (hrPerPA >= BENCHMARKS.avgHrPerPa) {
    hrScore = 50 + ((hrPerPA - BENCHMARKS.avgHrPerPa) / (BENCHMARKS.goodHrPerPa - BENCHMARKS.avgHrPerPa)) * 20;
  } else {
    hrScore = (hrPerPA / BENCHMARKS.avgHrPerPa) * 50;
  }
  
  return Math.min(100, Math.round((isoScore * 0.6 + hrScore * 0.4)));
}

function computeRecentFormScore(hitter: HitterDailyRow): number {
  if (!hitter.recentStats) return 50;
  
  const { hr, hrPerPA, iso, days } = hitter.recentStats;
  
  const hrMultiplier = hr >= 3 ? 100 : hr >= 2 ? 80 : hr >= 1 ? 60 : 30;
  
  const recentIsoRatio = iso / (hitter.seasonStats.iso || 0.001);
  const isoTrendScore = Math.min(100, Math.max(0, 50 + (recentIsoRatio - 1) * 50));
  
  const recentHrRatio = hrPerPA / (hitter.seasonStats.hrPerPA || 0.001);
  const hrTrendScore = Math.min(100, Math.max(0, 50 + (recentHrRatio - 1) * 40));
  
  const recencyBonus = days <= 7 ? 10 : days <= 14 ? 5 : 0;
  
  return Math.min(100, Math.round(
    hrMultiplier * 0.3 + 
    isoTrendScore * 0.3 + 
    hrTrendScore * 0.3 + 
    recencyBonus
  ));
}

function computeMatchupScore(hitter: HitterDailyRow): number {
  const pitcher = hitter.opposingPitcher;
  if (!pitcher) return 50;
  
  const hasHandednessEdge = (
    (hitter.bats === 'L' && pitcher.throws === 'R') ||
    (hitter.bats === 'R' && pitcher.throws === 'L')
  );
  
  const isSwitchHitter = hitter.bats === 'S';
  
  const baseScore = isSwitchHitter ? 60 : hasHandednessEdge ? 75 : 35;
  
  const splitIso = hitter.splitIsoVsHand;
  let splitBonus = 0;
  if (splitIso !== null && splitIso !== undefined) {
    const splitRatio = splitIso / (hitter.seasonStats.iso || 0.001);
    splitBonus = Math.min(25, Math.max(-15, (splitRatio - 1) * 30));
  }
  
  return Math.min(100, Math.max(0, Math.round(baseScore + splitBonus)));
}

function computeVenueScore(hitter: HitterDailyRow): number {
  const parkFactor = hitter.venue.parkFactor;
  if (!parkFactor) return 50;
  
  if (parkFactor >= BENCHMARKS.highParkFactor) {
    const excess = parkFactor - BENCHMARKS.highParkFactor;
    return Math.min(100, Math.round(75 + (excess / 0.15) * 25));
  } else if (parkFactor >= BENCHMARKS.neutralParkFactor) {
    const range = BENCHMARKS.highParkFactor - BENCHMARKS.neutralParkFactor;
    return Math.round(50 + ((parkFactor - BENCHMARKS.neutralParkFactor) / range) * 25);
  } else if (parkFactor >= BENCHMARKS.lowParkFactor) {
    const range = BENCHMARKS.neutralParkFactor - BENCHMARKS.lowParkFactor;
    return Math.round(25 + ((parkFactor - BENCHMARKS.lowParkFactor) / range) * 25);
  } else {
    return Math.max(0, Math.round(25 * (parkFactor / BENCHMARKS.lowParkFactor)));
  }
}

function computeOddsScore(hitter: HitterDailyRow): number {
  if (!hitter.odds?.best) return 50;
  
  const impliedProb = hitter.odds.best.impliedProb;
  
  const expectedProb = hitter.seasonStats.hrPerPA;
  
  const edgeRatio = expectedProb / (impliedProb || 0.001);
  
  if (edgeRatio >= 1.5) return 100;
  if (edgeRatio >= 1.2) return 80;
  if (edgeRatio >= 1.0) return 60;
  if (edgeRatio >= 0.8) return 40;
  return 20;
}

export function getPowerScoreColor(score: number): string {
  if (score >= 80) return 'text-green-500';
  if (score >= 60) return 'text-emerald-500';
  if (score >= 40) return 'text-yellow-500';
  if (score >= 20) return 'text-orange-500';
  return 'text-red-500';
}

export function getPowerScoreBgColor(score: number): string {
  if (score >= 80) return 'bg-green-500/10';
  if (score >= 60) return 'bg-emerald-500/10';
  if (score >= 40) return 'bg-yellow-500/10';
  if (score >= 20) return 'bg-orange-500/10';
  return 'bg-red-500/10';
}

export function getPowerScoreLabel(score: number): string {
  if (score >= 80) return 'Elite';
  if (score >= 60) return 'Strong';
  if (score >= 40) return 'Average';
  if (score >= 20) return 'Below Avg';
  return 'Weak';
}

export const FILTER_PRESETS: FilterPreset[] = [
  {
    id: 'hot-hitters',
    name: 'Hot Hitters',
    description: 'Players with 2+ HR in last 14 days',
    icon: '🔥',
    filters: {
      minRecentHr: 2,
    },
  },
  {
    id: 'favorable-parks',
    name: 'Favorable Parks',
    description: 'Playing in hitter-friendly venues (1.05+ PF)',
    icon: '🏟️',
    filters: {
      minParkFactor: 1.05,
    },
  },
  {
    id: 'power-elite',
    name: 'Power Elite',
    description: 'Top power hitters (ISO .220+)',
    icon: '💪',
    filters: {
      minIso: 0.220,
    },
  },
  {
    id: 'handedness-edge',
    name: 'Platoon Edge',
    description: 'Hitters with favorable handedness matchup',
    icon: '⚔️',
    filters: {
      favorableMatchup: true,
    },
  },
  {
    id: 'value-plays',
    name: 'Value Plays',
    description: 'Good power, decent odds',
    icon: '💰',
    filters: {
      minIso: 0.160,
      hasOdds: true,
      minPowerScore: 55,
    },
  },
  {
    id: 'high-volume',
    name: 'High Volume',
    description: 'Established power (15+ season HR)',
    icon: '📊',
    filters: {
      minHr: 15,
    },
  },
];

export function applyFilters(
  hitters: HitterDailyRow[], 
  filters: HitterFilters,
  powerScores?: Map<string, PowerScore>
): HitterDailyRow[] {
  return hitters.filter(hitter => {
    if (filters.minIso !== undefined && hitter.seasonStats.iso < filters.minIso) {
      return false;
    }
    if (filters.maxIso !== undefined && hitter.seasonStats.iso > filters.maxIso) {
      return false;
    }
    
    if (filters.minHr !== undefined && hitter.seasonStats.hr < filters.minHr) {
      return false;
    }
    
    if (filters.minHrPerPa !== undefined && hitter.seasonStats.hrPerPA < filters.minHrPerPa) {
      return false;
    }
    
    const pf = hitter.venue.parkFactor;
    if (filters.minParkFactor !== undefined && (pf === null || pf === undefined || pf < filters.minParkFactor)) {
      return false;
    }
    if (filters.maxParkFactor !== undefined && (pf === null || pf === undefined || pf > filters.maxParkFactor)) {
      return false;
    }
    
    if (filters.pitcherThrows && filters.pitcherThrows !== 'any') {
      if (hitter.opposingPitcher?.throws !== filters.pitcherThrows) {
        return false;
      }
    }
    
    if (filters.bats && filters.bats !== 'any') {
      if (hitter.bats !== filters.bats) {
        return false;
      }
    }
    
    if (filters.hasOdds && !hitter.odds?.best) {
      return false;
    }
    
    if (filters.minRecentHr !== undefined) {
      if (!hitter.recentStats || hitter.recentStats.hr < filters.minRecentHr) {
        return false;
      }
    }
    
    if (filters.favorableMatchup) {
      const pitcher = hitter.opposingPitcher;
      if (!pitcher) return false;
      
      const hasEdge = (
        hitter.bats === 'S' ||
        (hitter.bats === 'L' && pitcher.throws === 'R') ||
        (hitter.bats === 'R' && pitcher.throws === 'L')
      );
      if (!hasEdge) return false;
    }
    
    if (filters.minPowerScore !== undefined && powerScores) {
      const score = powerScores.get(hitter.playerId);
      if (!score || score.total < filters.minPowerScore) {
        return false;
      }
    }
    
    return true;
  });
}

export function computeAllPowerScores(hitters: HitterDailyRow[]): Map<string, PowerScore> {
  const scores = new Map<string, PowerScore>();
  for (const hitter of hitters) {
    scores.set(hitter.playerId, computePowerScore(hitter));
  }
  return scores;
}

// --- Pitcher Attack Score (transparent heuristic) ---
// Weights: HR/9 (35%), BB% (20%), hard contact proxy (25%), 1-K% (20%), 1-GB% (10%)
// Higher = more attackable. Missing factors are dropped and weights re-normalized.

const ATTACK_WEIGHTS = { hr9: 0.35, bb: 0.20, hard: 0.25, k: 0.20, gb: 0.10 } as const;

function safeNum(v: number | null | undefined): number | null {
  if (v == null || Number.isNaN(v)) return null;
  return v;
}

export function computeAttackScore(
  pitcher: PitcherRow,
  slatePitchers: PitcherRow[]
): AttackScoreBreakdown {
  const s = pitcher.seasonStats;
  const components: AttackScoreBreakdown['components'] = {};
  const weightsUsed: string[] = [];
  let totalWeight = 0;
  let weightedSum = 0;

  // Normalize within slate (0 = min, 1 = max)
  const hr9Values = slatePitchers
    .map((p) => safeNum(p.seasonStats.hrPer9))
    .filter((v): v is number => v != null);
  const bbValues = slatePitchers
    .map((p) => safeNum(p.seasonStats.bbPct ?? p.seasonStats.bbPer9))
    .filter((v): v is number => v != null);
  const hardValues = slatePitchers
    .map((p) => {
      const v = safeNum(p.seasonStats.isoAgainst ?? p.seasonStats.slgAgainst ?? p.seasonStats.hPer9);
      return v;
    })
    .filter((v): v is number => v != null);
  const kValues = slatePitchers
    .map((p) => safeNum(p.seasonStats.kPct ?? p.seasonStats.kPer9))
    .filter((v): v is number => v != null);
  const gbValues = slatePitchers
    .map((p) => safeNum(p.seasonStats.groundBallPct))
    .filter((v): v is number => v != null);

  const minMax = (arr: number[], v: number) => {
    if (arr.length === 0) return 0.5;
    const min = Math.min(...arr);
    const max = Math.max(...arr);
    if (max === min) return 0.5;
    return (v - min) / (max - min);
  };

  const hr9 = safeNum(s.hrPer9);
  if (hr9 != null && hr9Values.length > 0) {
    const norm = minMax(hr9Values, hr9);
    components.hr9 = Math.round(norm * 100);
    weightedSum += ATTACK_WEIGHTS.hr9 * norm;
    totalWeight += ATTACK_WEIGHTS.hr9;
    weightsUsed.push(`HR/9 (${ATTACK_WEIGHTS.hr9 * 100}%)`);
  }

  const bb = safeNum(s.bbPct ?? s.bbPer9);
  if (bb != null && bbValues.length > 0) {
    const norm = minMax(bbValues, bb);
    components.bb = Math.round(norm * 100);
    weightedSum += ATTACK_WEIGHTS.bb * norm;
    totalWeight += ATTACK_WEIGHTS.bb;
    weightsUsed.push(`BB (${ATTACK_WEIGHTS.bb * 100}%)`);
  }

  const hard = safeNum(s.isoAgainst ?? s.slgAgainst ?? s.hPer9);
  if (hard != null && hardValues.length > 0) {
    const norm = minMax(hardValues, hard);
    components.hardContact = Math.round(norm * 100);
    weightedSum += ATTACK_WEIGHTS.hard * norm;
    totalWeight += ATTACK_WEIGHTS.hard;
    weightsUsed.push(`Hard Contact proxy (${ATTACK_WEIGHTS.hard * 100}%)`);
  }

  const k = safeNum(s.kPct ?? s.kPer9);
  if (k != null && kValues.length > 0) {
    const norm = minMax(kValues, k);
    components.k = Math.round((1 - norm) * 100);
    weightedSum += ATTACK_WEIGHTS.k * (1 - norm);
    totalWeight += ATTACK_WEIGHTS.k;
    weightsUsed.push(`1−K% (${ATTACK_WEIGHTS.k * 100}%)`);
  }

  const gb = safeNum(s.groundBallPct);
  if (gb != null && gbValues.length > 0) {
    const norm = minMax(gbValues, gb);
    components.gb = Math.round((1 - norm) * 100);
    weightedSum += ATTACK_WEIGHTS.gb * (1 - norm);
    totalWeight += ATTACK_WEIGHTS.gb;
    weightsUsed.push(`1−GB% (${ATTACK_WEIGHTS.gb * 100}%)`);
  }

  const total = totalWeight > 0 ? Math.round(100 * (weightedSum / totalWeight)) : 50;
  return {
    total: Math.min(100, Math.max(0, total)),
    components,
    weightsUsed,
  };
}

export function computeAllAttackScores(pitchers: PitcherRow[]): Map<string, AttackScoreBreakdown> {
  const scores = new Map<string, AttackScoreBreakdown>();
  for (const p of pitchers) {
    scores.set(p.pitcherId, computeAttackScore(p, pitchers));
  }
  return scores;
}
