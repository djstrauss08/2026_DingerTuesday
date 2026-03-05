"use client";

import { Zap } from "lucide-react";

export function ComingSoon() {
  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background">
      <div className="mx-auto max-w-xl px-6 text-center">
        <div className="mb-6 inline-flex items-center justify-center rounded-full bg-primary/10 p-4">
          <Zap className="h-12 w-12 text-primary" strokeWidth={1.5} />
        </div>
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl md:text-6xl">
          Coming Soon
        </h1>
        <p className="mt-4 text-lg text-muted-foreground sm:text-xl">
          Dinger Tuesday — MLB HR prop handicapping
        </p>
        <p className="mt-2 text-sm text-muted-foreground/80">
          Data-driven home run prop analysis is on the way.
        </p>
        <div className="mt-10 h-px w-24 mx-auto bg-border" />
        <p className="mt-6 text-xs text-muted-foreground">
          Check back soon for updates.
        </p>
      </div>
    </div>
  );
}
