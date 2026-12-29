import { createFileRoute } from "@tanstack/react-router";

import { CustomerPage } from "#/components/records/customer-page.tsx";
import { customerQuery } from "#/lib/customer-queries.ts";

export const Route = createFileRoute("/_app/clientes/$id")({
  head: () => ({ meta: [{ title: "Clientes · clockwerk" }] }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(customerQuery(params.id)),
  component: OneCustomer,
});

function OneCustomer() {
  const { id } = Route.useParams();
  // Another one starts anew, with no dialog left open.
  return <CustomerPage key={id} customerId={id} />;
}
