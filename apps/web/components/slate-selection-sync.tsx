"use client";

import { useLayoutEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useDate } from "@/components/date-context";
import { fetchSlateBff } from "@/lib/bff-client";
import { normalizeGameId } from "@/lib/slate-game-ids";

/**
 * Drops game PKs that are not on today's slate (e.g. leftover from yesterday).
 * Keeps React Query game filter keys aligned with the GameSelector checklist.
 * Runs in a layout effect so invalid selections are cleared before paint where possible.
 */
export function SlateSelectionSync() {
  const { selectedDate, selectedGameIds, setSelectedGameIds } = useDate();

  const { data: slate } = useQuery({
    queryKey: ["slate", selectedDate],
    queryFn: () => fetchSlateBff(selectedDate),
    staleTime: 5 * 60 * 1000,
  });

  useLayoutEffect(() => {
    if (!slate?.games?.length || selectedGameIds.length === 0) return;
    const valid = new Set(slate.games.map((g) => normalizeGameId(g.id)));
    const normalized = selectedGameIds.map((id) => normalizeGameId(id));
    const kept = normalized.filter((id) => valid.has(id));
    if (kept.length === 0) {
      setSelectedGameIds([]);
    } else if (kept.length !== normalized.length) {
      setSelectedGameIds(kept);
    }
  }, [slate?.games, selectedGameIds, setSelectedGameIds]);

  return null;
}
