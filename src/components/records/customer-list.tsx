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
import { DataTable } from "#/components/records/data-table.tsx";
import type { Column, Filter } from "#/components/records/data-table.tsx";
import { RecordLink, orMissing } from "#/components/records/parts.tsx";
import {
  CompletenessBadge,
  HeaderButton,
  ListPage,
  completeness,
} from "#/components/records/record-page.tsx";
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
  },
  {
    id: "phone",
    header: "Teléfono",
    cell: ({ phone }) => orMissing(phone && formatPhone(phone), "Sin teléfono"),
  },
  { id: "taxId", header: "CUIT o DNI", cell: ({ taxId }) => orMissing(taxId, "Sin CUIT o DNI") },
  {
    id: "vehicles",
    header: "Vehículos",
    cell: ({ vehicles }) => orMissing(vehicles.join(", ") || null, "Sin vehículos"),
  },
  {
    id: "status",
    header: "Estado",
    sortBy: (customer) => (customerLacks(customer).length > 0 ? 0 : 1),
    cell: (customer) => <CompletenessBadge lacks={customerLacks(customer)} />,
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
  return (
    <ListPage
      title="Clientes"
      action={<HeaderButton icon={PlusIcon} label="Nuevo cliente" onClick={adding.show} />}
    >
      <DataTable
        icon={UsersIcon}
        rows={customers.map((customer) => ({
          ...customer,
          vehicles: vehicles.filter((one) => one.customer.id === customer.id).map(vehicleName),
        }))}
        columns={columns}
        search={{
          label: "Buscar cliente",
          placeholder: "Nombre, teléfono o CUIT",
          of: ({ name, legalName, phone, taxId }) => ({
            texts: [name, legalName],
            numbers: [phone, taxId],
          }),
        }}
        filters={filters}
        empty={{
          title: "Todavía no hay clientes",
          description: "Creá el primero, o vinculá uno desde una conversación.",
        }}
      />
      <CustomerDialog
        {...adding.shown}
        onSaved={(id) => void navigate({ to: "/clientes/$id", params: { id } })}
      />
    </ListPage>
  );
}
