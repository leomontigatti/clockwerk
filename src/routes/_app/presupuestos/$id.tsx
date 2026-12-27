import { createFileRoute } from "@tanstack/react-router";

import { QuoteA } from "#/components/prototype/variant-a.tsx";

export const Route = createFileRoute("/_app/presupuestos/$id")({ component: Screen });

function Screen() {
  const { id } = Route.useParams();
  return <QuoteA id={id} />;
}
