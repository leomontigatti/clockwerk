import { useQuery } from "@tanstack/react-query";

import { RecordCombobox } from "#/components/records/record-combobox.tsx";
import { customersQuery } from "#/lib/customer-queries.ts";

/** Finds a customer, or starts a new one. */
export function CustomerCombobox(props: {
  value: string | null;
  onPick: (customerId: string | null) => void;
  onCreate: () => void;
  problem?: string | null;
  autoFocus?: boolean;
  optional?: boolean;
  hint?: string;
}) {
  const { data, isError } = useQuery(customersQuery());
  return (
    <RecordCombobox
      {...props}
      label="Cliente"
      placeholder="Buscar por nombre o teléfono"
      none="Ningún cliente coincide con la búsqueda."
      records={data?.map(({ id, name, phone }) => ({ id, name, note: phone }))}
      isError={isError}
    />
  );
}
