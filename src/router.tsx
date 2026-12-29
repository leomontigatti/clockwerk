import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import type { RouterHistory } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";

import { FailedPage } from "#/components/ui/page-notice.tsx";

import { routeTree } from "./routeTree.gen.ts";

/** The app's router; a test gives it the `history` of the page it opens. */
export function getRouter(history?: RouterHistory) {
  // The live channel says when an answer is old (`useLiveUpdates`): until then it is good.
  const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  const router = createRouter({
    routeTree,
    history,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
    defaultErrorComponent: FailedPage,
  });
  setupRouterSsrQueryIntegration({ router, queryClient });
  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
