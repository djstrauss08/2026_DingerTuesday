/**
 * MLB schedule dates follow US/Eastern for “today’s slate”, not the server’s TZ.
 */
export function mlbCalendarDateEastern(at: Date = new Date()): string {
  return at.toLocaleDateString("en-CA", { timeZone: "America/New_York" });
}
