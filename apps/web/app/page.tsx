"use client";

import Link from "next/link";
import { useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchHittersBff, fetchPitchersBff, fetchSlateBff } from "@/lib/bff-client";
import { useDate } from "@/components/date-context";
import { GameSelector } from "@/components/game-selector";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowRight, TrendingUp, Clock, Users } from "lucide-react";
import { reconcileGameIdsWithSlate } from "@/lib/slate-game-ids";
import { formatCalendarDate } from "@/lib/utils";

export default function HomePage() {
  const { selectedDate, selectedGameIds } = useDate();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["slate", selectedDate],
    queryFn: () => fetchSlateBff(selectedDate),
  });

  const gameIdsForPrefetch = useMemo(
    () => reconcileGameIdsWithSlate(selectedGameIds, data?.games),
    [selectedGameIds, data?.games]
  );

  useEffect(() => {
    if (!data?.games?.length || gameIdsForPrefetch === undefined) return;

    void queryClient.prefetchQuery({
      queryKey: ["hitters", selectedDate, gameIdsForPrefetch],
      queryFn: () =>
        fetchHittersBff(selectedDate, gameIdsForPrefetch, {
          depth: "full",
          includeOdds: false,
        }),
      staleTime: 5 * 60 * 1000,
    });
    void queryClient.prefetchQuery({
      queryKey: ["pitchers", selectedDate, gameIdsForPrefetch],
      queryFn: () => fetchPitchersBff(selectedDate, gameIdsForPrefetch),
      staleTime: 10 * 60 * 1000,
    });
  }, [data, selectedDate, gameIdsForPrefetch, queryClient]);

  const displayDate = formatCalendarDate(selectedDate, "EEEE, MMMM d, yyyy");

  return (
    <div className="container mx-auto px-4 py-6">
      <div className="mb-6">
        <h1 className="text-title mb-1">HR Props</h1>
        <p className="text-muted-foreground">{displayDate}</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <GameSelector />

          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <TrendingUp className="h-5 w-5" />
                Quick Stats
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="grid grid-cols-3 gap-4">
                  <Skeleton className="h-20" />
                  <Skeleton className="h-20" />
                  <Skeleton className="h-20" />
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div className="p-4 rounded-lg bg-muted/50">
                    <div className="text-2xl font-bold tabular-nums">
                      {data?.games.length || 0}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">
                      Games
                    </div>
                  </div>
                  <div className="p-4 rounded-lg bg-muted/50">
                    <div className="text-2xl font-bold tabular-nums">
                      {selectedGameIds.length}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">
                      Selected
                    </div>
                  </div>
                  <div className="p-4 rounded-lg bg-muted/50">
                    <div className="text-2xl font-bold tabular-nums">
                      {selectedGameIds.length * 18}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">
                      Est. Hitters
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Users className="h-5 w-5" />
                Get Started
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Link href="/hitters">
                <Button className="w-full justify-between" size="lg">
                  <span>View Hitters</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <p className="text-xs text-muted-foreground">
                {selectedGameIds.length > 0
                  ? `Analyze ${selectedGameIds.length} selected game${selectedGameIds.length === 1 ? "" : "s"}`
                  : "Select games above, or view all hitters"}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Clock className="h-5 w-5" />
                Recent Updates
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2 text-sm">
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-500 mt-1.5 shrink-0" />
                  <span className="text-muted-foreground">
                    Odds data updates every 30-60 seconds
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-500 mt-1.5 shrink-0" />
                  <span className="text-muted-foreground">
                    Stats refresh every 5 minutes
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-500 mt-1.5 shrink-0" />
                  <span className="text-muted-foreground">
                    {
                      'Home run props show the "to hit a home run" market when available'
                    }
                  </span>
                </li>
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
