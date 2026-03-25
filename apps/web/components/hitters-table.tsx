"use client";

import { useMemo, useState, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  flexRender,
  SortingState,
  ColumnDef,
  ColumnFiltersState,
  PaginationState,
} from "@tanstack/react-table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FunDataLoader } from "@/components/fun-data-loader";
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

const PAGE_SIZE = 25;

/** Sort / rank key: prior-season HR, then current-season HR for rookies or missing prior. */
function hitterRankHrKey(row: HitterDailyRow): number {
  return row.priorSeasonStats?.hr ?? row.seasonStats.hr ?? -1;
}

type HittersTableProps = {
  hitters: HitterDailyRow[];
  isLoading?: boolean;
  date: string;
};

export function HittersTable({ hitters, isLoading, date }: HittersTableProps) {
  const router = useRouter();
  const baselineYear = useMemo(() => {
    const y = parseInt(date.slice(0, 4), 10);
    return Number.isFinite(y) ? y - 1 : null;
  }, [date]);
  const [sorting, setSorting] = useState<SortingState>([
    { id: "priorSeasonHr", desc: true },
    { id: "playerName", desc: false },
  ]);
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: PAGE_SIZE,
  });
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

  useEffect(() => {
    setPagination((p) => ({ ...p, pageIndex: 0 }));
  }, [filteredHitters.length, globalFilter, date, filters]);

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
        id: "priorSeasonHr",
        accessorFn: (row) => hitterRankHrKey(row),
        header: ({ column }) => (
          <SortableHeader column={column}>
            <span className="inline-flex flex-col items-start leading-tight">
              <span>Prev HR</span>
              {baselineYear != null && (
                <span className="text-[10px] font-normal text-muted-foreground">
                  {baselineYear}
                </span>
              )}
            </span>
          </SortableHeader>
        ),
        cell: ({ row }) => {
          const p = row.original.priorSeasonStats;
          if (p) {
            return (
              <span className="font-mono tabular-nums text-sm text-muted-foreground">
                {p.hr}
              </span>
            );
          }
          const ytd = row.original.seasonStats.hr;
          return (
            <span
              className="font-mono tabular-nums text-sm text-muted-foreground"
              title="No prior-season row; sort uses current-year HR"
            >
              {ytd}
              <span className="ml-1 text-[10px] font-sans font-normal opacity-70">
                YTD
              </span>
            </span>
          );
        },
        size: 64,
      },
      {
        id: "priorIso",
        accessorFn: (row) => row.priorSeasonStats?.iso ?? -1,
        header: ({ column }) => (
          <SortableHeader column={column}>
            <span className="inline-flex flex-col items-start leading-tight">
              <span>Prev ISO</span>
              {baselineYear != null && (
                <span className="text-[10px] font-normal text-muted-foreground">
                  {baselineYear}
                </span>
              )}
            </span>
          </SortableHeader>
        ),
        cell: ({ row }) => {
          const p = row.original.priorSeasonStats;
          if (!p) return <span className="text-muted-foreground">—</span>;
          return (
            <span className="font-mono tabular-nums text-sm text-muted-foreground">
              {formatStat(p.iso, 3)}
            </span>
          );
        },
        size: 72,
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
    [date, powerScores, SortableHeader, baselineYear]
  );

  const table = useReactTable({
    data: filteredHitters,
    columns,
    state: {
      sorting,
      columnFilters,
      globalFilter,
      pagination,
    },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onGlobalFilterChange: setGlobalFilter,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    enableMultiSort: true,
  });

  const handleRowClick = (playerId: string) => {
    router.push(`/player/${playerId}`);
  };

  if (isLoading) {
    return <FunDataLoader context="hitters" />;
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
            filteredCount={filteredHitters.length}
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

      {filteredHitters.length > PAGE_SIZE && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-lg border bg-muted/30 px-3 py-2.5">
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">
              Page {pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}
            </span>
            <span className="mx-2 hidden sm:inline">·</span>
            <span className="block sm:inline mt-1 sm:mt-0">
              {table.getRowModel().rows.length} on this page · {filteredHitters.length}{" "}
              match filters · {hitters.length} on slate
            </span>
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {!showFilters && (
        <div className="text-sm text-muted-foreground">
          {table.getPageCount() <= 1 ? (
            <>
              Showing all {filteredHitters.length} of {hitters.length} hitters (after filters).
              Default order: prior-season HR (YTD when prior is missing).
            </>
          ) : (
            <>
              {PAGE_SIZE} per page · default order: prior-season HR · use column headers to
              re-sort
            </>
          )}
        </div>
      )}
    </div>
  );
}
