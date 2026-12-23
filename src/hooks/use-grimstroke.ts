import { createContext, use, useEffect, useState } from "react";

import { errorClass, log } from "#/lib/log.ts";
import { getGrimstroke } from "#/server/grimstroke.functions.ts";

export type Grimstroke = Extract<Awaited<ReturnType<typeof getGrimstroke>>, { ok: true }>;

const recheckMs = 5000;

/**
 * The state of the office computer, from the page's load and then asked again while
 * the page is in view. A check that fails keeps the last answer until the next one.
 */
export function useLiveGrimstroke(loaded: Grimstroke) {
  const [grimstroke, setGrimstroke] = useState(loaded);

  useEffect(() => {
    let stopped = false;
    let next: ReturnType<typeof setTimeout>;
    async function check() {
      if (!document.hidden) {
        const result = await getGrimstroke().catch((error: unknown) => {
          log.warn("grimstroke", "could not check the office computer; retrying", {
            error: errorClass(error),
          });
          return null;
        });
        if (stopped) {
          return;
        }
        if (result?.ok) {
          setGrimstroke(result);
        }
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
