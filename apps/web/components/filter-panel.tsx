"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ChevronDown, RotateCcw, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import type { HitterFilters, FilterPreset } from "@/lib/analytics";
import { FILTER_PRESETS } from "@/lib/analytics";

type FilterPanelProps = {
  filters: HitterFilters;
  onFiltersChange: (filters: HitterFilters) => void;
  activePreset: string | null;
  onPresetSelect: (presetId: string | null) => void;
  hitterCount: number;
  filteredCount: number;
};

export function FilterPanel({
  filters,
  onFiltersChange,
  activePreset,
  onPresetSelect,
  hitterCount,
  filteredCount,
}: FilterPanelProps) {
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);

  const updateFilter = <K extends keyof HitterFilters>(
    key: K,
    value: HitterFilters[K]
  ) => {
    onPresetSelect(null);
    onFiltersChange({ ...filters, [key]: value });
  };

  const resetFilters = () => {
    onPresetSelect(null);
    onFiltersChange({});
  };

  const hasActiveFilters = Object.keys(filters).length > 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {FILTER_PRESETS.map((preset) => (
          <PresetButton
            key={preset.id}
            preset={preset}
            isActive={activePreset === preset.id}
            onClick={() => {
              if (activePreset === preset.id) {
                onPresetSelect(null);
                onFiltersChange({});
              } else {
                onPresetSelect(preset.id);
                onFiltersChange(preset.filters);
              }
            }}
          />
        ))}
      </div>

      <Collapsible open={isAdvancedOpen} onOpenChange={setIsAdvancedOpen}>
        <div className="flex items-center justify-between">
          <CollapsibleTrigger asChild>
            <Button variant="ghost" size="sm" className="gap-1 -ml-2">
              <ChevronDown
                className={cn(
                  "h-4 w-4 transition-transform",
                  isAdvancedOpen && "rotate-180"
                )}
              />
              Advanced Filters
            </Button>
          </CollapsibleTrigger>
          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={resetFilters}
              className="text-muted-foreground"
            >
              <RotateCcw className="h-3 w-3 mr-1" />
              Reset
            </Button>
          )}
        </div>

        <CollapsibleContent className="pt-4">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-3">
              <Label className="text-sm font-medium">ISO Range</Label>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground w-10">
                  {(filters.minIso ?? 0).toFixed(3)}
                </span>
                <Slider
                  value={[filters.minIso ?? 0, filters.maxIso ?? 0.4]}
                  min={0}
                  max={0.4}
                  step={0.01}
                  onValueChange={([min, max]) => {
                    onPresetSelect(null);
                    onFiltersChange({
                      ...filters,
                      minIso: min > 0 ? min : undefined,
                      maxIso: max < 0.4 ? max : undefined,
                    });
                  }}
                  className="flex-1"
                />
                <span className="text-xs text-muted-foreground w-10 text-right">
                  {(filters.maxIso ?? 0.4).toFixed(3)}
                </span>
              </div>
            </div>

            <div className="space-y-3">
              <Label className="text-sm font-medium">Min Season HR</Label>
              <Slider
                value={[filters.minHr ?? 0]}
                min={0}
                max={40}
                step={1}
                onValueChange={([value]) => {
                  updateFilter("minHr", value > 0 ? value : undefined);
                }}
              />
              <span className="text-xs text-muted-foreground">
                {filters.minHr ?? 0}+ HR
              </span>
            </div>

            <div className="space-y-3">
              <Label className="text-sm font-medium">Park Factor</Label>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground w-8">
                  {(filters.minParkFactor ?? 0.8).toFixed(2)}
                </span>
                <Slider
                  value={[
                    filters.minParkFactor ?? 0.8,
                    filters.maxParkFactor ?? 1.3,
                  ]}
                  min={0.8}
                  max={1.3}
                  step={0.01}
                  onValueChange={([min, max]) => {
                    onPresetSelect(null);
                    onFiltersChange({
                      ...filters,
                      minParkFactor: min > 0.8 ? min : undefined,
                      maxParkFactor: max < 1.3 ? max : undefined,
                    });
                  }}
                  className="flex-1"
                />
                <span className="text-xs text-muted-foreground w-8 text-right">
                  {(filters.maxParkFactor ?? 1.3).toFixed(2)}
                </span>
              </div>
            </div>

            <div className="space-y-3">
              <Label className="text-sm font-medium">Pitcher Throws</Label>
              <Select
                value={filters.pitcherThrows ?? "any"}
                onValueChange={(value) =>
                  updateFilter(
                    "pitcherThrows",
                    value === "any" ? undefined : (value as "L" | "R")
                  )
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Any" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">Any</SelectItem>
                  <SelectItem value="L">Left-handed</SelectItem>
                  <SelectItem value="R">Right-handed</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-3">
              <Label className="text-sm font-medium">Batter Handedness</Label>
              <Select
                value={filters.bats ?? "any"}
                onValueChange={(value) =>
                  updateFilter(
                    "bats",
                    value === "any" ? undefined : (value as "L" | "R" | "S")
                  )
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Any" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">Any</SelectItem>
                  <SelectItem value="L">Left</SelectItem>
                  <SelectItem value="R">Right</SelectItem>
                  <SelectItem value="S">Switch</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-3">
              <Label className="text-sm font-medium">Min L14 HR</Label>
              <Slider
                value={[filters.minRecentHr ?? 0]}
                min={0}
                max={6}
                step={1}
                onValueChange={([value]) => {
                  updateFilter("minRecentHr", value > 0 ? value : undefined);
                }}
              />
              <span className="text-xs text-muted-foreground">
                {filters.minRecentHr ?? 0}+ recent HR
              </span>
            </div>

            <div className="space-y-4 sm:col-span-2 lg:col-span-3">
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={filters.hasOdds ?? false}
                    onCheckedChange={(checked) =>
                      updateFilter("hasOdds", checked ? true : undefined)
                    }
                  />
                  Has odds available
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={filters.favorableMatchup ?? false}
                    onCheckedChange={(checked) =>
                      updateFilter("favorableMatchup", checked ? true : undefined)
                    }
                  />
                  Favorable handedness matchup
                </label>
              </div>
            </div>
          </div>
        </CollapsibleContent>
      </Collapsible>

      <div className="flex items-center justify-between text-sm text-muted-foreground border-t pt-3">
        <span>
          Showing <span className="font-medium text-foreground">{filteredCount}</span> of{" "}
          {hitterCount} hitters
        </span>
        {activePreset && (
          <Badge variant="secondary" className="gap-1">
            <Sparkles className="h-3 w-3" />
            {FILTER_PRESETS.find((p) => p.id === activePreset)?.name}
          </Badge>
        )}
      </div>
    </div>
  );
}

function PresetButton({
  preset,
  isActive,
  onClick,
}: {
  preset: FilterPreset;
  isActive: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant={isActive ? "default" : "outline"}
      size="sm"
      onClick={onClick}
      className={cn(
        "gap-1.5 transition-all",
        isActive && "ring-2 ring-primary ring-offset-2"
      )}
    >
      <span>{preset.icon}</span>
      <span className="hidden sm:inline">{preset.name}</span>
    </Button>
  );
}
