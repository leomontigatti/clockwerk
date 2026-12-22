import { createFileRoute } from "@tanstack/react-router";

import { PageHeader } from "#/components/page-header.tsx";
import {
  PrototypeSwitcher,
  VariantA,
  VariantB,
  VariantC,
  prototypeSearch,
} from "#/components/prototype-grimstroke.tsx";
import { useVariantKeys } from "#/hooks/use-prototype-keys.ts";

// PROTOTYPE: see src/components/prototype-grimstroke.tsx.
export const Route = createFileRoute("/_app/whatsapp/")({
  validateSearch: prototypeSearch,
  component: Whatsapp,
});

function Whatsapp() {
  const search = Route.useSearch();
  useVariantKeys(search);
  return (
    <>
      <PageHeader title={search.variant === "C" ? "Conversaciones" : "WhatsApp"} />
      {search.variant === "A" && <VariantA key={search.estado} {...search} />}
      {search.variant === "B" && <VariantB {...search} />}
      {search.variant === "C" && <VariantC />}
      <PrototypeSwitcher {...search} />
    </>
  );
}
