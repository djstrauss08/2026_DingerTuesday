"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { useDate } from "@/components/date-context";
import {
  fetchHittersBff,
  fetchPitchersBff,
  fetchSlateBff,
} from "@/lib/bff-client";
import { reconcileGameIdsWithSlate } from "@/lib/slate-game-ids";
import { Home, Users, Target, Bookmark, BookOpen } from "lucide-react";

const navItems: { href: "/" | "/hitters" | "/pitchers" | "/shortlist" | "/glossary"; label: string; icon: typeof Home }[] = [
  { href: "/", label: "Today", icon: Home },
  { href: "/hitters", label: "Hitters", icon: Users },
  { href: "/pitchers", label: "Pitchers", icon: Target },
  { href: "/shortlist", label: "Shortlist", icon: Bookmark },
  { href: "/glossary", label: "Glossary", icon: BookOpen },
];

export function Header() {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { selectedDate, selectedGameIds } = useDate();

  const prefetchHitters = () => {
    void (async () => {
      const slate = await queryClient.ensureQueryData({
        queryKey: ["slate", selectedDate],
        queryFn: () => fetchSlateBff(selectedDate),
        staleTime: 5 * 60 * 1000,
      });
      const g = reconcileGameIdsWithSlate(selectedGameIds, slate.games);
      if (g === undefined) return;
      await queryClient.prefetchQuery({
        queryKey: ["hitters", selectedDate, g],
        queryFn: () =>
          fetchHittersBff(selectedDate, g, {
            depth: "full",
            includeOdds: false,
          }),
        staleTime: 5 * 60 * 1000,
      });
    })();
  };

  const prefetchPitchers = () => {
    void (async () => {
      const slate = await queryClient.ensureQueryData({
        queryKey: ["slate", selectedDate],
        queryFn: () => fetchSlateBff(selectedDate),
        staleTime: 5 * 60 * 1000,
      });
      const g = reconcileGameIdsWithSlate(selectedGameIds, slate.games);
      if (g === undefined) return;
      await queryClient.prefetchQuery({
        queryKey: ["pitchers", selectedDate, g],
        queryFn: () => fetchPitchersBff(selectedDate, g),
        staleTime: 10 * 60 * 1000,
      });
    })();
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto px-4">
        <div className="flex h-14 items-center justify-between">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2">
              <span className="text-xl font-bold tracking-tight">Dinger</span>
              <span className="text-sm text-muted-foreground hidden sm:inline">
                HR Props
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onMouseEnter={() => {
                      if (item.href === "/hitters") prefetchHitters();
                      if (item.href === "/pitchers") prefetchPitchers();
                    }}
                    className={cn(
                      "flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-md transition-colors",
                      isActive
                        ? "bg-secondary text-secondary-foreground"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>

        <nav className="md:hidden flex items-center justify-around py-2 border-t -mx-4 px-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onMouseEnter={() => {
                  if (item.href === "/hitters") prefetchHitters();
                  if (item.href === "/pitchers") prefetchPitchers();
                }}
                className={cn(
                  "flex flex-col items-center gap-1 px-3 py-1 text-xs font-medium rounded-md transition-colors",
                  isActive
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-5 w-5" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
