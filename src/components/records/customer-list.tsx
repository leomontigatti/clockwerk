import { useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  CarIcon,
  CircleAlertIcon,
  MessagesSquareIcon,
  PlusIcon,
  ReceiptTextIcon,
  UsersIcon,
} from "lucide-react";

import { CustomerDialog } from "#/components/records/customer-form.tsx";
import { RecordLink, orMissing } from "#/components/records/parts.tsx";
import {
  IncompleteBadge,
  HeaderButton,
  ListPage,
  completeness,
} from "#/components/records/record-page.tsx";
import { Button } from "#/components/ui/button.tsx";
import { DataTable } from "#/components/ui/data-table.tsx";
import type { Column } from "#/components/ui/data-table.tsx";
import { EmptyState } from "#/components/ui/empty-state.tsx";
import { useList } from "#/components/ui/use-list.ts";
import type { Filter } from "#/components/ui/use-list.ts";
import { useDialog } from "#/hooks/use-dialog.ts";
import { formatPhone } from "#/lib/argentine-phone.ts";
import { customersQuery, vehiclesQuery } from "#/lib/customer-queries.ts";
import type { Customer } from "#/lib/customer-queries.ts";
import { customerLacks, ivaConditions, ivaLabels } from "#/lib/customers.ts";
import { vehicleName } from "#/lib/vehicles.ts";

/** A customer, with their vehicles by name. */
type Row = Omit<Customer, "vehicles"> & { vehicles: string[] };

const columns: Column<Row>[] = [
  {
    id: "name",
    header: "Nombre",
    sortBy: ({ name }) => name,
    cell: ({ id, name }) => (
      <RecordLink to="/clientes/$id" params={{ id }}>
        {name}
      </RecordLink>
    ),
    badge: (customer) => <IncompleteBadge lacks={customerLacks(customer)} />,
  },
  {
    id: "phone",
    header: "Teléfono",
    cell: ({ phone }) => orMissing(phone && formatPhone(phone), "Sin teléfono"),
  },
  {
    id: "taxId",
    header: "CUIT o DNI",
    hideOnPhone: true,
    cell: ({ taxId }) => orMissing(taxId, "Sin CUIT o DNI"),
  },
  {
    id: "vehicles",
    header: "Vehículos",
    hideOnPhone: true,
    cell: ({ vehicles }) => orMissing(vehicles.join(", ") || null, "Sin vehículos"),
  },
];

const filters: Filter<Row>[] = [
  {
    id: "status",
    label: "Estado",
    icon: CircleAlertIcon,
    options: completeness,
    holds: (customer, value) => customerLacks(customer).length > 0 === (value === "incomplete"),
  },
  {
    id: "vehicle",
    label: "Vehículo",
    icon: CarIcon,
    options: [
      { value: "with", label: "Con vehículo" },
      { value: "without", label: "Sin vehículo" },
    ],
    holds: ({ vehicles }, value) => vehicles.length > 0 === (value === "with"),
  },
  {
    id: "conversation",
    label: "Conversación",
    icon: MessagesSquareIcon,
    options: [
      { value: "with", label: "Con conversación" },
      { value: "without", label: "Sin conversación" },
    ],
    holds: ({ conversations }, value) => conversations > 0 === (value === "with"),
  },
  {
    id: "iva",
    label: "Condición de IVA",
    icon: ReceiptTextIcon,
    options: ivaConditions.map((value) => ({ value, label: ivaLabels[value] })),
    holds: ({ ivaCondition }, value) => ivaCondition === value,
  },
];

export function CustomerList() {
  const { data: customers } = useSuspenseQuery(customersQuery());
  const { data: vehicles } = useSuspenseQuery(vehiclesQuery());
  const navigate = useNavigate();
  const adding = useDialog();
  const list = useList({
    rows: customers.map((customer) => ({
      ...customer,
      vehicles: vehicles.filter((one) => one.customer.id === customer.id).map(vehicleName),
    })),
    columns,
    filters,
    search: {
      label: "Buscar cliente",
      placeholder: "Buscar por nombre, teléfono o CUIT",
      of: ({ name, legalName, phone, taxId }) => [name, legalName, phone, taxId],
    },
  });
  return (
    <ListPage
      title="Clientes"
      action={<HeaderButton icon={PlusIcon} label="Nuevo cliente" onClick={adding.show} />}
    >
      <DataTable
        icon={UsersIcon}
        columns={columns}
        {...list}
        empty={
          <EmptyState
            icon={UsersIcon}
            title="Sin clientes"
            description="Todavía no hay clientes. Empezá creando el primero."
          >
            <Button onClick={adding.show}>
              <PlusIcon aria-hidden /> Nuevo cliente
            </Button>
          </EmptyState>
        }
      />
      <CustomerDialog
        {...adding.shown}
        onSaved={(id) => void navigate({ to: "/clientes/$id", params: { id } })}
      />
    </ListPage>
  );
}
