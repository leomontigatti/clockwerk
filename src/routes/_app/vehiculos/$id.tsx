import { createFileRoute } from "@tanstack/react-router";

import { useVariant } from "#/components/prototype/switcher.tsx";
import { VehicleA } from "#/components/prototype/variant-a.tsx";
import { CustomersB } from "#/components/prototype/variant-b.tsx";
import { DirectoryC } from "#/components/prototype/variant-c.tsx";

export const Route = createFileRoute("/_app/vehiculos/$id")({ component: Screen });

function Screen() {
  const variant = useVariant();
  const { id } = Route.useParams();
  if (variant === "B") {
    return <CustomersB />;
  }
  if (variant === "C") {
    return <DirectoryC />;
  }
  return <VehicleA id={id} />;
}
