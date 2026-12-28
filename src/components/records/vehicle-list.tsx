import { useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { CarIcon, CircleAlertIcon, PlusIcon, TagIcon, UsersIcon } from "lucide-react";

import { RecordLink, orMissing } from "#/components/records/parts.tsx";
import {
  IncompleteBadge,
  HeaderButton,
  ListPage,
  completeness,
} from "#/components/records/record-page.tsx";
import { VehicleDialog } from "#/components/records/vehicle-dialog.tsx";
import { Button } from "#/components/ui/button.tsx";
import { DataTable } from "#/components/ui/data-table.tsx";
import type { Column } from "#/components/ui/data-table.tsx";
import { EmptyState } from "#/components/ui/empty-state.tsx";
import { optionsOf, useList } from "#/components/ui/use-list.ts";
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
    badge: (vehicle) => <IncompleteBadge lacks={vehicleLacks(vehicle)} />,
  },
  {
    id: "engine",
    header: "Motor",
    hideOnPhone: true,
    cell: ({ engine }) => orMissing(engine, "Sin motor"),
  },
  {
    id: "plate",
    header: "Patente",
    cell: ({ licencePlate }) => orMissing(licencePlate, "Sin patente"),
  },
  {
    id: "customer",
    header: "Cliente",
    sortBy: ({ customer }) => customer.name,
    hideOnPhone: true,
    cell: ({ customer }) => customer.name,
  },
];

export function VehicleList() {
  const { data: vehicles } = useSuspenseQuery(vehiclesQuery());
  const navigate = useNavigate();
  const adding = useDialog();
  const list = useList({
    rows: vehicles,
    columns,
    search: {
      label: "Buscar vehículo",
      placeholder: "Buscar por modelo, patente o chasis",
      of: (vehicle) => [
        vehicleName(vehicle),
        vehicle.licencePlate,
        vehicle.vin,
        vehicle.engine,
        vehicle.customer.name,
      ],
    },
    filters: [
      {
        id: "status",
        label: "Estado",
        icon: CircleAlertIcon,
        options: completeness,
        holds: (vehicle, value) => vehicleLacks(vehicle).length > 0 === (value === "incomplete"),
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
    ],
  });
  return (
    <ListPage
      title="Vehículos"
      action={<HeaderButton icon={PlusIcon} label="Nuevo vehículo" onClick={adding.show} />}
    >
      <DataTable
        icon={CarIcon}
        columns={columns}
        {...list}
        empty={
          <EmptyState
            icon={CarIcon}
            title="Sin vehículos"
            description="Todavía no hay vehículos. Empezá creando el primero."
          >
            <Button onClick={adding.show}>
              <PlusIcon aria-hidden /> Nuevo vehículo
            </Button>
          </EmptyState>
        }
      />
      <VehicleDialog
        {...adding.shown}
        onSaved={(id) => void navigate({ to: "/vehiculos/$id", params: { id } })}
      />
    </ListPage>
  );
}
