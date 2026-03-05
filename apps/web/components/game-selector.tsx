"use client";

import { useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useDate } from "./date-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RefreshCw } from "lucide-react";
import { formatGameTime } from "@/lib/utils";
import type { Game, SlateResponse } from "@/lib/types";

async function fetchSlate(date: string, skipCache = false): Promise<SlateResponse> {
  const params = new URLSearchParams({ date });
  if (skipCache) params.set("skipCache", "true");
  const res = await fetch(`/api/slate?${params}`);
  if (!res.ok) {
    throw new Error("Failed to fetch slate");
  }
  return res.json();
}

export function GameSelector() {
  const { selectedDate, selectedGameIds, setSelectedGameIds } = useDate();
  const skipCacheRef = useRef(false);

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["slate", selectedDate],
    queryFn: () => {
      const skip = skipCacheRef.current;
      skipCacheRef.current = false;
      return fetchSlate(selectedDate, skip);
    },
  });

  const handleRefresh = () => {
    skipCacheRef.current = true;
    refetch();
  };

  const toggleGame = (gameId: string) => {
    if (selectedGameIds.includes(gameId)) {
      setSelectedGameIds(selectedGameIds.filter((id) => id !== gameId));
    } else {
      setSelectedGameIds([...selectedGameIds, gameId]);
    }
  };

  const selectAll = () => {
    if (data?.games) {
      setSelectedGameIds(data.games.map((g) => g.id));
    }
  };

  const clearAll = () => {
    setSelectedGameIds([]);
  };

  if (error) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Today&apos;s Games</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-4">
            <p className="text-muted-foreground mb-2">Failed to load games</p>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg">
            Games
            {data?.games !== undefined && (
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                ({data.games.length})
              </span>
            )}
          </CardTitle>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleRefresh}
              disabled={isFetching}
              aria-label="Refresh games"
            >
              <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            </Button>
            <Button variant="ghost" size="sm" onClick={selectAll}>
              All
            </Button>
            <Button variant="ghost" size="sm" onClick={clearAll}>
              Clear
            </Button>
          </div>
        </div>
        {selectedGameIds.length > 0 && (
          <Badge variant="secondary" className="w-fit">
            {selectedGameIds.length} selected
          </Badge>
        )}
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : data?.games.length === 0 ? (
          <div className="text-center py-6 px-4">
            <p className="text-muted-foreground mb-2">No games scheduled for this date.</p>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              July 14–16, 2025 is the All-Star break. Try <strong>July 1</strong>,{" "}
              <strong>July 8</strong>, or <strong>July 22</strong> for regular-season games. Or enable{" "}
              <code className="text-xs">USE_SAMPLE_DATA=true</code> for demo data.
            </p>
            <Button variant="outline" size="sm" className="mt-3" onClick={handleRefresh}>
              Force refresh
            </Button>
          </div>
        ) : (
          <div className="space-y-2">
            {data?.games.map((game) => (
              <GameCard
                key={game.id}
                game={game}
                selected={selectedGameIds.includes(game.id)}
                onToggle={() => toggleGame(game.id)}
              />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function GameCard({
  game,
  selected,
  onToggle,
}: {
  game: Game;
  selected: boolean;
  onToggle: () => void;
}) {
  return (
    <div
      className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
        selected
          ? "border-primary bg-primary/5"
          : "border-border hover:bg-muted/50"
      }`}
      onClick={onToggle}
    >
      <Checkbox
        checked={selected}
        onCheckedChange={onToggle}
        aria-label={`Select ${game.awayTeam.abbreviation} @ ${game.homeTeam.abbreviation}`}
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 text-sm font-medium">
          <span>{game.awayTeam.abbreviation}</span>
          <span className="text-muted-foreground">@</span>
          <span>{game.homeTeam.abbreviation}</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
          <span>{formatGameTime(game.startTime)}</span>
          <span>·</span>
          <span className="truncate">{game.venue.name}</span>
        </div>
      </div>
      {game.probablePitchers && (
        <div className="text-xs text-muted-foreground text-right hidden sm:block">
          {game.probablePitchers.away && (
            <div className="truncate max-w-[100px]">
              {game.probablePitchers.away.name.split(" ").pop()} (
              {game.probablePitchers.away.throws})
            </div>
          )}
          {game.probablePitchers.home && (
            <div className="truncate max-w-[100px]">
              {game.probablePitchers.home.name.split(" ").pop()} (
              {game.probablePitchers.home.throws})
            </div>
          )}
        </div>
      )}
    </div>
  );
}
