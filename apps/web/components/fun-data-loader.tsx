"use client";

import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";

type LoaderContext = "slate" | "hitters" | "pitchers" | "default";

const STEP_MS = 780;

const STEPS: Record<
  LoaderContext,
  { pct: number; line: string }[]
> = {
  slate: [
    { pct: 14, line: "Calling up today's schedule…" },
    { pct: 32, line: "Fetching games and first pitch times…" },
    { pct: 52, line: "Matching venues and probable arms…" },
    { pct: 72, line: "Almost ready to pick games…" },
    { pct: 86, line: "Hang tight—diamond loading…" },
  ],
  hitters: [
    { pct: 12, line: "Loading today's hitter data…" },
    { pct: 28, line: "Pulling rosters and matchups…" },
    { pct: 42, line: "Season stats, power splits, recent form…" },
    { pct: 55, line: "Factoring in park and matchup…" },
    { pct: 66, line: "Adding odds where available…" },
    { pct: 76, line: "Almost ready…" },
  ],
  pitchers: [
    { pct: 14, line: "Finding probable starters…" },
    { pct: 34, line: "Loading ERA, HR/9, and recent form…" },
    { pct: 54, line: "Layering in batted-ball and quality-of-contact hints…" },
    { pct: 74, line: "Sizing up vulnerability metrics…" },
    { pct: 87, line: "One more replay—finishing up…" },
  ],
  default: [
    { pct: 20, line: "Loading…" },
    { pct: 45, line: "Still working…" },
    { pct: 70, line: "Almost there…" },
    { pct: 85, line: "Hang tight…" },
  ],
};

const QUIPS = [
  "Still quicker than a pitching change with two mound visits.",
  "Good data clears the fence eventually.",
  "Back in the day this was all index cards and intuition.",
  "The cold streak always breaks—so does this spinner.",
  "If it drags, blame the 7th-inning stretch.",
  "Somewhere a radar gun just clocked this request.",
];

type FunDataLoaderProps = {
  context?: LoaderContext;
  className?: string;
  /** Tighter layout for sidebars / cards */
  compact?: boolean;
};

export function FunDataLoader({
  context = "default",
  className,
  compact = false,
}: FunDataLoaderProps) {
  const steps = useMemo(() => STEPS[context] ?? STEPS.default, [context]);
  const [phase, setPhase] = useState(0);
  const [tailBoost, setTailBoost] = useState(0);
  const [quipIndex, setQuipIndex] = useState(() =>
    Math.floor(Math.random() * QUIPS.length)
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setPhase((p) => (p < steps.length - 1 ? p + 1 : p));
    }, STEP_MS);
    return () => window.clearInterval(id);
  }, [steps.length]);

  const atLastPhase = phase >= steps.length - 1;

  useEffect(() => {
    if (!atLastPhase) {
      setTailBoost(0);
      return;
    }
    const id = window.setInterval(() => {
      setTailBoost((b) => (b < 22 ? b + 1 : b));
    }, 1100);
    return () => window.clearInterval(id);
  }, [atLastPhase]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setQuipIndex((i) => (i + 1) % QUIPS.length);
    }, 3200);
    return () => window.clearInterval(id);
  }, []);

  const step = steps[Math.min(phase, steps.length - 1)];
  const line =
    atLastPhase && tailBoost > 8
      ? "Still loading large slates—thanks for your patience."
      : step.line;
  const pct = Math.min(99, step.pct + tailBoost);

  return (
    <div
      className={cn(
        "rounded-xl border bg-card text-card-foreground shadow-sm",
        compact ? "p-4" : "p-6",
        className
      )}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className={cn("flex items-start gap-3", compact && "gap-2.5")}>
        <div
          className={cn(
            "flex shrink-0 items-center justify-center rounded-full bg-primary/10 text-lg",
            compact ? "h-9 w-9 text-base" : "h-12 w-12 text-xl"
          )}
          aria-hidden
        >
          ⚾
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <div>
            <p className={cn("font-medium", compact ? "text-sm" : "text-base")}>
              {line}
            </p>
            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
              {QUIPS[quipIndex]}
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="fun-loader-track">
              <div
                className="fun-loader-bar"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] font-medium uppercase tracking-wide text-muted-foreground sm:text-xs">
              <span>{atLastPhase ? "Working" : "Progress"}</span>
              <span className="tabular-nums">{pct}%</span>
            </div>
          </div>

          {!compact && (
            <div className="flex gap-1.5 text-xs text-muted-foreground">
              <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-primary/70" />
              <span
                className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-primary/50"
                style={{ animationDelay: "150ms" }}
              />
              <span
                className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-primary/30"
                style={{ animationDelay: "300ms" }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
