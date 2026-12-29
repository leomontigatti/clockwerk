import { createFileRoute } from "@tanstack/react-router";

import { VehiclePage } from "#/components/records/vehicle-page.tsx";
import { vehicleQuery } from "#/lib/customer-queries.ts";

export const Route = createFileRoute("/_app/vehiculos/$id")({
  head: () => ({ meta: [{ title: "Vehículos · clockwerk" }] }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(vehicleQuery(params.id)),
  component: OneVehicle,
});

function OneVehicle() {
  const { id } = Route.useParams();
  // Another one starts anew, with no dialog left open.
  return <VehiclePage key={id} vehicleId={id} />;
}
