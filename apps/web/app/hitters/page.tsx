"use client";

import { useEffect, useMemo, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useDate } from "@/components/date-context";
import { HittersTable } from "@/components/hitters-table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AlertCircle, RefreshCw } from "lucide-react";
import { fetchHittersBff, fetchSlateBff } from "@/lib/bff-client";
import { reconcileGameIdsWithSlate } from "@/lib/slate-game-ids";
import type { HittersResponse, OddsSnapshot } from "@/lib/types";
import { formatCalendarDate } from "@/lib/utils";

export default function HittersPage() {
  const { selectedDate, selectedGameIds } = useDate();
  const queryClient = useQueryClient();
  const oddsOverlaySigRef = useRef<string | null>(null);

  const { data: slate } = useQuery({
    queryKey: ["slate", selectedDate],
    queryFn: () => fetchSlateBff(selectedDate),
    staleTime: 5 * 60 * 1000,
  });

  const gameIdsForApi = useMemo(
    () => reconcileGameIdsWithSlate(selectedGameIds, slate?.games),
    [selectedGameIds, slate?.games]
  );

  const waitingOnSlateForFilter =
    selectedGameIds.length > 0 && gameIdsForApi === undefined;

  const { data, isPending, error, refetch, isFetching } = useQuery({
    queryKey: ["hitters", selectedDate, gameIdsForApi ?? "__slate__"],
    queryFn: () =>
      fetchHittersBff(selectedDate, gameIdsForApi!, {
        depth: "full",
        includeOdds: false,
      }),
    enabled: gameIdsForApi !== undefined,
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (gameIdsForApi === undefined || !data?.hitters?.length) return;
    // Skip if any hitter already has live odds attached
    if (data.hitters.some((h) => h.odds?.best != null)) return;

    const sig = `${selectedDate}|${gameIdsForApi.join(",")}|${data.lastUpdated}|${data._source ?? ""}`;
    if (oddsOverlaySigRef.current === sig) return;
    oddsOverlaySigRef.current = sig;

    let cancelled = false;
    let completed = false;
    (async () => {
      try {
        const playerIds = data.hitters.map((h) => h.playerId);
        const eventId = `${selectedDate}-slate`;
        const playerNamesById = Object.fromEntries(
          data.hitters.map((h) => [h.playerId, h.playerName])
        );
        const oddsRes = await fetch("/api/odds", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            date: selectedDate,
            eventId,
            playerIds,
            playerNamesById,
          }),
        }).then(async (r) => {
          if (!r.ok) throw new Error("Odds batch failed");
          return r.json() as Promise<{
            oddsByPlayerId: Record<string, OddsSnapshot>;
          }>;
        });
        if (cancelled) return;
        completed = true;
        const oddsByPlayerId = oddsRes.oddsByPlayerId ?? {};
        const mergedHitters = data.hitters.map((h) => ({
          ...h,
          odds: oddsByPlayerId[h.playerId] ?? h.odds ?? null,
        }));
        queryClient.setQueryData<HittersResponse>(
          ["hitters", selectedDate, gameIdsForApi],
          { ...data, hitters: mergedHitters }
        );
      } catch (e) {
        console.warn("Odds overlay failed:", e);
      }
    })();
    return () => {
      cancelled = true;
      // If the async was cancelled before completing (e.g. React StrictMode
      // double-invoke on initial mount with cached data), reset the sig so the
      // next effect invocation can retry rather than bailing out early.
      if (!completed) oddsOverlaySigRef.current = null;
    };
  }, [data, selectedDate, gameIdsForApi, queryClient]);

  const displayDate = formatCalendarDate(selectedDate, "MMMM d, yyyy");

  return (
    <div className="container mx-auto px-4 py-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-title">Hitters</h1>
          <div className="text-muted-foreground flex flex-wrap items-center gap-2">
            <span>{displayDate}</span>
            {selectedGameIds.length > 0 && (
              <Badge variant="secondary">
                {selectedGameIds.length} game
                {selectedGameIds.length !== 1 ? "s" : ""} selected
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-1 max-w-2xl">
            25 players per page, sorted by last season&apos;s home runs (rookies use the
            current year).
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          <RefreshCw
            className={`h-4 w-4 mr-2 ${isFetching ? "animate-spin" : ""}`}
          />
          Refresh
        </Button>
      </div>

      {error ? (
        <Card>
          <CardContent className="py-8">
            <div className="flex flex-col items-center justify-center text-center">
              <AlertCircle className="h-12 w-12 text-destructive mb-4" />
              <h3 className="text-lg font-medium mb-2">Failed to load hitters</h3>
              <p className="text-muted-foreground mb-4">
                {error instanceof Error ? error.message : "An error occurred"}
              </p>
              <Button onClick={() => refetch()}>Try Again</Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <HittersTable
          hitters={data?.hitters || []}
          isLoading={isPending || waitingOnSlateForFilter}
          date={selectedDate}
        />
      )}
    </div>
  );
}
