import { createFileRoute } from "@tanstack/react-router";

import { QuoteList } from "#/components/quotes/quote-list.tsx";
import { quotesQuery } from "#/lib/quote-queries.ts";

export const Route = createFileRoute("/_app/presupuestos/")({
  head: () => ({ meta: [{ title: "Presupuestos · clockwerk" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(quotesQuery()),
  component: QuoteList,
});
