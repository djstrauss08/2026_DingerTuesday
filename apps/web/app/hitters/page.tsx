"use client";

import { useQuery } from "@tanstack/react-query";
import { useDate } from "@/components/date-context";
import { HittersTable } from "@/components/hitters-table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AlertCircle, RefreshCw } from "lucide-react";
import type { HittersResponse } from "@/lib/types";
import { format, parseISO } from "date-fns";

async function fetchHitters(
  date: string,
  gameIds?: string[]
): Promise<HittersResponse> {
  const params = new URLSearchParams({ date });
  if (gameIds && gameIds.length > 0) {
    params.set("gameIds", gameIds.join(","));
  }
  const res = await fetch(`/api/hitters?${params}`);
  if (!res.ok) {
    throw new Error("Failed to fetch hitters");
  }
  return res.json();
}

export default function HittersPage() {
  const { selectedDate, selectedGameIds } = useDate();

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["hitters", selectedDate, selectedGameIds],
    queryFn: () => fetchHitters(selectedDate, selectedGameIds),
    staleTime: 5 * 60 * 1000,
  });

  const displayDate = format(parseISO(selectedDate), "MMMM d, yyyy");

  return (
    <div className="container mx-auto px-4 py-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-title">Hitters</h1>
          <p className="text-muted-foreground">
            {displayDate}
            {selectedGameIds.length > 0 && (
              <Badge variant="secondary" className="ml-2">
                {selectedGameIds.length} game
                {selectedGameIds.length !== 1 ? "s" : ""} selected
              </Badge>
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
          isLoading={isLoading}
          date={selectedDate}
        />
      )}
    </div>
  );
}
