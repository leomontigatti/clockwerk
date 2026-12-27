import { CarIcon } from "lucide-react";

import { RecordLink } from "#/components/records/parts.tsx";
import { LinkedItem } from "#/components/records/record-page.tsx";
import { ItemGroup } from "#/components/ui/item.tsx";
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
  <ItemGroup>
    {props.vehicles.map((vehicle) => (
      <LinkedItem
        key={vehicle.id}
        icon={CarIcon}
        link={
          <RecordLink to="/vehiculos/$id" params={{ id: vehicle.id }}>
            {vehicleName(vehicle)}
          </RecordLink>
        }
        note={vehicle.licencePlate}
      />
    ))}
  </ItemGroup>
);
