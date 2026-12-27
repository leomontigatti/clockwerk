import { createFileRoute } from "@tanstack/react-router";

import { CustomerA } from "#/components/prototype/variant-a.tsx";

export const Route = createFileRoute("/_app/clientes/$id")({ component: Screen });

function Screen() {
  const { id } = Route.useParams();
  return <CustomerA id={id} />;
}
