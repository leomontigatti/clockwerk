import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { inboxKey } from "#/lib/inbox-queries.ts";
import { livePath, reconnectDelayMs } from "#/lib/live-updates.ts";

/**
 * Keeps the inbox current (docs/adr/0003-live-updates-by-signal.md): holds a WebSocket to
 * the organization's object, and reads what is on screen again when it says something
 * changed, and when it opens or a hidden tab shows, since signals may have been missed.
 */
export function useLiveUpdates() {
  const queryClient = useQueryClient();

  useEffect(() => {
    let socket: WebSocket;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    let stopped = false;
    let reading = false;
    let changed = false;

    // One reading at a time: a signal that comes during one asks for another after it, so
    // that a burst of them (the phone's past arriving) neither piles up nor starves the screen.
    async function refresh() {
      changed = true;
      if (reading) {
        return;
      }
      reading = true;
      while (changed && !stopped) {
        // A reading still on its way that is the first, or for a screen about to open, is not
        // started over, and may miss the change: once it ends, all is read again.
        const kept = queryClient
          .getQueryCache()
          .findAll({ queryKey: inboxKey, fetchStatus: "fetching" })
          .filter((query) => query.state.data === undefined || !query.isActive());
        changed = kept.length > 0;
        await Promise.allSettled([
          queryClient.invalidateQueries({ queryKey: inboxKey }),
          ...kept.map((query) => query.fetch()),
        ]);
      }
      reading = false;
    }

    function connect() {
      const url = new URL(livePath, window.location.href);
      url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
      socket = new WebSocket(url);
      socket.addEventListener("open", () => {
        failures = 0;
        void refresh();
      });
      socket.addEventListener("message", () => void refresh());
      socket.addEventListener("close", () => {
        if (!stopped) {
          failures += 1;
          retry = setTimeout(connect, reconnectDelayMs(failures));
        }
      });
    }

    function onVisibilityChange() {
      if (!document.hidden) {
        void refresh();
      }
    }

    connect();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      stopped = true;
      clearTimeout(retry);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      socket.close();
    };
  }, [queryClient]);
}
