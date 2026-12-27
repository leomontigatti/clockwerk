import { createFileRoute } from "@tanstack/react-router";

import { QuotesA } from "#/components/prototype/variant-a.tsx";

export const Route = createFileRoute("/_app/presupuestos/")({ component: Screen });

function Screen() {
  return <QuotesA />;
}
