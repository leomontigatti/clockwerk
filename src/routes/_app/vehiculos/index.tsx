import { createFileRoute } from "@tanstack/react-router";

import { VehiclesA } from "#/components/prototype/variant-a.tsx";

export const Route = createFileRoute("/_app/vehiculos/")({ component: Screen });

function Screen() {
  return <VehiclesA />;
}
