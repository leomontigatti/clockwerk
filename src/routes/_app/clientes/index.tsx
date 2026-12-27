import { createFileRoute } from "@tanstack/react-router";

import { CustomerList } from "#/components/records/customer-list.tsx";
import { customersQuery, vehiclesQuery } from "#/lib/customer-queries.ts";

export const Route = createFileRoute("/_app/clientes/")({
  head: () => ({ meta: [{ title: "Clientes · clockwerk" }] }),
  loader: ({ context: { queryClient } }) =>
    Promise.all([
      queryClient.ensureQueryData(customersQuery()),
      queryClient.ensureQueryData(vehiclesQuery()),
    ]),
  component: CustomerList,
});
