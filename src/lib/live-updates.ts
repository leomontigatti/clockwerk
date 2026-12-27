/** The Worker's path for the live channel's WebSocket (docs/adr/0003-live-updates-by-signal.md). */
export const livePath = "/api/en-vivo";

/**
 * What a browser says to learn whether its connection is alive. It is grimstroke's ping: the
 * object's one automatic answer (`src/organization/grimstroke.ts`) serves every socket, asleep.
 */
export const livePing = "ping";
export const livePong = "pong";

/**
 * A connection quiet for `quietMs` is asked whether it is alive, and one that says nothing for
 * `answerMs` more is lost: the browser notices within 40 seconds, soon enough to answer a
 * customer, and tries to connect a second later. Asking every 30 seconds, as grimstroke does,
 * also keeps proxies from closing it.
 */
export const quietMs = 30_000;
export const answerMs = 10_000;

const firstRetryMs = 1000;
const longestRetryMs = 30_000;

/** How long to wait before the next try to connect, after `failures` in a row: doubling, capped. */
export function reconnectDelayMs(failures: number) {
  return Math.min(longestRetryMs, firstRetryMs * 2 ** Math.max(0, failures - 1));
}

/** What every live query's key starts with: a signal reads again those on screen (`useLiveUpdates`). */
export const liveKey = ["live"];
