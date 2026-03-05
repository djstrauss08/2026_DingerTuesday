"use client";

import { Badge } from "@/components/ui/badge";
import { formatOdds, formatTimeAgo } from "@/lib/utils";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import type { OddsSnapshot } from "@/lib/types";

export function OddsDisplay({
  odds,
  compact = false,
}: {
  odds: OddsSnapshot | null | undefined;
  compact?: boolean;
}) {
  if (!odds || !odds.best) {
    return (
      <span className="text-muted-foreground text-sm">No odds</span>
    );
  }

  const { best, isStale, movement, lastUpdated, books } = odds;

  const MovementIcon =
    movement?.direction === "UP"
      ? TrendingUp
      : movement?.direction === "DOWN"
        ? TrendingDown
        : Minus;

  const movementColor =
    movement?.direction === "UP"
      ? "text-green-600"
      : movement?.direction === "DOWN"
        ? "text-red-600"
        : "text-muted-foreground";

  if (compact) {
    return (
      <div className="flex items-center gap-1.5">
        <span
          className={`font-mono font-medium tabular-nums ${isStale ? "text-muted-foreground" : ""}`}
        >
          {formatOdds(best.priceAmerican)}
        </span>
        {isStale && (
          <Badge variant="stale" className="text-[10px] px-1 py-0">
            Stale
          </Badge>
        )}
        {movement && movement.direction !== "FLAT" && (
          <MovementIcon className={`h-3 w-3 ${movementColor}`} />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        <span
          className={`text-lg font-mono font-bold tabular-nums ${isStale ? "text-muted-foreground" : ""}`}
        >
          {formatOdds(best.priceAmerican)}
        </span>
        {movement && movement.direction !== "FLAT" && (
          <div className={`flex items-center gap-0.5 ${movementColor}`}>
            <MovementIcon className="h-4 w-4" />
            <span className="text-xs">
              from {formatOdds(movement.previousPriceAmerican!)}
            </span>
          </div>
        )}
        {isStale && <Badge variant="stale">Stale</Badge>}
      </div>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className="capitalize">{best.book}</span>
        {books.length > 1 && <span>+{books.length - 1} more</span>}
        {lastUpdated && <span>· {formatTimeAgo(lastUpdated)}</span>}
      </div>
    </div>
  );
}

export function OddsBooksList({
  odds,
}: {
  odds: OddsSnapshot | null | undefined;
}) {
  if (!odds || odds.books.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">No odds available</p>
    );
  }

  const sortedBooks = [...odds.books].sort(
    (a, b) => b.priceAmerican - a.priceAmerican
  );

  return (
    <div className="space-y-2">
      {sortedBooks.map((quote, idx) => (
        <div
          key={quote.id}
          className={`flex items-center justify-between p-2 rounded-lg ${idx === 0 ? "bg-green-50 dark:bg-green-950" : "bg-muted/50"}`}
        >
          <span className="capitalize text-sm font-medium">{quote.book}</span>
          <div className="flex items-center gap-2">
            <span className="font-mono font-medium tabular-nums">
              {formatOdds(quote.priceAmerican)}
            </span>
            {idx === 0 && (
              <Badge variant="success" className="text-[10px]">
                Best
              </Badge>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
