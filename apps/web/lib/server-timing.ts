/**
 * Build RFC 7876 Server-Timing header value and optional dev JSON breakdown.
 */

export type TimingSpan = { name: string; dur: number; desc?: string };

export function createTimingCollector() {
  const spans: TimingSpan[] = [];
  const t0 = performance.now();

  return {
    /** Record duration in ms from a start time (e.g. performance.now() before await). */
    span(name: string, startMonotonic: number, desc?: string) {
      spans.push({
        name: sanitizeName(name),
        dur: Math.max(0, Math.round(performance.now() - startMonotonic)),
        desc,
      });
    },
    /** Wall-clock from collector creation (total request handling in route). */
    totalSoFar(): number {
      return Math.round(performance.now() - t0);
    },
    serverTimingHeader(): string {
      if (spans.length === 0) return "";
      return spans
        .map((s) => {
          const base = `${s.name};dur=${s.dur}`;
          return s.desc
            ? `${base};desc="${s.desc.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`
            : base;
        })
        .join(", ");
    },
    toJson(): Record<string, number> {
      const out: Record<string, number> = {};
      for (const s of spans) out[s.name] = s.dur;
      out.totalMs = this.totalSoFar();
      return out;
    },
  };
}

function sanitizeName(name: string): string {
  return name.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
}

export function attachTimingHeaders(
  headers: Headers,
  collector: ReturnType<typeof createTimingCollector>
) {
  const st = collector.serverTimingHeader();
  if (st) headers.set("Server-Timing", st);
}
