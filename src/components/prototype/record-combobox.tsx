import { useWorld } from "#/components/prototype/data.ts";
import { nameOf } from "#/components/prototype/parts.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
} from "#/components/ui/combobox.tsx";
import { Field, FieldDescription, FieldError, FieldLabel } from "#/components/ui/field.tsx";
import { searcher } from "#/lib/search-text.ts";

// PROTOTYPE: mirana's combobox, which finds a record or, from a line at the list's end, creates it.

const words = {
  customer: {
    label: "Cliente",
    search: "Buscar por nombre o teléfono",
    none: "Ningún cliente coincide con la búsqueda.",
  },
  vehicle: {
    label: "Vehículo",
    search: "Buscar por marca, modelo o patente",
    none: "Ningún vehículo coincide con la búsqueda.",
  },
};

export function RecordCombobox(props: {
  kind: "customer" | "vehicle";
  value: string | null;
  onPick: (id: string | null) => void;
  onCreate: () => void;
  except?: string[];
  /** Whose vehicles go first, apart from the rest. */
  owner?: { id: string; name: string } | null;
  optional?: boolean;
  hint?: string;
  problem?: string | null;
}) {
  const { kind, owner } = props;
  const { customers, vehicles } = useWorld();
  const records =
    kind === "customer"
      ? customers.map(({ id, name, phone }) => ({ id, name, note: phone, isFirst: false }))
      : vehicles.map((one) => ({
          id: one.id,
          name: nameOf(one),
          note: [one.licencePlate, customers.find(({ id }) => id === one.customerId)?.name]
            .filter(Boolean)
            .join(" · "),
          isFirst: owner ? one.customerId === owner.id : false,
        }));
  const options = records.filter(({ id }) => !props.except?.includes(id));
  const first = options.filter(({ isFirst }) => isFirst);
  const groups =
    first.length > 0
      ? [
          { label: `De ${owner?.name ?? ""}`, options: first },
          { label: "Otros vehículos", options: options.filter(({ isFirst }) => !isFirst) },
        ]
      : [{ label: "", options }];
  return (
    <Field invalid={Boolean(props.problem)}>
      <FieldLabel>
        {words[kind].label}
        {props.optional && <span className="text-muted-foreground font-normal">(opcional)</span>}
      </FieldLabel>
      <Combobox<string>
        value={props.value}
        onValueChange={(value) => props.onPick(value)}
        itemToLabel={(value) => records.find(({ id }) => id === value)?.name ?? ""}
        filter={(item, query) =>
          searcher(query)({
            texts: [item.label ?? "", ...(item.keywords ?? [])],
            numbers: item.keywords ?? [],
          })
        }
      >
        <ComboboxInput
          autoFocus
          showClear={props.value !== null}
          placeholder={words[kind].search}
        />
        <ComboboxContent>
          <ComboboxEmpty>{words[kind].none}</ComboboxEmpty>
          <ComboboxList>
            {groups.map((group) => (
              <ComboboxGroup key={group.label}>
                {group.label && <ComboboxLabel>{group.label}</ComboboxLabel>}
                {group.options.map(({ id, name, note }) => (
                  <ComboboxItem key={id} value={id} label={name} keywords={[note]}>
                    <span className="flex flex-col">
                      {name}
                      {note && <span className="text-muted-foreground text-xs">{note}</span>}
                    </span>
                  </ComboboxItem>
                ))}
              </ComboboxGroup>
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
      {props.hint && <FieldDescription>{props.hint}</FieldDescription>}
    </Field>
  );
}
