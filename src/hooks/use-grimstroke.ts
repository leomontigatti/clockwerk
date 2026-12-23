import { createContext, use, useEffect, useState } from "react";

import { errorClass, log } from "#/lib/log.ts";
import { reloadForNewSession } from "#/lib/session-change.ts";
import { getGrimstroke } from "#/server/grimstroke.functions.ts";

type Loaded = Extract<Awaited<ReturnType<typeof getGrimstroke>>, { ok: true }>;

/** What the server last said, with the connection unknown while it cannot be asked. */
export type Grimstroke = Omit<Loaded, "connection"> & {
  connection: Loaded["connection"] | "unknown";
};

const recheckMs = 5000;
const answerMs = 10_000;

/**
 * The state of the office computer, from the page's load and then asked again while
 * the page is in view. A check that fails, or gets no answer in time, leaves the
 * connection unknown until the next one; a refused one means the session ended, and
 * reloads the page.
 */
export function useLiveGrimstroke(loaded: Loaded) {
  const [grimstroke, setGrimstroke] = useState<Grimstroke>(loaded);

  useEffect(() => {
    let stopped = false;
    let next: ReturnType<typeof setTimeout>;
    async function check() {
      if (!document.hidden) {
        const request = new AbortController();
        const deadline = setTimeout(() => request.abort(), answerMs);
        const result = await getGrimstroke({ signal: request.signal }).catch((error: unknown) => {
          log.warn("grimstroke", "could not check the office computer; retrying", {
            error: errorClass(error),
          });
          return null;
        });
        clearTimeout(deadline);
        if (stopped) {
          return;
        }
        if (result && !result.ok) {
          reloadForNewSession();
          return;
        }
        setGrimstroke((last) => result ?? { ...last, connection: "unknown" });
      }
      next = setTimeout(() => void check(), recheckMs);
    }
    next = setTimeout(() => void check(), recheckMs);
    return () => {
      stopped = true;
      clearTimeout(next);
    };
  }, []);

  return grimstroke;
}

/** Filled by the app's layout, so every screen reads the one state it keeps. */
export const GrimstrokeContext = createContext<Grimstroke | null>(null);

export function useGrimstroke() {
  const grimstroke = use(GrimstrokeContext);
  if (!grimstroke) {
    throw new Error("useGrimstroke: outside the app's layout");
  }
  return grimstroke;
}
