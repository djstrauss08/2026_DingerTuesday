import type { PitcherRow } from "@/lib/types";
import { pickStatNumber } from "@/lib/utils";

export function mapPitcherSeason(ss: Record<string, unknown>) {
  return {
    inningsPitched: pickStatNumber(ss, "innings_pitched") ?? null,
    era:
      pickStatNumber(
        ss,
        "era",
        "earned_run_avg",
        "earnedRunAvg",
        "earned_run_average"
      ) ?? null,
    homeRuns: pickStatNumber(ss, "home_runs") ?? null,
    hrPer9: pickStatNumber(ss, "hr_per_9") ?? null,
    strikeouts: pickStatNumber(ss, "strikeouts") ?? null,
    kPer9: pickStatNumber(ss, "k_per_9") ?? null,
    kPct: pickStatNumber(ss, "k_pct") ?? null,
    walks: pickStatNumber(ss, "walks") ?? null,
    bbPer9: pickStatNumber(ss, "bb_per_9") ?? null,
    bbPct: pickStatNumber(ss, "bb_pct") ?? null,
    groundBallPct: pickStatNumber(ss, "ground_ball_pct") ?? null,
    hits: pickStatNumber(ss, "hits") ?? null,
    hPer9: pickStatNumber(ss, "h_per_9") ?? null,
    slgAgainst: pickStatNumber(ss, "slg_against") ?? null,
    isoAgainst: pickStatNumber(ss, "iso_against") ?? null,
  };
}

export function toPitcherRow(raw: {
  pitcher_id: string;
  pitcher_name: string;
  team: { id: string; name: string; abbreviation: string };
  opponent: { id: string; name: string; abbreviation: string };
  game_id: string;
  game_time: string;
  throws: "L" | "R";
  is_probable_starter: boolean;
  season_stats: Record<string, unknown>;
  prior_season_year?: number | null;
  prior_season_stats?: Record<string, unknown> | null;
  data_source?: string;
}): PitcherRow {
  const ss = raw.season_stats || {};
  const ps = raw.prior_season_stats || null;
  return {
    pitcherId: raw.pitcher_id,
    pitcherName: raw.pitcher_name,
    team: raw.team,
    opponent: raw.opponent,
    gameId: raw.game_id,
    gameTime: raw.game_time,
    throws: raw.throws,
    isProbableStarter: raw.is_probable_starter,
    seasonStats: mapPitcherSeason(ss),
    priorSeasonYear: raw.prior_season_year ?? null,
    priorSeasonStats:
      ps && raw.prior_season_year != null ? mapPitcherSeason(ps) : null,
    dataSource: raw.data_source ?? null,
  };
}
