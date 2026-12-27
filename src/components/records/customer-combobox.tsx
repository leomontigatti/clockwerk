import { useQuery } from "@tanstack/react-query";

import { RecordCombobox } from "#/components/records/record-combobox.tsx";
import { Button } from "#/components/ui/button.tsx";
import { customersQuery } from "#/lib/customer-queries.ts";

/** Finds a customer or, from the line at the list's end, starts a new one. */
export function CustomerCombobox(props: {
  value: string | null;
  onPick: (customerId: string | null) => void;
  onCreate: () => void;
  problem?: string | null;
  autoFocus?: boolean;
}) {
  const { onCreate, ...field } = props;
  const { data, isError } = useQuery(customersQuery());
  return (
    <RecordCombobox
      {...field}
      label="Cliente"
      placeholder="Buscar por nombre o teléfono"
      none="Ningún cliente coincide con la búsqueda."
      records={data?.map(({ id, name, phone }) => ({ id, name, note: phone }))}
      isError={isError}
      footer={
        <div className="text-muted-foreground flex shrink-0 items-center justify-center gap-1 border-t px-3 py-1 text-sm">
          ¿No está en la lista?
          <Button variant="link" size="sm" className="px-1 underline" onClick={onCreate}>
            Crear uno nuevo
          </Button>
        </div>
      }
    />
  );
}
