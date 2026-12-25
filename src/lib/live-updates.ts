/** The Worker's path for the live channel's WebSocket (docs/adr/0003-live-updates-by-signal.md). */
export const livePath = "/api/en-vivo";

const firstRetryMs = 1000;
const longestRetryMs = 30_000;

/** How long to wait before the next try to connect, after `failures` in a row: doubling, capped. */
export function reconnectDelayMs(failures: number) {
  return Math.min(longestRetryMs, firstRetryMs * 2 ** Math.max(0, failures - 1));
}
