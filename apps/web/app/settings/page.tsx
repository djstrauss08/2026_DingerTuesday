"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Settings, Database, Info, BookOpen, CheckCircle, XCircle, RefreshCw, Trash2 } from "lucide-react";
import { format } from "date-fns";

async function fetchHealth() {
  const res = await fetch("/api/health");
  if (!res.ok) throw new Error("Failed to fetch health");
  return res.json();
}

export default function SettingsPage() {
  const queryClient = useQueryClient();
  
  const { data: health, isLoading: healthLoading } = useQuery({
    queryKey: ["health"],
    queryFn: fetchHealth,
    refetchInterval: 30000,
  });

  const refreshMutation = useMutation({
    mutationFn: async () => {
      const today = format(new Date(), "yyyy-MM-dd");
      const res = await fetch(`/api/cache?action=refresh-all&date=${today}`, {
        method: "POST",
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["health"] });
    },
  });

  const cleanMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/cache?action=clean-expired", {
        method: "POST",
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["health"] });
    },
  });

  const clearMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/cache", { method: "DELETE" });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["health"] });
    },
  });

  return (
    <div className="container mx-auto px-4 py-6">
      <div className="mb-6">
        <h1 className="text-title flex items-center gap-2">
          <Settings className="h-7 w-7" />
          Settings
        </h1>
        <p className="text-muted-foreground">
          Data sources, status, and reference
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Database className="h-5 w-5" />
              Data Sources
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between py-2">
              <div>
                <div className="font-medium">MLB Stats Service</div>
                <div className="text-sm text-muted-foreground">
                  Player stats via MLB StatsAPI
                </div>
              </div>
              {healthLoading ? (
                <Badge variant="secondary">Checking...</Badge>
              ) : health?.services?.statsService?.status === "healthy" ? (
                <Badge variant="success" className="flex items-center gap-1">
                  <CheckCircle className="h-3 w-3" />
                  Healthy
                </Badge>
              ) : (
                <Badge variant="destructive" className="flex items-center gap-1">
                  <XCircle className="h-3 w-3" />
                  Unavailable
                </Badge>
              )}
            </div>

            <Separator />

            <div className="flex items-center justify-between py-2">
              <div>
                <div className="font-medium">Odds Provider</div>
                <div className="text-sm text-muted-foreground">
                  {health?.services?.oddsProvider?.mode === "mock"
                    ? "Demo mode (mocked data)"
                    : "Live odds feed"}
                </div>
              </div>
              <Badge
                variant={
                  health?.services?.oddsProvider?.mode === "mock"
                    ? "warning"
                    : "success"
                }
              >
                {health?.services?.oddsProvider?.mode === "mock"
                  ? "Demo Mode"
                  : "Live"}
              </Badge>
            </div>

            <Separator />

            <div className="text-sm">
              <div className="font-medium mb-2">Odds Integration</div>
              <p className="text-muted-foreground">
                {health?.services?.oddsProvider?.mode === "mock" ? (
                  <>
                    To connect your odds API, see the{" "}
                    <code className="text-xs bg-muted px-1 py-0.5 rounded">
                      ODDS_INTEGRATION.md
                    </code>{" "}
                    guide in the web app folder.
                  </>
                ) : (
                  "Connected to live odds provider."
                )}
              </p>
            </div>

            {health?.services?.statsService && (
              <>
                <Separator />
                <div className="text-sm text-muted-foreground space-y-1">
                  <div>
                    Cache entries: {health.services.statsService.cacheEntries}
                  </div>
                  <div>
                    Uptime:{" "}
                    {Math.round(health.services.statsService.uptimeSeconds / 60)}{" "}
                    minutes
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Database className="h-5 w-5" />
              Cache Management
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {health?.services?.database?.counts && (
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="p-2 rounded bg-muted/50">
                  <div className="text-muted-foreground">Games</div>
                  <div className="font-medium">{health.services.database.counts.games}</div>
                </div>
                <div className="p-2 rounded bg-muted/50">
                  <div className="text-muted-foreground">Hitters</div>
                  <div className="font-medium">{health.services.database.counts.hitters}</div>
                </div>
                <div className="p-2 rounded bg-muted/50">
                  <div className="text-muted-foreground">Player Details</div>
                  <div className="font-medium">{health.services.database.counts.playerDetails}</div>
                </div>
                <div className="p-2 rounded bg-muted/50">
                  <div className="text-muted-foreground">Odds Snapshots</div>
                  <div className="font-medium">{health.services.database.counts.oddsSnapshots}</div>
                </div>
              </div>
            )}

            {health?.services?.database?.stats && (
              <>
                <Separator />
                <div className="text-sm space-y-1 text-muted-foreground">
                  <div>
                    Hit Rate: {((health.services.database.stats.hitRate || 0) * 100).toFixed(1)}%
                    ({health.services.database.stats.hits} hits / {health.services.database.stats.misses} misses)
                  </div>
                </div>
              </>
            )}

            <Separator />

            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => refreshMutation.mutate()}
                disabled={refreshMutation.isPending}
              >
                <RefreshCw className={`h-4 w-4 mr-1 ${refreshMutation.isPending ? "animate-spin" : ""}`} />
                Refresh Today
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => cleanMutation.mutate()}
                disabled={cleanMutation.isPending}
              >
                Clean Expired
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (confirm("Clear all cached data?")) {
                    clearMutation.mutate();
                  }
                }}
                disabled={clearMutation.isPending}
                className="text-destructive hover:text-destructive"
              >
                <Trash2 className="h-4 w-4 mr-1" />
                Clear All
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Info className="h-5 w-5" />
              About
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <div className="font-medium">Dinger Tuesday</div>
              <div className="text-sm text-muted-foreground">
                MLB Home Run Prop Handicapping Tool
              </div>
            </div>

            <Separator />

            <div className="space-y-2 text-sm">
              <p>
                This tool helps you analyze MLB home run prop bets by combining
                player statistics with odds data.
              </p>
              <p>
                All stats are sourced from the official MLB Stats API. Odds are
                displayed for reference only.
              </p>
            </div>

            <div className="p-3 rounded-lg bg-yellow-50 dark:bg-yellow-950 text-yellow-800 dark:text-yellow-200 text-sm">
              <strong>Disclaimer:</strong> This is an informational tool only,
              not betting advice. Always gamble responsibly.
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <BookOpen className="h-5 w-5" />
              Glossary
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <GlossaryItem
                term="HR"
                definition="Home Runs - total home runs hit"
              />
              <GlossaryItem
                term="PA"
                definition="Plate Appearances - times batting"
              />
              <GlossaryItem
                term="HR/PA"
                definition="Home Run Rate - HR per plate appearance"
              />
              <GlossaryItem
                term="ISO"
                definition="Isolated Power - SLG minus AVG, measures raw power"
              />
              <GlossaryItem
                term="SLG"
                definition="Slugging Percentage - total bases per at-bat"
              />
              <GlossaryItem
                term="AVG"
                definition="Batting Average - hits per at-bat"
              />
              <GlossaryItem
                term="OBP"
                definition="On-Base Percentage - times reached base per PA"
              />
              <GlossaryItem
                term="L14"
                definition="Last 14 days/games - recent performance window"
              />
              <GlossaryItem
                term="Split"
                definition="Performance vs left or right-handed pitchers"
              />
              <GlossaryItem
                term="Park Factor"
                definition="How ballpark affects scoring (>1 = hitter-friendly)"
              />
              <GlossaryItem
                term="Best Odds"
                definition="Highest available odds across sportsbooks"
              />
              <GlossaryItem
                term="Stale"
                definition="Odds that haven't been updated in 5+ minutes"
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function GlossaryItem({
  term,
  definition,
}: {
  term: string;
  definition: string;
}) {
  return (
    <div className="p-3 rounded-lg bg-muted/50">
      <div className="font-mono font-medium text-sm">{term}</div>
      <div className="text-sm text-muted-foreground mt-1">{definition}</div>
    </div>
  );
}
