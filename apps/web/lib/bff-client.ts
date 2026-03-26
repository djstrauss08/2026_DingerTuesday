import type { HittersResponse, PitchersResponse, SlateResponse } from "@/lib/types";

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

export async function fetchSlateBff(
  date: string,
  skipCache = false
): Promise<SlateResponse> {
  const params = new URLSearchParams({ date });
  if (skipCache) params.set("skipCache", "true");
  const res = await fetch(`/api/slate?${params}`);
  if (!res.ok) {
    throw new Error("Failed to fetch slate");
  }
  return res.json();
}

function pitchersUrl(
  date: string,
  gameIds?: string[],
  skipCache?: boolean
) {
  const params = new URLSearchParams({ date });
  if (gameIds && gameIds.length > 0) {
    params.set("gameIds", gameIds.join(","));
  }
  if (skipCache) params.set("skipCache", "true");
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
  gameIds?: string[],
  options?: { skipCache?: boolean }
): Promise<PitchersResponse> {
  const res = await fetch(pitchersUrl(date, gameIds, options?.skipCache));
  if (!res.ok) {
    throw new Error("Failed to fetch pitchers");
  }
  return res.json();
}
