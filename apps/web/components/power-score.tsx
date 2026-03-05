"use client";

import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  getPowerScoreColor,
  getPowerScoreBgColor,
  getPowerScoreLabel,
  type PowerScore,
} from "@/lib/analytics";
import { Zap } from "lucide-react";

type PowerScoreBadgeProps = {
  score: PowerScore;
  compact?: boolean;
  showBreakdown?: boolean;
};

export function PowerScoreBadge({
  score,
  compact = false,
  showBreakdown = true,
}: PowerScoreBadgeProps) {
  const colorClass = getPowerScoreColor(score.total);
  const bgClass = getPowerScoreBgColor(score.total);
  const label = getPowerScoreLabel(score.total);

  const content = (
    <div
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-sm font-medium tabular-nums",
        bgClass,
        colorClass
      )}
    >
      <Zap className="h-3 w-3" />
      <span>{score.total}</span>
      {!compact && <span className="text-xs opacity-75">/ 100</span>}
    </div>
  );

  if (!showBreakdown) {
    return content;
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>{content}</TooltipTrigger>
        <TooltipContent side="top" className="w-64">
          <div className="space-y-2">
            <div className="flex items-center justify-between border-b pb-2">
              <span className="font-medium">Power Score</span>
              <span className={cn("font-mono font-bold", colorClass)}>
                {score.total} - {label}
              </span>
            </div>
            <div className="space-y-1.5 text-xs">
              <ScoreRow label="Season Power" value={score.seasonPower} weight="30%" />
              <ScoreRow label="Recent Form" value={score.recentForm} weight="25%" />
              <ScoreRow label="Matchup" value={score.matchup} weight="20%" />
              <ScoreRow label="Venue" value={score.venue} weight="15%" />
              <ScoreRow label="Odds Value" value={score.odds} weight="10%" />
            </div>
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

function ScoreRow({
  label,
  value,
  weight,
}: {
  label: string;
  value: number;
  weight: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-muted-foreground w-24">{label}</span>
      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
        <div
          className={cn("h-full rounded-full transition-all", getBarColor(value))}
          style={{ width: `${value}%` }}
        />
      </div>
      <span className="font-mono w-8 text-right">{value}</span>
      <span className="text-muted-foreground w-8 text-right">{weight}</span>
    </div>
  );
}

function getBarColor(value: number): string {
  if (value >= 80) return "bg-green-500";
  if (value >= 60) return "bg-emerald-500";
  if (value >= 40) return "bg-yellow-500";
  if (value >= 20) return "bg-orange-500";
  return "bg-red-500";
}

export function PowerScoreCompact({ score }: { score: number }) {
  const colorClass = getPowerScoreColor(score);
  const bgClass = getPowerScoreBgColor(score);

  return (
    <span
      className={cn(
        "inline-flex items-center justify-center w-8 h-6 rounded font-mono text-xs font-bold",
        bgClass,
        colorClass
      )}
    >
      {score}
    </span>
  );
}
