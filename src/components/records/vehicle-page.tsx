import { MissingRecord } from "#/components/ui/page-notice.tsx";
import { useSuspenseQuery } from "@tanstack/react-query";

import { QuotesCard } from "#/components/quotes/quote-table.tsx";
import { NewQuoteButton } from "#/components/quotes/quote-wizard.tsx";
import { RecordLink } from "#/components/records/parts.tsx";
import {
  IncompleteBadge,
  EditButton,
  IncompleteAlert,
  RecordPage,
} from "#/components/records/record-page.tsx";
import { VehicleDialog } from "#/components/records/vehicle-dialog.tsx";
import { Facts } from "#/components/ui/facts.tsx";
import { RecordCard } from "#/components/ui/record-card.tsx";
import { useDialog } from "#/hooks/use-dialog.ts";
import { vehicleQuery } from "#/lib/customer-queries.ts";
import { vehicleLacks, vehicleName } from "#/lib/vehicles.ts";

const list = { label: "Vehículos", to: "/vehiculos" } as const;

export function VehiclePage({ vehicleId }: { vehicleId: string }) {
  const { data } = useSuspenseQuery(vehicleQuery(vehicleId));
  const editing = useDialog();
  if (!data) {
    return <MissingRecord title="No encontramos este vehículo" list={list} />;
  }
  const { vehicle, customer } = data;
  const lacks = vehicleLacks(vehicle);
  return (
    <RecordPage
      title={vehicleName(vehicle)}
      parent={list}
      status={<IncompleteBadge lacks={lacks} />}
      alert={<IncompleteAlert what="Vehículo" lacks={lacks} />}
      actions={<NewQuoteButton from={{ customerId: customer.id, vehicleId }} />}
      side={
        <>
          <RecordCard title="Datos" action={<EditButton onClick={editing.show} />}>
            <Facts
              facts={[
                {
                  label: "Cliente",
                  value: (
                    <RecordLink to="/clientes/$id" params={{ id: customer.id }}>
                      {customer.name}
                    </RecordLink>
                  ),
                },
                { label: "Marca", value: vehicle.brand },
                { label: "Modelo", value: vehicle.model },
                { label: "Año", value: vehicle.year },
                {
                  label: "Motor o versión",
                  value: vehicle.engine,
                },
                {
                  label: "Patente",
                  value: vehicle.licencePlate,
                },
                {
                  label: "VIN o chasis",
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
