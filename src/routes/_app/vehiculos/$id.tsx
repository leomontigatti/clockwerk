import { createFileRoute } from "@tanstack/react-router";

import { VehicleA } from "#/components/prototype/variant-a.tsx";

export const Route = createFileRoute("/_app/vehiculos/$id")({ component: Screen });

function Screen() {
  const { id } = Route.useParams();
  return <VehicleA id={id} />;
}
