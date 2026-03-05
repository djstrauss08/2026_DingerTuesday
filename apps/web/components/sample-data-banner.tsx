"use client";

import { useQuery } from "@tanstack/react-query";
import { Beaker } from "lucide-react";

async function fetchHealth(): Promise<{ services?: { statsService?: { useSampleData?: boolean } } }> {
  const res = await fetch("/api/health");
  if (!res.ok) throw new Error("Health check failed");
  return res.json();
}

export function SampleDataBanner() {
  const { data } = useQuery({
    queryKey: ["health"],
    queryFn: fetchHealth,
    staleTime: 60 * 1000, // 1 minute
  });

  const useSampleData = data?.services?.statsService?.useSampleData === true;

  if (!useSampleData) return null;

  return (
    <div className="flex items-center gap-3 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm text-amber-800 dark:bg-amber-500/20 dark:text-amber-200">
      <Beaker className="h-4 w-4 shrink-0" />
      <p>
        <strong>Sample data mode:</strong> You are viewing demo data, not live MLB data.
        Set <code className="mx-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-xs">USE_SAMPLE_DATA=true</code> in
        the stats service to enable. Real data will not be cached when using sample mode.
      </p>
    </div>
  );
}
