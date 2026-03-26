import type { Game } from "@/lib/types";

/** MLB game PKs should be string-compared; JSON/cache may yield numbers. */
export function normalizeGameId(id: string | number): string {
  return String(id);
}

/**
 * Aligns persisted game checkbox selections with the games on the current slate.
 * If every selected PK is absent from today's slate (typical after the calendar
 * rolls or a stale tab), clear the filter so APIs see the full slate instead of
 * an arbitrary wrong subset of MLB game PKs.
 *
 * Returns `undefined` while `slateGames` is still unknown (slate loading) and the
 * user has selections — avoids one request with yesterday's game PKs.
 *
 * When the user has selections but **none** match the slate (type mismatch or stale
 * PKs), returns `undefined` — do **not** treat as "full slate" ([]), or the UI would
 * show every pitcher while a game still appears checked. SlateSelectionSync clears
 * those ids in a layout effect.
 */
export function reconcileGameIdsWithSlate(
  selectedGameIds: string[],
  slateGames: Game[] | undefined
): string[] | undefined {
  if (selectedGameIds.length === 0) return [];
  if (slateGames === undefined) return undefined;
  if (slateGames.length === 0) return [];
  const valid = new Set(slateGames.map((g) => normalizeGameId(g.id)));
  const kept = selectedGameIds
    .map((id) => normalizeGameId(id))
    .filter((id) => valid.has(id));
  if (kept.length === 0) return undefined;
  return kept;
}
