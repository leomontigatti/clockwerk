import { createFileRoute } from "@tanstack/react-router";

import { useVariant } from "#/components/prototype/switcher.tsx";
import { QuoteA } from "#/components/prototype/variant-a.tsx";
import { QuotesB } from "#/components/prototype/variant-b.tsx";
import { QuotesC } from "#/components/prototype/variant-c.tsx";

export const Route = createFileRoute("/_app/presupuestos/$id")({ component: Screen });

function Screen() {
  const variant = useVariant();
  const { id } = Route.useParams();
  if (variant === "B") {
    return <QuotesB id={id} />;
  }
  if (variant === "C") {
    return <QuotesC id={id} />;
  }
  return <QuoteA id={id} />;
}
