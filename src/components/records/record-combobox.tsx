import { Combobox } from "#/components/ui/combobox.tsx";
import type { ComboboxOption, ComboboxProps } from "#/components/ui/combobox.tsx";
import { Field } from "#/components/ui/field.tsx";
import type { FieldProps } from "#/components/ui/field.tsx";

/** A field that finds one record among all there are. */
export function RecordCombobox(
  props: Pick<FieldProps, "hint" | "label" | "optional" | "problem"> &
    Pick<ComboboxProps, "autoFocus" | "createLabel" | "onCreate" | "placeholder" | "value"> & {
      /** What it says when there is none to pick: none matches, or they are not here. */
      none: string;
      /** Undefined until they are read. */
      records: ComboboxOption[] | undefined;
      isError: boolean;
      onPick: (id: string | null) => void;
    },
) {
  const { label, hint, optional, problem, none, records, isError, onPick, ...combobox } = props;
  return (
    <Field label={label} hint={hint} optional={optional} problem={problem}>
      <Combobox
        {...combobox}
        options={records}
        onValueChange={onPick}
        emptyText={none}
        failure={isError ? "No pudimos traer la lista. Probá de nuevo." : null}
      />
    </Field>
  );
}
