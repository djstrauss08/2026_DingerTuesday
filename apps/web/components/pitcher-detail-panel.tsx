"use client";

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { formatStat, formatGameTime } from "@/lib/utils";
import { X, Target, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PitcherDetail, PitcherDetailResponse } from "@/lib/types";

async function fetchPitcherDetail(
  pitcherId: string,
  date: string
): Promise<PitcherDetailResponse> {
  const res = await fetch(`/api/pitcher/${pitcherId}?date=${date}`);
  if (!res.ok) throw new Error("Failed to fetch pitcher");
  return res.json();
}

type PitcherDetailPanelProps = {
  pitcherId: string | null;
  date: string;
  onClose: () => void;
};

export function PitcherDetailPanel({
  pitcherId,
  date,
  onClose,
}: PitcherDetailPanelProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["pitcher", pitcherId, date],
    queryFn: () => fetchPitcherDetail(pitcherId!, date),
    enabled: !!pitcherId,
  });

  useEffect(() => {
    if (!pitcherId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pitcherId, onClose]);

  if (!pitcherId) return null;

  const pitcher = data?.pitcher;

  return (
    <div
      className={cn(
        "fixed inset-y-0 right-0 z-40 w-full max-w-md border-l bg-background shadow-xl",
        "flex flex-col",
        "translate-x-0 transition-transform duration-200 ease-out"
      )}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pitcher-detail-title"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b bg-background px-3 py-2 sm:px-4 sm:py-3">
        <h3 id="pitcher-detail-title" className="truncate font-semibold text-sm sm:text-base">
          Pitcher detail
        </h3>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0 gap-1.5 border-foreground/20 font-medium"
          onClick={onClose}
        >
          <X className="h-4 w-4" />
          Close
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {isLoading && (
          <div className="space-y-4">
            <Skeleton className="h-8 w-3/4" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        )}

        {error && (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <AlertTriangle className="h-12 w-12 text-destructive mb-4" />
            <p className="text-muted-foreground">Failed to load pitcher details</p>
          </div>
        )}

        {pitcher && !error && (
          <PitcherDetailContent pitcher={pitcher} date={date} />
        )}
      </div>

      <div className="shrink-0 space-y-3 border-t bg-background p-4">
        <Button type="button" variant="secondary" className="w-full sm:hidden" onClick={onClose}>
          Close panel
        </Button>
        <p className="text-xs text-muted-foreground">
          Informational only. Not betting advice. Data: {pitcher?.dataSource ?? "—"}
        </p>
      </div>
    </div>
  );
}

function PitcherDetailContent({
  pitcher,
  date,
}: {
  pitcher: PitcherDetail;
  date: string;
}) {
  const s = pitcher.seasonStats;
  const badges = getVulnerabilityBadges(s);

  return (
    <div className="space-y-6">
      {/* Overview */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-xl">{pitcher.pitcherName}</CardTitle>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>{pitcher.team.abbreviation}</span>
            <span>·</span>
            <span>vs {pitcher.opponent.abbreviation}</span>
            <span>·</span>
            <Badge variant="outline" className="font-mono">
              {pitcher.throws}
            </Badge>
            {pitcher.gameTime && (
              <>
                <span>·</span>
                <span>{formatGameTime(pitcher.gameTime)}</span>
              </>
            )}
          </div>
          {badges.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-2">
              {badges.map((b) => (
                <Badge key={b} variant="secondary" className="text-xs">
                  {b}
                </Badge>
              ))}
            </div>
          )}
        </CardHeader>
      </Card>

      {/* Vulnerability metrics */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-lg flex items-center gap-2">
            <Target className="h-4 w-4" />
            Key Vulnerability Metrics
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <StatCard label="HR/9" value={s.hrPer9} highlight={s.hrPer9 != null && s.hrPer9 >= 1.2} />
            <StatCard label="HR Allowed" value={s.homeRuns} />
            <StatCard
              label="GB%"
              value={s.groundBallPct != null ? formatStat(s.groundBallPct, 2) : undefined}
              invertColor
            />
            <StatCard
              label="Hard Contact (proxy)"
              value={
                s.isoAgainst != null
                  ? formatStat(s.isoAgainst, 2)
                  : s.slgAgainst != null
                    ? formatStat(s.slgAgainst, 2)
                    : s.hPer9 != null
                      ? formatStat(s.hPer9, 2)
                      : undefined
              }
              tooltip="Uses isolated power against, slugging against, or hits per nine when a finer read isn't available"
            />
          </div>
        </CardContent>
      </Card>

      {/* Splits */}
      {pitcher.splits && (pitcher.splits.vsLhb || pitcher.splits.vsRhb) && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Splits</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4">
              {pitcher.splits.vsLhb && (
                <div>
                  <h5 className="text-sm font-medium mb-2">vs LHB</h5>
                  <div className="space-y-1 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">HR</span>
                      <span className="font-mono">{pitcher.splits.vsLhb.hr ?? "—"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">ISO</span>
                      <span className="font-mono">
                        {pitcher.splits.vsLhb.iso != null ? formatStat(pitcher.splits.vsLhb.iso, 2) : "—"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">OPS</span>
                      <span className="font-mono">
                        {pitcher.splits.vsLhb.ops != null ? formatStat(pitcher.splits.vsLhb.ops, 2) : "—"}
                      </span>
                    </div>
                  </div>
                </div>
              )}
              {pitcher.splits.vsRhb && (
                <div>
                  <h5 className="text-sm font-medium mb-2">vs RHB</h5>
                  <div className="space-y-1 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">HR</span>
                      <span className="font-mono">{pitcher.splits.vsRhb.hr ?? "—"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">ISO</span>
                      <span className="font-mono">
                        {pitcher.splits.vsRhb.iso != null ? formatStat(pitcher.splits.vsRhb.iso, 2) : "—"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">OPS</span>
                      <span className="font-mono">
                        {pitcher.splits.vsRhb.ops != null ? formatStat(pitcher.splits.vsRhb.ops, 2) : "—"}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recent form */}
      {pitcher.recentForm && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Recent Form</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              <StatCard label="IP" value={pitcher.recentForm.inningsPitched} />
              <StatCard label="ERA" value={pitcher.recentForm.era} />
              <StatCard label="HR" value={pitcher.recentForm.homeRuns} />
              <StatCard label="K/BB" value={pitcher.recentForm.kPerBb} />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Data freshness */}
      <p className="text-xs text-muted-foreground">
        Data from {pitcher.dataSource ?? "stats service"}. Informational only, not betting advice.
      </p>
    </div>
  );
}

function StatCard({
  label,
  value,
  highlight,
  invertColor,
  tooltip,
}: {
  label: string;
  value?: string | number | null;
  highlight?: boolean;
  invertColor?: boolean;
  tooltip?: string;
}) {
  const display = value != null ? String(value) : "—";
  return (
    <div
      className={cn(
        "rounded-lg border p-3 text-center",
        highlight && "border-amber-500/50 bg-amber-500/5"
      )}
      title={tooltip}
    >
      <div className="text-xs text-muted-foreground mb-1">{label}</div>
      <div className="font-mono font-medium tabular-nums">{display}</div>
    </div>
  );
}

function getVulnerabilityBadges(s: PitcherDetail["seasonStats"]): string[] {
  const badges: string[] = [];
  if (s.hrPer9 != null && s.hrPer9 >= 1.2) badges.push("High HR/9");
  if (s.kPct != null && s.kPct < 0.2) badges.push("Low K%");
  if ((s.bbPct ?? s.bbPer9) != null) {
    const bb = s.bbPct ?? (s.bbPer9 != null ? s.bbPer9 / 9 : null);
    if (bb != null && bb >= 0.1) badges.push("High BB%");
  }
  if (s.isoAgainst != null && s.isoAgainst >= 0.18) badges.push("Hard contact risk");
  if (s.groundBallPct != null && s.groundBallPct < 0.4) badges.push("Fly ball tendency");
  return badges;
}
