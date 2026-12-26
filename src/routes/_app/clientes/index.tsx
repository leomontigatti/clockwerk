import { createFileRoute } from "@tanstack/react-router";

import { useVariant } from "#/components/prototype/switcher.tsx";
import { CustomersA } from "#/components/prototype/variant-a.tsx";
import { CustomersB } from "#/components/prototype/variant-b.tsx";
import { DirectoryC } from "#/components/prototype/variant-c.tsx";

export const Route = createFileRoute("/_app/clientes/")({ component: Screen });

function Screen() {
  const variant = useVariant();
  if (variant === "B") {
    return <CustomersB />;
  }
  if (variant === "C") {
    return <DirectoryC />;
  }
  return <CustomersA />;
}
