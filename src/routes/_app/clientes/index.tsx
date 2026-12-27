import { createFileRoute } from "@tanstack/react-router";

import { CustomersA } from "#/components/prototype/variant-a.tsx";

export const Route = createFileRoute("/_app/clientes/")({ component: Screen });

function Screen() {
  return <CustomersA />;
}
