import { createFileRoute } from "@tanstack/react-router";

import { useVariant } from "#/components/prototype/switcher.tsx";
import { CustomerA } from "#/components/prototype/variant-a.tsx";
import { CustomersB } from "#/components/prototype/variant-b.tsx";
import { CustomerC } from "#/components/prototype/variant-c.tsx";

export const Route = createFileRoute("/_app/clientes/$id")({ component: Screen });

function Screen() {
  const variant = useVariant();
  const { id } = Route.useParams();
  if (variant === "B") {
    return <CustomersB id={id} />;
  }
  if (variant === "C") {
    return <CustomerC id={id} />;
  }
  return <CustomerA id={id} />;
}
