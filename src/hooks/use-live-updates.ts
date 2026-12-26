import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { inboxKey } from "#/lib/inbox-queries.ts";
import {
  answerMs,
  livePath,
  livePing,
  livePong,
  quietMs,
  reconnectDelayMs,
} from "#/lib/live-updates.ts";

/**
 * Keeps the inbox current (docs/adr/0003-live-updates-by-signal.md): holds a WebSocket to
 * the organization's object, and reads what is on screen again when it says something
 * changed, and when it opens or a hidden tab shows, since signals may have been missed.
 * A connection can die with no "close": one that stops answering is replaced.
 */
export function useLiveUpdates() {
  const queryClient = useQueryClient();

  useEffect(() => {
    let leave = () => {};
    /** The one thing waited for: the opening, the next ping, its answer or the next try. */
    let timer: ReturnType<typeof setTimeout> | undefined;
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

    /** What was being read when the connection was lost may never be answered: asks for it anew. */
    function startOver() {
      const reads = queryClient
        .getQueryCache()
        .findAll({ queryKey: inboxKey, fetchStatus: "fetching" });
      for (const query of reads) {
        void query.cancel({ silent: true });
        query.fetch().catch(() => {}); // The query keeps its error, and the screen shows it.
      }
    }

    function wait(ms: number, then: () => void) {
      clearTimeout(timer);
      timer = setTimeout(then, ms);
    }

    function connect() {
      const url = new URL(livePath, window.location.href);
      url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
      const current = new WebSocket(url);
      const listening = new AbortController();
      const { signal } = listening;

      leave = () => {
        listening.abort();
        current.close();
      };
      // A dead connection's own "close" can come minutes later: it is not waited for, nor heard.
      function lose() {
        leave();
        failures += 1;
        wait(reconnectDelayMs(failures), connect);
      }
      function heard() {
        wait(quietMs, () => {
          current.send(livePing);
          wait(answerMs, lose);
        });
      }

      wait(answerMs, lose);
      current.addEventListener(
        "open",
        () => {
          if (failures > 0) {
            startOver();
          }
          failures = 0;
          heard();
          void refresh();
        },
        { signal },
      );
      current.addEventListener(
        "message",
        ({ data }) => {
          heard();
          if (data !== livePong) {
            void refresh();
          }
        },
        { signal },
      );
      current.addEventListener("close", lose, { signal });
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
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      leave();
    };
  }, [queryClient]);
}
