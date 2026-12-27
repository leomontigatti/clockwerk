import { useSuspenseQuery } from "@tanstack/react-query";
import {
  CalendarIcon,
  CarIcon,
  FingerprintIcon,
  GaugeIcon,
  RectangleEllipsisIcon,
  TagIcon,
  UsersIcon,
} from "lucide-react";

import { QuotesCard } from "#/components/quotes/quote-table.tsx";
import { NewQuoteButton } from "#/components/quotes/quote-wizard.tsx";
import { RecordLink } from "#/components/records/parts.tsx";
import {
  CompletenessBadge,
  EditButton,
  Facts,
  IncompleteAlert,
  MissingRecord,
  RecordCard,
  RecordPage,
} from "#/components/records/record-page.tsx";
import { VehicleDialog } from "#/components/records/vehicle-dialog.tsx";
import { useDialog } from "#/hooks/use-dialog.ts";
import { vehicleQuery } from "#/lib/customer-queries.ts";
import { vehicleLacks, vehicleName } from "#/lib/vehicles.ts";

export function VehiclePage({ vehicleId }: { vehicleId: string }) {
  const { data } = useSuspenseQuery(vehicleQuery(vehicleId));
  const editing = useDialog();
  if (!data) {
    return <MissingRecord title="Vehículos">No encontramos este vehículo.</MissingRecord>;
  }
  const { vehicle, customer } = data;
  const lacks = vehicleLacks(vehicle);
  return (
    <RecordPage
      title={vehicleName(vehicle)}
      parent={{ label: "Vehículos", to: "/vehiculos" }}
      status={lacks.length > 0 && <CompletenessBadge lacks={lacks} />}
      alert={<IncompleteAlert what="Vehículo" lacks={lacks} />}
      actions={<NewQuoteButton from={{ customerId: customer.id, vehicleId }} />}
      side={
        <>
          <RecordCard title="Datos" action={<EditButton onClick={editing.show} />}>
            <Facts
              facts={[
                {
                  icon: UsersIcon,
                  label: "Cliente",
                  value: (
                    <RecordLink to="/clientes/$id" params={{ id: customer.id }}>
                      {customer.name}
                    </RecordLink>
                  ),
                },
                { icon: TagIcon, label: "Marca", value: vehicle.brand },
                { icon: CarIcon, label: "Modelo", value: vehicle.model },
                { icon: CalendarIcon, label: "Año", missing: "Sin año", value: vehicle.year },
                {
                  icon: GaugeIcon,
                  label: "Motor o versión",
                  missing: "Sin motor",
                  value: vehicle.engine,
                },
                {
                  icon: RectangleEllipsisIcon,
                  label: "Patente",
                  missing: "Sin patente",
                  value: vehicle.licencePlate,
                },
                {
                  icon: FingerprintIcon,
                  label: "VIN o chasis",
                  missing: "Sin VIN o chasis",
                  value: vehicle.vin,
                },
              ]}
            />
          </RecordCard>
          <VehicleDialog start={vehicle} {...editing.shown} />
        </>
      }
    >
      <QuotesCard vehicleId={vehicleId} />
    </RecordPage>
  );
}
