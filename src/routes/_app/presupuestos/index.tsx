import { createFileRoute } from "@tanstack/react-router";

import { useVariant } from "#/components/prototype/switcher.tsx";
import { QuotesA } from "#/components/prototype/variant-a.tsx";
import { QuotesB } from "#/components/prototype/variant-b.tsx";
import { QuotesC } from "#/components/prototype/variant-c.tsx";

export const Route = createFileRoute("/_app/presupuestos/")({ component: Screen });

function Screen() {
  const variant = useVariant();
  if (variant === "B") {
    return <QuotesB />;
  }
  if (variant === "C") {
    return <QuotesC />;
  }
  return <QuotesA />;
}
