import { useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { CarIcon, CircleAlertIcon, PlusIcon, TagIcon, UsersIcon } from "lucide-react";

import { DataTable } from "#/components/records/data-table.tsx";
import type { Column } from "#/components/records/data-table.tsx";
import { RecordLink, orMissing } from "#/components/records/parts.tsx";
import {
  CompletenessBadge,
  HeaderButton,
  ListPage,
  completeness,
} from "#/components/records/record-page.tsx";
import { VehicleDialog } from "#/components/records/vehicle-dialog.tsx";
import { useDialog } from "#/hooks/use-dialog.ts";
import { vehiclesQuery } from "#/lib/customer-queries.ts";
import type { Vehicle } from "#/lib/customer-queries.ts";
import { vehicleLacks, vehicleName } from "#/lib/vehicles.ts";

const columns: Column<Vehicle>[] = [
  {
    id: "name",
    header: "Vehículo",
    sortBy: vehicleName,
    cell: (vehicle) => (
      <RecordLink to="/vehiculos/$id" params={{ id: vehicle.id }}>
        {vehicleName(vehicle)}
      </RecordLink>
    ),
  },
  { id: "engine", header: "Motor", cell: ({ engine }) => orMissing(engine, "Sin motor") },
  {
    id: "plate",
    header: "Patente",
    cell: ({ licencePlate }) => orMissing(licencePlate, "Sin patente"),
  },
  { id: "customer", header: "Cliente", cell: ({ customer }) => customer.name },
  {
    id: "status",
    header: "Estado",
    sortBy: (vehicle) => (vehicleLacks(vehicle).length > 0 ? 0 : 1),
    cell: (vehicle) => <CompletenessBadge lacks={vehicleLacks(vehicle)} />,
  },
];

/** Each value once, in order, as a filter's options. */
const optionsOf = (options: { value: string; label: string }[]) =>
  [...new Map(options.map((option) => [option.value, option])).values()].toSorted((one, other) =>
    one.label.localeCompare(other.label, "es"),
  );

export function VehicleList() {
  const { data: vehicles } = useSuspenseQuery(vehiclesQuery());
  const navigate = useNavigate();
  const adding = useDialog();
  return (
    <ListPage
      title="Vehículos"
      action={<HeaderButton icon={PlusIcon} label="Nuevo vehículo" onClick={adding.show} />}
    >
      <DataTable
        icon={CarIcon}
        rows={vehicles}
        columns={columns}
        search={{
          label: "Buscar vehículo",
          placeholder: "Modelo, patente o chasis",
          of: (vehicle) => ({
            texts: [
              vehicleName(vehicle),
              vehicle.licencePlate,
              vehicle.vin,
              vehicle.engine,
              vehicle.customer.name,
            ],
            numbers: [],
          }),
        }}
        filters={[
          {
            id: "status",
            label: "Estado",
            icon: CircleAlertIcon,
            options: completeness,
            holds: (vehicle, value) =>
              vehicleLacks(vehicle).length > 0 === (value === "incomplete"),
          },
          {
            id: "brand",
            label: "Marca",
            icon: TagIcon,
            options: optionsOf(vehicles.map(({ brand }) => ({ value: brand, label: brand }))),
            holds: ({ brand }, value) => brand === value,
          },
          {
            id: "customer",
            label: "Cliente",
            icon: UsersIcon,
            options: optionsOf(
              vehicles.map(({ customer }) => ({ value: customer.id, label: customer.name })),
            ),
            holds: ({ customer }, value) => customer.id === value,
          },
        ]}
        empty={{
          title: "Todavía no hay vehículos",
          description: "Creá el primero: te vamos a preguntar de qué cliente es.",
        }}
      />
      <VehicleDialog
        {...adding.shown}
        onSaved={(id) => void navigate({ to: "/vehiculos/$id", params: { id } })}
      />
    </ListPage>
  );
}
