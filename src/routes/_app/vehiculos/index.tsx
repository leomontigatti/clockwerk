import { createFileRoute } from "@tanstack/react-router";

import { VehicleList } from "#/components/records/vehicle-list.tsx";
import { vehiclesQuery } from "#/lib/customer-queries.ts";

export const Route = createFileRoute("/_app/vehiculos/")({
  head: () => ({ meta: [{ title: "Vehículos · clockwerk" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(vehiclesQuery()),
  component: VehicleList,
});
