import { useQuery } from "@tanstack/react-query";

import { Button } from "#/components/ui/button.tsx";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "#/components/ui/combobox.tsx";
import { Field, FieldError, FieldLabel } from "#/components/ui/field.tsx";
import { customersQuery } from "#/lib/customer-queries.ts";
import { searcher } from "#/lib/search-text.ts";

/** Finds a customer or, from the line at the list's end, starts a new one. */
export function CustomerCombobox(props: {
  value: string | null;
  onPick: (customerId: string | null) => void;
  onCreate: () => void;
  problem?: string | null;
  autoFocus?: boolean;
}) {
  const { data: customers, isError } = useQuery(customersQuery());
  let none = "Ningún cliente coincide con la búsqueda.";
  if (!customers) {
    none = isError ? "No pudimos traer los clientes. Probá de nuevo." : "Buscando los clientes…";
  }
  return (
    <Field invalid={Boolean(props.problem)}>
      <FieldLabel>Cliente</FieldLabel>
      <Combobox<string>
        value={props.value}
        onValueChange={props.onPick}
        itemToLabel={(value) => customers?.find(({ id }) => id === value)?.name ?? ""}
        filter={({ label, keywords = [] }, query) =>
          searcher(query)({ texts: [label], numbers: keywords })
        }
      >
        <ComboboxInput
          autoFocus={props.autoFocus}
          showClear={props.value !== null}
          placeholder="Buscar por nombre o teléfono"
        />
        <ComboboxContent>
          <ComboboxEmpty>{none}</ComboboxEmpty>
          <ComboboxList>
            {customers?.map(({ id, name, phone }) => (
              <ComboboxItem key={id} value={id} label={name} keywords={phone ? [phone] : []}>
                <span className="flex flex-col">
                  {name}
                  {phone && <span className="text-muted-foreground text-xs">{phone}</span>}
                </span>
              </ComboboxItem>
            ))}
          </ComboboxList>
          <div className="text-muted-foreground flex shrink-0 items-center justify-center gap-1 border-t px-3 py-1 text-sm">
            ¿No está en la lista?
            <Button variant="link" size="sm" className="px-1 underline" onClick={props.onCreate}>
              Crear uno nuevo
            </Button>
          </div>
        </ComboboxContent>
      </Combobox>
      {props.problem && <FieldError>{props.problem}</FieldError>}
    </Field>
  );
}
