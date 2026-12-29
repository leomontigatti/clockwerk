import { createFileRoute, notFound } from "@tanstack/react-router";

import { MissingPage } from "#/components/ui/page-notice.tsx";

/** Any address that is no page's, so that it says so inside the app's frame. */
export const Route = createFileRoute("/_app/$")({
  loader: () => {
    throw notFound();
  },
  notFoundComponent: MissingPage,
});
