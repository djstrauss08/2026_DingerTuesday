"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, ReactNode } from "react";
import { DateProvider } from "./date-context";
import { SlateSelectionSync } from "./slate-selection-sync";

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <DateProvider>
        <SlateSelectionSync />
        {children}
      </DateProvider>
    </QueryClientProvider>
  );
}
