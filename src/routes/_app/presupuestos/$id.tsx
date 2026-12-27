import { createFileRoute } from "@tanstack/react-router";

import { QuotePage } from "#/components/quotes/quote-page.tsx";
import { vehiclesQuery } from "#/lib/customer-queries.ts";
import { quoteQuery } from "#/lib/quote-queries.ts";

export const Route = createFileRoute("/_app/presupuestos/$id")({
  head: () => ({ meta: [{ title: "Presupuestos · clockwerk" }] }),
  loader: ({ context: { queryClient }, params }) =>
    Promise.all([
      queryClient.ensureQueryData(quoteQuery(params.id)),
      queryClient.ensureQueryData(vehiclesQuery()),
    ]),
  component: OneQuote,
});

function OneQuote() {
  const { id } = Route.useParams();
  // Another one starts anew: what is being written is this one's.
  return <QuotePage key={id} quoteId={id} />;
}
