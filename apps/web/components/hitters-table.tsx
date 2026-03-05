"use client";

import { useMemo, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  flexRender,
  SortingState,
  ColumnDef,
  ColumnFiltersState,
} from "@tanstack/react-table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { OddsDisplay } from "@/components/odds-display";
import { SaveButton } from "@/components/save-button";
import { FilterPanel } from "@/components/filter-panel";
import { PowerScoreBadge } from "@/components/power-score";
import { formatStat, formatGameTime, cn } from "@/lib/utils";
import {
  computeAllPowerScores,
  applyFilters,
  type HitterFilters,
  type PowerScore,
} from "@/lib/analytics";
import {
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Search,
  Filter,
  X,
  TrendingUp,
  Building2,
} from "lucide-react";
import type { HitterDailyRow } from "@/lib/types";

type HittersTableProps = {
  hitters: HitterDailyRow[];
  isLoading?: boolean;
  date: string;
};

export function HittersTable({ hitters, isLoading, date }: HittersTableProps) {
  const router = useRouter();
  const [sorting, setSorting] = useState<SortingState>([
    { id: "powerScore", desc: true },
  ]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [globalFilter, setGlobalFilter] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<HitterFilters>({});
  const [activePreset, setActivePreset] = useState<string | null>(null);

  const powerScores = useMemo(
    () => computeAllPowerScores(hitters),
    [hitters]
  );

  const filteredHitters = useMemo(() => {
    return applyFilters(hitters, filters, powerScores);
  }, [hitters, filters, powerScores]);

  const SortableHeader = useCallback(
    ({
      column,
      children,
    }: {
      column: any;
      children: React.ReactNode;
    }) => {
      const sorted = column.getIsSorted();
      return (
        <Button
          variant="ghost"
          size="sm"
          className="-ml-3 h-8 gap-1"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
        >
          {children}
          {sorted === "asc" ? (
            <ArrowUp className="h-3 w-3" />
          ) : sorted === "desc" ? (
            <ArrowDown className="h-3 w-3" />
          ) : (
            <ArrowUpDown className="h-3 w-3 opacity-50" />
          )}
        </Button>
      );
    },
    []
  );

  const columns: ColumnDef<HitterDailyRow>[] = useMemo(
    () => [
      {
        id: "save",
        header: "",
        cell: ({ row }) => (
          <SaveButton
            playerId={row.original.playerId}
            playerName={row.original.playerName}
            team={row.original.team.abbreviation}
            date={date}
            eventId={row.original.gameId}
          />
        ),
        size: 40,
        enableSorting: false,
      },
      {
        id: "powerScore",
        accessorFn: (row) => powerScores.get(row.playerId)?.total ?? 0,
        header: ({ column }) => (
          <SortableHeader column={column}>Score</SortableHeader>
        ),
        cell: ({ row }) => {
          const score = powerScores.get(row.original.playerId);
          return score ? <PowerScoreBadge score={score} compact /> : null;
        },
        size: 80,
      },
      {
        accessorKey: "playerName",
        header: ({ column }) => (
          <SortableHeader column={column}>Player</SortableHeader>
        ),
        cell: ({ row }) => (
          <div>
            <div className="font-medium">{row.original.playerName}</div>
            <div className="text-xs text-muted-foreground flex items-center gap-1">
              <span>{row.original.team.abbreviation}</span>
              <span className="text-muted-foreground/50">•</span>
              <Badge variant="outline" className="font-mono text-[10px] px-1 py-0">
                {row.original.bats}
              </Badge>
            </div>
          </div>
        ),
      },
      {
        id: "matchup",
        header: "Matchup",
        cell: ({ row }) => {
          const pitcher = row.original.opposingPitcher;
          const hasEdge =
            pitcher &&
            ((row.original.bats === "L" && pitcher.throws === "R") ||
              (row.original.bats === "R" && pitcher.throws === "L") ||
              row.original.bats === "S");

          return (
            <div className="text-sm">
              <div className="flex items-center gap-1">
                <span>vs {row.original.opponent.abbreviation}</span>
                {hasEdge && (
                  <TrendingUp className="h-3 w-3 text-green-500" />
                )}
              </div>
              <div className="text-xs text-muted-foreground flex items-center gap-1">
                {pitcher ? (
                  <>
                    <span className="truncate max-w-[80px]">
                      {pitcher.name.split(" ").pop()}
                    </span>
                    <Badge
                      variant="outline"
                      className="font-mono text-[10px] px-1 py-0"
                    >
                      {pitcher.throws}HP
                    </Badge>
                  </>
                ) : (
                  <span>TBD</span>
                )}
              </div>
            </div>
          );
        },
      },
      {
        id: "seasonHr",
        accessorFn: (row) => row.seasonStats.hr,
        header: ({ column }) => (
          <SortableHeader column={column}>HR</SortableHeader>
        ),
        cell: ({ row }) => (
          <span className="font-mono tabular-nums font-medium">
            {row.original.seasonStats.hr}
          </span>
        ),
        size: 60,
      },
      {
        id: "iso",
        accessorFn: (row) => row.seasonStats.iso,
        header: ({ column }) => (
          <SortableHeader column={column}>ISO</SortableHeader>
        ),
        cell: ({ row }) => {
          const iso = row.original.seasonStats.iso;
          return (
            <span
              className={cn(
                "font-mono tabular-nums text-sm",
                iso >= 0.25 && "text-green-500 font-medium",
                iso >= 0.2 && iso < 0.25 && "text-emerald-500",
                iso < 0.14 && "text-muted-foreground"
              )}
            >
              {formatStat(iso, 3)}
            </span>
          );
        },
        size: 70,
      },
      {
        id: "hrPerPA",
        accessorFn: (row) => row.seasonStats.hrPerPA,
        header: ({ column }) => (
          <SortableHeader column={column}>HR/PA</SortableHeader>
        ),
        cell: ({ row }) => {
          const rate = row.original.seasonStats.hrPerPA;
          return (
            <span
              className={cn(
                "font-mono tabular-nums text-sm",
                rate >= 0.05 && "text-green-500 font-medium",
                rate >= 0.035 && rate < 0.05 && "text-emerald-500"
              )}
            >
              {formatStat(rate, 3)}
            </span>
          );
        },
        size: 70,
      },
      {
        id: "recentHr",
        accessorFn: (row) => row.recentStats?.hr ?? -1,
        header: ({ column }) => (
          <SortableHeader column={column}>L14</SortableHeader>
        ),
        cell: ({ row }) => {
          const recent = row.original.recentStats;
          if (!recent) return <span className="text-muted-foreground">-</span>;
          return (
            <div className="text-sm">
              <span
                className={cn(
                  "font-mono tabular-nums",
                  recent.hr >= 3 && "text-green-500 font-medium",
                  recent.hr >= 2 && recent.hr < 3 && "text-emerald-500"
                )}
              >
                {recent.hr} HR
              </span>
            </div>
          );
        },
        size: 60,
      },
      {
        id: "venue",
        accessorFn: (row) => row.venue.parkFactor ?? 1,
        header: ({ column }) => (
          <SortableHeader column={column}>
            <Building2 className="h-3 w-3" />
          </SortableHeader>
        ),
        cell: ({ row }) => {
          const pf = row.original.venue.parkFactor;
          if (!pf) return <span className="text-muted-foreground">-</span>;
          return (
            <span
              className={cn(
                "font-mono tabular-nums text-sm",
                pf >= 1.1 && "text-green-500 font-medium",
                pf >= 1.05 && pf < 1.1 && "text-emerald-500",
                pf < 0.95 && "text-red-400"
              )}
            >
              {pf.toFixed(2)}
            </span>
          );
        },
        size: 60,
      },
      {
        id: "odds",
        header: "Odds",
        cell: ({ row }) => <OddsDisplay odds={row.original.odds} compact />,
        size: 100,
        enableSorting: false,
      },
    ],
    [date, powerScores, SortableHeader]
  );

  const table = useReactTable({
    data: filteredHitters,
    columns,
    state: {
      sorting,
      columnFilters,
      globalFilter,
    },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const handleRowClick = (playerId: string) => {
    router.push(`/player/${playerId}?date=${date}`);
  };

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-20 w-full" />
        {[1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-14 w-full" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search players..."
            value={globalFilter}
            onChange={(e) => setGlobalFilter(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={showFilters ? "secondary" : "outline"}
            size="sm"
            onClick={() => setShowFilters(!showFilters)}
          >
            <Filter className="h-4 w-4 mr-1" />
            Filters
            {Object.keys(filters).length > 0 && (
              <Badge variant="default" className="ml-1 h-5 w-5 p-0 justify-center">
                {Object.keys(filters).length}
              </Badge>
            )}
          </Button>
          {(Object.keys(filters).length > 0 || globalFilter) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setFilters({});
                setActivePreset(null);
                setGlobalFilter("");
              }}
            >
              <X className="h-4 w-4 mr-1" />
              Clear
            </Button>
          )}
        </div>
      </div>

      {showFilters && (
        <div className="p-4 bg-muted/50 rounded-lg border">
          <FilterPanel
            filters={filters}
            onFiltersChange={setFilters}
            activePreset={activePreset}
            onPresetSelect={setActivePreset}
            hitterCount={hitters.length}
            filteredCount={table.getRowModel().rows.length}
          />
        </div>
      )}

      <div className="border rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id} className="border-b bg-muted/50">
                  {headerGroup.headers.map((header) => (
                    <th
                      key={header.id}
                      className="h-10 px-3 text-left align-middle font-medium text-muted-foreground text-sm whitespace-nowrap"
                      style={{ width: header.getSize() }}
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length}
                    className="h-24 text-center text-muted-foreground"
                  >
                    No hitters match the current filters
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    className={cn(
                      "border-b transition-colors hover:bg-muted/50 cursor-pointer"
                    )}
                    onClick={() => handleRowClick(row.original.playerId)}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-3 py-2 align-middle">
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext()
                        )}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {!showFilters && (
        <div className="text-sm text-muted-foreground">
          Showing {table.getRowModel().rows.length} of {hitters.length} hitters
        </div>
      )}
    </div>
  );
}
