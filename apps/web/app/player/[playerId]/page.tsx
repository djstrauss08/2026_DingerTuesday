"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { OddsDisplay, OddsBooksList } from "@/components/odds-display";
import { SaveButton } from "@/components/save-button";
import { formatStat, formatGameTime, formatPercentage } from "@/lib/utils";
import { ArrowLeft, AlertCircle, Clock, MapPin, User, Zap } from "lucide-react";
import type { PlayerResponse, HitterDailyRow } from "@/lib/types";
import { format, parseISO } from "date-fns";
import { computePowerScore, getPowerScoreColor, getPowerScoreLabel } from "@/lib/analytics";
import { cn } from "@/lib/utils";

async function fetchPlayer(
  playerId: string,
  date: string
): Promise<PlayerResponse> {
  const res = await fetch(`/api/player/${playerId}?date=${date}`);
  if (!res.ok) {
    throw new Error("Failed to fetch player");
  }
  return res.json();
}

export default function PlayerPage({
  params,
}: {
  params: { playerId: string };
}) {
  const searchParams = useSearchParams();
  const date = searchParams.get("date") || format(new Date(), "yyyy-MM-dd");
  const { playerId } = params;

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["player", playerId, date],
    queryFn: () => fetchPlayer(playerId, date),
    staleTime: 10 * 60 * 1000,
  });

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-6">
        <Skeleton className="h-8 w-32 mb-6" />
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-6">
            <Skeleton className="h-48" />
            <Skeleton className="h-64" />
          </div>
          <div className="space-y-6">
            <Skeleton className="h-48" />
            <Skeleton className="h-48" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="container mx-auto px-4 py-6">
        <Link href="/hitters">
          <Button variant="ghost" size="sm" className="mb-6">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Hitters
          </Button>
        </Link>
        <Card>
          <CardContent className="py-8">
            <div className="flex flex-col items-center justify-center text-center">
              <AlertCircle className="h-12 w-12 text-destructive mb-4" />
              <h3 className="text-lg font-medium mb-2">Failed to load player</h3>
              <p className="text-muted-foreground mb-4">
                {error instanceof Error ? error.message : "An error occurred"}
              </p>
              <Button onClick={() => refetch()}>Try Again</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { player } = data;
  const { currentGame, seasonStats, recentStats, splits, odds } = player;

  return (
    <div className="container mx-auto px-4 py-6">
      <Link href="/hitters">
        <Button variant="ghost" size="sm" className="mb-6">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Hitters
        </Button>
      </Link>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-start justify-between">
                <div>
                  <CardTitle className="text-2xl">{player.player.name}</CardTitle>
                  <div className="flex items-center gap-2 mt-2 text-muted-foreground">
                    <span>{player.player.team.name}</span>
                    <span>·</span>
                    <span>{player.player.position}</span>
                    <Badge variant="outline" className="font-mono">
                      Bats {player.player.bats}
                    </Badge>
                  </div>
                </div>
                <SaveButton
                  playerId={player.player.id}
                  playerName={player.player.name}
                  team={player.player.team.abbreviation}
                  date={date}
                  eventId={currentGame?.gameId || ""}
                  size="default"
                />
              </div>
            </CardHeader>
            {currentGame && (
              <CardContent className="border-t pt-4">
                <h4 className="font-medium mb-3 flex items-center gap-2">
                  <User className="h-4 w-4" />
                  Today&apos;s Matchup
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div>
                    <div className="text-xs text-muted-foreground mb-1">
                      Opponent
                    </div>
                    <div className="font-medium">
                      vs {currentGame.opponent.abbreviation}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground mb-1">
                      <Clock className="h-3 w-3 inline mr-1" />
                      Game Time
                    </div>
                    <div className="font-medium">
                      {formatGameTime(currentGame.gameTime)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground mb-1">
                      <MapPin className="h-3 w-3 inline mr-1" />
                      Venue
                    </div>
                    <div className="font-medium truncate">
                      {currentGame.venue.name}
                    </div>
                  </div>
                  {currentGame.opposingPitcher && (
                    <div>
                      <div className="text-xs text-muted-foreground mb-1">
                        Pitcher
                      </div>
                      <div className="font-medium">
                        {currentGame.opposingPitcher.name.split(" ").pop()} (
                        {currentGame.opposingPitcher.throws})
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            )}
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Statistics</CardTitle>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue="season">
                <TabsList className="mb-4">
                  <TabsTrigger value="season">Season</TabsTrigger>
                  <TabsTrigger value="recent">Recent</TabsTrigger>
                  <TabsTrigger value="splits">Splits</TabsTrigger>
                </TabsList>

                <TabsContent value="season">
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-4">
                    <StatBox label="HR" value={seasonStats.homeRuns} />
                    <StatBox label="PA" value={seasonStats.plateAppearances} />
                    <StatBox
                      label="HR/PA"
                      value={formatStat(seasonStats.hrPerPA, 3)}
                    />
                    <StatBox
                      label="ISO"
                      value={formatStat(seasonStats.iso, 3)}
                    />
                    <StatBox
                      label="SLG"
                      value={formatStat(seasonStats.slg, 3)}
                    />
                    <StatBox
                      label="AVG"
                      value={formatStat(seasonStats.avg, 3)}
                    />
                    <StatBox
                      label="OBP"
                      value={formatStat(seasonStats.obp, 3)}
                    />
                    <StatBox label="Games" value={seasonStats.gamesPlayed} />
                    <StatBox label="Hits" value={seasonStats.hits} />
                    <StatBox label="RBI" value={seasonStats.rbi} />
                  </div>
                </TabsContent>

                <TabsContent value="recent">
                  {recentStats ? (
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-4">
                      <StatBox
                        label={`HR (L${recentStats.days})`}
                        value={recentStats.homeRuns}
                      />
                      <StatBox label="PA" value={recentStats.plateAppearances} />
                      <StatBox
                        label="HR/PA"
                        value={formatStat(recentStats.hrPerPA, 3)}
                      />
                      <StatBox
                        label="ISO"
                        value={formatStat(recentStats.iso, 3)}
                      />
                      <StatBox
                        label="SLG"
                        value={formatStat(recentStats.slg, 3)}
                      />
                      <StatBox
                        label="AVG"
                        value={formatStat(recentStats.avg, 3)}
                      />
                      <StatBox label="Hits" value={recentStats.hits} />
                      <StatBox label="Games" value={recentStats.games} />
                    </div>
                  ) : (
                    <p className="text-muted-foreground">
                      No recent stats available
                    </p>
                  )}
                </TabsContent>

                <TabsContent value="splits">
                  {splits ? (
                    <div className="space-y-4">
                      {splits.vsLeft && (
                        <div>
                          <h5 className="font-medium mb-2">vs Left-Handed Pitchers</h5>
                          <div className="grid grid-cols-3 sm:grid-cols-5 gap-4">
                            <StatBox label="PA" value={splits.vsLeft.plateAppearances} />
                            <StatBox label="HR" value={splits.vsLeft.homeRuns} />
                            <StatBox
                              label="ISO"
                              value={formatStat(splits.vsLeft.iso, 3)}
                            />
                            <StatBox
                              label="SLG"
                              value={formatStat(splits.vsLeft.slg, 3)}
                            />
                            <StatBox
                              label="AVG"
                              value={formatStat(splits.vsLeft.avg, 3)}
                            />
                          </div>
                        </div>
                      )}
                      {splits.vsRight && (
                        <div>
                          <h5 className="font-medium mb-2">vs Right-Handed Pitchers</h5>
                          <div className="grid grid-cols-3 sm:grid-cols-5 gap-4">
                            <StatBox label="PA" value={splits.vsRight.plateAppearances} />
                            <StatBox label="HR" value={splits.vsRight.homeRuns} />
                            <StatBox
                              label="ISO"
                              value={formatStat(splits.vsRight.iso, 3)}
                            />
                            <StatBox
                              label="SLG"
                              value={formatStat(splits.vsRight.slg, 3)}
                            />
                            <StatBox
                              label="AVG"
                              value={formatStat(splits.vsRight.avg, 3)}
                            />
                          </div>
                        </div>
                      )}
                      {!splits.vsLeft && !splits.vsRight && (
                        <p className="text-muted-foreground">
                          No split stats available
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-muted-foreground">
                      No split stats available
                    </p>
                  )}
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <PowerScoreCard player={player} />

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">HR Odds</CardTitle>
            </CardHeader>
            <CardContent>
              <OddsDisplay odds={odds} />
              {odds && odds.books.length > 0 && (
                <div className="mt-4 pt-4 border-t">
                  <h4 className="text-sm font-medium mb-3">By Book</h4>
                  <OddsBooksList odds={odds} />
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Park Context</CardTitle>
            </CardHeader>
            <CardContent>
              {currentGame?.venue ? (
                <div className="space-y-3">
                  <div>
                    <div className="text-xs text-muted-foreground mb-1">
                      Venue
                    </div>
                    <div className="font-medium">{currentGame.venue.name}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground mb-1">
                      Park Factor (HR)
                    </div>
                    <div className="font-medium">
                      {currentGame.venue.parkFactor
                        ? currentGame.venue.parkFactor.toFixed(2)
                        : "N/A"}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">
                      {currentGame.venue.parkFactor ? (
                        currentGame.venue.parkFactor > 1
                          ? "Hitter-friendly"
                          : currentGame.venue.parkFactor < 1
                            ? "Pitcher-friendly"
                            : "Neutral"
                      ) : (
                        "Park factor data unavailable"
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-muted-foreground">
                  No game scheduled for this date
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Key Metrics</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <MetricRow
                  label="HR Rate"
                  value={formatPercentage(seasonStats.hrPerPA, 1)}
                  description="Home runs per plate appearance"
                />
                <MetricRow
                  label="ISO"
                  value={formatStat(seasonStats.iso, 3)}
                  description="Isolated power (SLG - AVG)"
                />
                {currentGame?.opposingPitcher && splits && (
                  <MetricRow
                    label={`ISO vs ${currentGame.opposingPitcher.throws}HP`}
                    value={formatStat(
                      currentGame.opposingPitcher.throws === "L"
                        ? splits.vsLeft?.iso
                        : splits.vsRight?.iso,
                      3
                    )}
                    description={`ISO against ${currentGame.opposingPitcher.throws === "L" ? "left" : "right"}-handed pitchers`}
                  />
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function StatBox({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="p-3 rounded-lg bg-muted/50 text-center">
      <div className="text-xs text-muted-foreground mb-1">{label}</div>
      <div className="font-mono font-medium tabular-nums">{value}</div>
    </div>
  );
}

function MetricRow({
  label,
  value,
  description,
}: {
  label: string;
  value: string;
  description: string;
}) {
  return (
    <div className="flex items-center justify-between py-2 border-b last:border-0">
      <div>
        <div className="font-medium text-sm">{label}</div>
        <div className="text-xs text-muted-foreground">{description}</div>
      </div>
      <div className="font-mono font-medium tabular-nums">{value}</div>
    </div>
  );
}

function PowerScoreCard({ player }: { player: any }) {
  const { currentGame, seasonStats, recentStats, odds } = player;
  
  const mockHitterRow: HitterDailyRow = {
    playerId: player.player.id,
    playerName: player.player.name,
    team: player.player.team,
    opponent: currentGame?.opponent || { id: "", name: "", abbreviation: "" },
    gameId: currentGame?.gameId || "",
    gameTime: currentGame?.gameTime || "",
    bats: player.player.bats,
    opposingPitcher: currentGame?.opposingPitcher,
    seasonStats: {
      hr: seasonStats.homeRuns,
      pa: seasonStats.plateAppearances,
      hrPerPA: seasonStats.hrPerPA,
      iso: seasonStats.iso,
      slg: seasonStats.slg,
      avg: seasonStats.avg,
    },
    recentStats: recentStats
      ? {
          hr: recentStats.homeRuns,
          pa: recentStats.plateAppearances,
          hrPerPA: recentStats.hrPerPA,
          iso: recentStats.iso,
          days: recentStats.days,
        }
      : undefined,
    splitIsoVsHand: null,
    venue: {
      name: currentGame?.venue?.name || "",
      parkFactor: currentGame?.venue?.parkFactor,
    },
    odds: odds || null,
  };

  const score = computePowerScore(mockHitterRow);
  const colorClass = getPowerScoreColor(score.total);
  const label = getPowerScoreLabel(score.total);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2">
          <Zap className="h-5 w-5" />
          Power Score
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-center mb-4">
          <div className={cn("text-5xl font-bold font-mono tabular-nums", colorClass)}>
            {score.total}
          </div>
          <div className={cn("text-sm font-medium", colorClass)}>{label}</div>
        </div>
        
        <div className="space-y-3">
          <ScoreBar label="Season Power" value={score.seasonPower} weight="30%" />
          <ScoreBar label="Recent Form" value={score.recentForm} weight="25%" />
          <ScoreBar label="Matchup" value={score.matchup} weight="20%" />
          <ScoreBar label="Venue" value={score.venue} weight="15%" />
          <ScoreBar label="Odds Value" value={score.odds} weight="10%" />
        </div>
      </CardContent>
    </Card>
  );
}

function ScoreBar({
  label,
  value,
  weight,
}: {
  label: string;
  value: number;
  weight: string;
}) {
  const getBarColor = (v: number): string => {
    if (v >= 80) return "bg-green-500";
    if (v >= 60) return "bg-emerald-500";
    if (v >= 40) return "bg-yellow-500";
    if (v >= 20) return "bg-orange-500";
    return "bg-red-500";
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono tabular-nums">
          {value} <span className="text-muted-foreground text-xs">({weight})</span>
        </span>
      </div>
      <div className="h-2 bg-muted rounded-full overflow-hidden">
        <div
          className={cn("h-full rounded-full transition-all", getBarColor(value))}
          style={{ width: `${value}%` }}
        />
      </div>
    </div>
  );
}
