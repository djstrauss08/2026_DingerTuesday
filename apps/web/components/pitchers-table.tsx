"use client";

import { useMemo, useState, useCallback } from "react";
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
import { FunDataLoader } from "@/components/fun-data-loader";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { formatStat, formatGameTime, cn } from "@/lib/utils";
import { computeAllAttackScores } from "@/lib/analytics";
import type { AttackScoreBreakdown } from "@/lib/types";
import {
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Search,
  Info,
  Target,
} from "lucide-react";
import type { PitcherRow } from "@/lib/types";

type PitchersTableProps = {
  pitchers: PitcherRow[];
  isLoading?: boolean;
  date: string;
  onRowClick: (pitcherId: string) => void;
};

export function PitchersTable({
  pitchers = [],
  isLoading,
  date,
  onRowClick,
}: PitchersTableProps) {
  const baselineYear = useMemo(() => {
    const y = parseInt(date.slice(0, 4), 10);
    return Number.isFinite(y) ? y - 1 : null;
  }, [date]);
  const [sorting, setSorting] = useState<SortingState>([
    { id: "attackScore", desc: true },
  ]);
  const [globalFilter, setGlobalFilter] = useState("");

  const attackScores = useMemo(
    () => computeAllAttackScores(pitchers),
    [pitchers]
  );

  const SortableHeader = useCallback(
    ({
      column,
      children,
    }: {
      column: { getIsSorted: () => false | "asc" | "desc"; toggleSorting: (desc: boolean) => void };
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

  const columns: ColumnDef<PitcherRow>[] = useMemo(
    () => [
      {
        accessorKey: "pitcherName",
        header: ({ column }) => (
          <SortableHeader column={column}>Pitcher</SortableHeader>
        ),
        cell: ({ row }) => (
          <div>
            <div className="font-medium">{row.original.pitcherName}</div>
            <div className="text-xs text-muted-foreground">
              {row.original.team.abbreviation}
            </div>
          </div>
        ),
      },
      {
        id: "opponent",
        accessorFn: (row) => row.opponent.abbreviation,
        header: "Opponent",
        cell: ({ row }) => (
          <span className="text-sm">{row.original.opponent.abbreviation}</span>
        ),
      },
      {
        id: "gameTime",
        accessorFn: (row) => row.gameTime,
        header: "Time",
        cell: ({ row }) => (
          <span className="text-sm">
            {formatGameTime(row.original.gameTime)}
          </span>
        ),
      },
      {
        accessorKey: "throws",
        header: "Throws",
        cell: ({ row }) => (
          <Badge variant="outline" className="font-mono text-xs">
            {row.original.throws}
          </Badge>
        ),
        size: 50,
      },
      {
        id: "ip",
        accessorFn: (row) => row.seasonStats.inningsPitched ?? -1,
        header: ({ column }) => (
          <SortableHeader column={column}>IP</SortableHeader>
        ),
        cell: ({ row }) => (
          <span className="font-mono text-sm">
            {row.original.seasonStats.inningsPitched != null
              ? formatStat(row.original.seasonStats.inningsPitched, 1)
              : "—"}
          </span>
        ),
        size: 50,
      },
      {
        id: "era",
        accessorFn: (row) => row.seasonStats.era ?? -1,
        header: ({ column }) => (
          <SortableHeader column={column}>ERA</SortableHeader>
        ),
        cell: ({ row }) => (
          <span className="font-mono text-sm">
            {row.original.seasonStats.era != null
              ? formatStat(row.original.seasonStats.era, 2)
              : "—"}
          </span>
        ),
        size: 60,
      },
      {
        id: "hr9",
        accessorFn: (row) => row.seasonStats.hrPer9 ?? -1,
        header: ({ column }) => (
          <SortableHeader column={column}>HR/9</SortableHeader>
        ),
        cell: ({ row }) => {
          const hr9 = row.original.seasonStats.hrPer9;
          return (
            <span
              className={cn(
                "font-mono text-sm",
                hr9 != null && hr9 >= 1.2 && "text-amber-600 font-medium"
              )}
            >
              {hr9 != null ? formatStat(hr9, 2) : "—"}
            </span>
          );
        },
        size: 60,
      },
      {
        id: "priorEra",
        accessorFn: (row) => row.priorSeasonStats?.era ?? -1,
        header: ({ column }) => (
          <SortableHeader column={column}>
            <span className="inline-flex flex-col items-start leading-tight">
              <span>Prev ERA</span>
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
          if (!p || p.era == null) {
            return <span className="text-muted-foreground">—</span>;
          }
          return (
            <span className="font-mono text-sm text-muted-foreground">
              {formatStat(p.era, 2)}
            </span>
          );
        },
        size: 68,
      },
      {
        id: "priorHr9",
        accessorFn: (row) => row.priorSeasonStats?.hrPer9 ?? -1,
        header: ({ column }) => (
          <SortableHeader column={column}>
            <span className="inline-flex flex-col items-start leading-tight">
              <span>Prev HR/9</span>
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
          if (!p || p.hrPer9 == null) {
            return <span className="text-muted-foreground">—</span>;
          }
          return (
            <span
              className={cn(
                "font-mono text-sm text-muted-foreground",
                p.hrPer9 >= 1.2 && "text-amber-600 font-medium"
              )}
            >
              {formatStat(p.hrPer9, 2)}
            </span>
          );
        },
        size: 72,
      },
      {
        id: "attackScore",
        accessorFn: (row) => attackScores.get(row?.pitcherId)?.total ?? 0,
        header: ({ column }) => (
          <div className="flex items-center gap-1">
            <SortableHeader column={column}>Attack</SortableHeader>
            <AttackScorePopover />
          </div>
        ),
        cell: ({ row }) => {
          const score = attackScores.get(row.original?.pitcherId);
          return score ? (
            <AttackScoreBadge score={score} />
          ) : (
            <span className="text-muted-foreground">—</span>
          );
        },
        size: 90,
      },
    ],
    [attackScores, SortableHeader, baselineYear]
  );

  const table = useReactTable({
    data: pitchers ?? [],
    columns,
    state: {
      sorting,
      globalFilter,
    },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  if (isLoading) {
    return <FunDataLoader context="pitchers" />;
  }

  return (
    <div className="space-y-4">
      <div className="relative flex-1 max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search pitchers..."
          value={globalFilter}
          onChange={(e) => setGlobalFilter(e.target.value)}
          className="pl-9"
        />
      </div>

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
              {((table.getRowModel()?.rows) ?? []).length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length}
                    className="h-24 text-center text-muted-foreground"
                  >
                    No pitchers match
                  </td>
                </tr>
              ) : (
                (table.getRowModel()?.rows ?? []).map((row) => (
                  <tr
                    key={row.id}
                    className="border-b transition-colors hover:bg-muted/50 cursor-pointer"
                    onClick={() => onRowClick(row.original.pitcherId)}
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

      <p className="text-sm text-muted-foreground">
        Showing {(table.getRowModel()?.rows ?? []).length} of {pitchers.length} pitchers
      </p>
    </div>
  );
}

function AttackScorePopover() {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" className="h-6 w-6">
            <Info className="h-3.5 w-3.5 text-muted-foreground" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top" className="w-72 max-w-[90vw]">
          <div className="space-y-2">
            <h4 className="font-medium">How Attack Score is calculated</h4>
            <p className="text-sm text-muted-foreground">
              Higher = more attackable for HR props. Normalized 0–100 within the slate.
            </p>
            <ul className="text-xs space-y-1 list-disc list-inside">
              <li>HR/9 (35%): More HR/9 → higher</li>
              <li>BB% (20%): More walks → higher</li>
              <li>Hard contact proxy (25%): ISO/SLG/H per 9 → higher</li>
              <li>1−K% (20%): Fewer Ks → higher</li>
              <li>1−GB% (10%): Fewer ground balls → higher</li>
            </ul>
            <p className="text-xs text-muted-foreground pt-1">
              Missing stats are dropped; weights re-normalized.
            </p>
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

function AttackScoreBadge({ score }: { score: AttackScoreBreakdown }) {
  const colorClass =
    score.total >= 70
      ? "text-amber-600 bg-amber-500/10"
      : score.total >= 50
        ? "text-yellow-600 bg-yellow-500/10"
        : "text-muted-foreground";

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <div
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-sm font-medium tabular-nums",
              colorClass
            )}
          >
            <Target className="h-3 w-3" />
            {score.total}
          </div>
        </TooltipTrigger>
        <TooltipContent side="top" className="w-56">
          <div className="space-y-1 text-xs">
            {score.weightsUsed.map((w) => (
              <div key={w}>{w}</div>
            ))}
            {Object.entries(score.components).map(([k, v]) => (
              <div key={k} className="flex justify-between">
                <span className="text-muted-foreground">{k}</span>
                <span className="font-mono">{v}</span>
              </div>
            ))}
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
