"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useDate } from "@/components/date-context";
import { PitchersTable } from "@/components/pitchers-table";
import { PitcherDetailPanel } from "@/components/pitcher-detail-panel";
import { GameSelector } from "@/components/game-selector";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AlertCircle, RefreshCw } from "lucide-react";
import type { PitchersResponse } from "@/lib/types";
import { format, parseISO } from "date-fns";

async function fetchPitchers(
  date: string,
  gameIds?: string[]
): Promise<PitchersResponse> {
  const params = new URLSearchParams({ date });
  if (gameIds && gameIds.length > 0) {
    params.set("gameIds", gameIds.join(","));
  }
  const res = await fetch(`/api/pitchers?${params}`);
  if (!res.ok) {
    throw new Error("Failed to fetch pitchers");
  }
  return res.json();
}

export default function PitchersPage() {
  const { selectedDate, selectedGameIds } = useDate();
  const [selectedPitcherId, setSelectedPitcherId] = useState<string | null>(null);

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["pitchers", selectedDate, selectedGameIds],
    queryFn: () => fetchPitchers(selectedDate, selectedGameIds),
    staleTime: 10 * 60 * 1000,
  });

  const displayDate = format(parseISO(selectedDate), "MMMM d, yyyy");
  const pitchers = data?.pitchers ?? [];

  return (
    <div className="container mx-auto px-4 py-6">
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-title">Pitcher Targeting</h1>
          <p className="text-muted-foreground">
            {displayDate}
            {selectedGameIds.length > 0 && (
              <span className="ml-2 text-sm">
                ({selectedGameIds.length} game
                {selectedGameIds.length !== 1 ? "s" : ""} selected)
              </span>
            )}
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

      <p className="text-sm text-muted-foreground mb-4">
        Informational only. Not betting advice. Identify pitchers potentially vulnerable to home runs.
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 xl:col-span-3">
          <GameSelector />
        </div>

        <div className="lg:col-span-8 xl:col-span-9 flex flex-col lg:flex-row gap-6">
          <div className="flex-1 min-w-0">
            {error ? (
              <Card>
                <CardContent className="py-8">
                  <div className="flex flex-col items-center justify-center text-center">
                    <AlertCircle className="h-12 w-12 text-destructive mb-4" />
                    <h3 className="text-lg font-medium mb-2">
                      Failed to load pitchers
                    </h3>
                    <p className="text-muted-foreground mb-4">
                      {error instanceof Error
                        ? error.message
                        : "An error occurred"}
                    </p>
                    <Button onClick={() => refetch()}>Try Again</Button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <PitchersTable
                pitchers={pitchers}
                isLoading={isLoading}
                date={selectedDate}
                onRowClick={setSelectedPitcherId}
              />
            )}
          </div>

          {selectedPitcherId && (
            <>
              <div
                className="fixed inset-0 z-30 bg-black/20 md:hidden"
                onClick={() => setSelectedPitcherId(null)}
                aria-hidden
              />
              <PitcherDetailPanel
                pitcherId={selectedPitcherId}
                date={selectedDate}
                onClose={() => setSelectedPitcherId(null)}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
