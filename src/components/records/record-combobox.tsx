import { Optional } from "#/components/records/parts.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "#/components/ui/combobox.tsx";
import { Field, FieldDescription, FieldError, FieldLabel } from "#/components/ui/field.tsx";
import { searcher } from "#/lib/search-text.ts";

/** A field that finds one record among all there are. */
export function RecordCombobox(props: {
  label: string;
  placeholder: string;
  /** What it says when there is none to pick: none matches, or they are not here. */
  none: string;
  /** Undefined until they are read; a phone is found in either text, however it is written. */
  records: { id: string; name: string; note: string | null }[] | undefined;
  isError: boolean;
  value: string | null;
  onPick: (id: string | null) => void;
  problem?: string | null;
  autoFocus?: boolean;
  optional?: boolean;
  /** Said under it. */
  hint?: string;
  /** Starts a new record, from the line at the list's end. */
  onCreate?: () => void;
}) {
  const { records } = props;
  let { none } = props;
  if (!records) {
    none = props.isError ? "No pudimos traer la lista. Probá de nuevo." : "Buscando…";
  }
  return (
    <Field invalid={Boolean(props.problem)}>
      <FieldLabel>
        {props.label}
        {props.optional && <Optional />}
      </FieldLabel>
      <Combobox<string>
        value={props.value}
        onValueChange={props.onPick}
        itemToLabel={(value) => records?.find(({ id }) => id === value)?.name ?? ""}
        filter={({ label, keywords = [] }, query) =>
          searcher(query)({ texts: [label], numbers: [label, ...keywords] })
        }
      >
        <ComboboxInput
          autoFocus={props.autoFocus}
          showClear={props.value !== null}
          placeholder={props.placeholder}
        />
        <ComboboxContent>
          <ComboboxEmpty>{none}</ComboboxEmpty>
          <ComboboxList>
            {records?.map(({ id, name, note }) => (
              <ComboboxItem key={id} value={id} label={name} keywords={note ? [note] : []}>
                <span className="flex flex-col">
                  {name}
                  {note && <span className="text-muted-foreground text-xs">{note}</span>}
                </span>
              </ComboboxItem>
            ))}
          </ComboboxList>
          {props.onCreate && (
            <div className="text-muted-foreground flex shrink-0 items-center justify-center gap-1 border-t px-3 py-1 text-sm">
              ¿No está en la lista?
              <Button variant="link" size="sm" className="px-1 underline" onClick={props.onCreate}>
                Crear uno nuevo
              </Button>
            </div>
          )}
        </ComboboxContent>
      </Combobox>
      {props.problem && <FieldError>{props.problem}</FieldError>}
      {props.hint && <FieldDescription>{props.hint}</FieldDescription>}
    </Field>
  );
}
