import type { HittersResponse, PitchersResponse } from "@/lib/types";

export type HittersFetchOptions = {
  depth?: "summary" | "full";
  /** Default true. Set false to batch odds via /api/odds in parallel with a full fetch. */
  includeOdds?: boolean;
};

function hittersUrl(
  date: string,
  gameIds?: string[],
  options?: HittersFetchOptions
) {
  const params = new URLSearchParams({ date });
  if (gameIds && gameIds.length > 0) {
    params.set("gameIds", gameIds.join(","));
  }
  if (options?.depth) {
    params.set("depth", options.depth);
  }
  if (options?.includeOdds === false) {
    params.set("includeOdds", "false");
  }
  return `/api/hitters?${params}`;
}

function pitchersUrl(date: string, gameIds?: string[]) {
  const params = new URLSearchParams({ date });
  if (gameIds && gameIds.length > 0) {
    params.set("gameIds", gameIds.join(","));
  }
  return `/api/pitchers?${params}`;
}

export async function fetchHittersBff(
  date: string,
  gameIds?: string[],
  options?: HittersFetchOptions
): Promise<HittersResponse> {
  const res = await fetch(hittersUrl(date, gameIds, options));
  if (!res.ok) {
    throw new Error("Failed to fetch hitters");
  }
  return res.json();
}

export async function fetchPitchersBff(
  date: string,
  gameIds?: string[]
): Promise<PitchersResponse> {
  const res = await fetch(pitchersUrl(date, gameIds));
  if (!res.ok) {
    throw new Error("Failed to fetch pitchers");
  }
  return res.json();
}
