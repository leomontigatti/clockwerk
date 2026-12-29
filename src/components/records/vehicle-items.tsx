import { Link } from "@tanstack/react-router";
import { CarIcon } from "lucide-react";

import { RecordRow, RecordRows } from "#/components/ui/record-row.tsx";
import { vehicleName } from "#/lib/vehicles.ts";

/** A customer's vehicles, each opening its page. */
export const VehicleItems = (props: {
  vehicles: {
    id: string;
    brand: string;
    model: string;
    year: number | null;
    licencePlate: string | null;
  }[];
}) => (
  <RecordRows>
    {props.vehicles.map((vehicle) => (
      <RecordRow
        key={vehicle.id}
        icon={CarIcon}
        link={<Link to="/vehiculos/$id" params={{ id: vehicle.id }} />}
        title={vehicleName(vehicle)}
        description={vehicle.licencePlate}
      />
    ))}
  </RecordRows>
);
