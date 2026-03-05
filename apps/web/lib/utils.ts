import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatOdds(american: number): string {
  if (american >= 0) {
    return `+${american}`;
  }
  return american.toString();
}

export function americanToImplied(american: number): number {
  if (american > 0) {
    return 100 / (american + 100);
  }
  return Math.abs(american) / (Math.abs(american) + 100);
}

export function formatPercentage(decimal: number, decimals: number = 1): string {
  return (decimal * 100).toFixed(decimals) + "%";
}

export function formatStat(value: number | null | undefined, decimals: number = 3): string {
  if (value === null || value === undefined) {
    return "-";
  }
  return value.toFixed(decimals);
}

export function formatTimeAgo(timestamp: string | null | undefined): string {
  if (!timestamp) return "-";
  
  const now = new Date();
  const then = new Date(timestamp);
  const diffMs = now.getTime() - then.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  
  return `${Math.floor(diffHours / 24)}d ago`;
}

export function formatGameTime(isoString: string): string {
  try {
    const date = new Date(isoString);
    return date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return "-";
  }
}
