import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { NotSaved, Optional, TextField, Warning } from "#/components/records/parts.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "#/components/ui/dialog.tsx";
import { Field, FieldLabel } from "#/components/ui/field.tsx";
import { Select, SelectContent, SelectItem, SelectTrigger } from "#/components/ui/select.tsx";
import { useDebounced } from "#/hooks/use-debounced.ts";
import { useSaving } from "#/hooks/use-saving.ts";
import { similarCustomersQuery } from "#/lib/customer-queries.ts";
import { customerFields, ivaConditions, ivaLabels } from "#/lib/customers.ts";
import { saveNewCustomer, saveCustomer } from "#/server/customers.functions.ts";

const blank = {
  name: "",
  phone: "",
  email: "",
  deliveryAddress: "",
  legalName: "",
  taxId: "",
  ivaCondition: "",
  fiscalAddress: "",
};
type Key = keyof typeof blank;

/** What the form starts with: a customer to edit has an `id`. */
type CustomerStart = { id?: string } & Partial<Record<Key, string | null>>;

const problems: Partial<Record<Key, string>> = {
  phone: "Un teléfono tiene números.",
  email: "Revisá el email: parece incompleto.",
};
const problemOf = (key: Key, text: string) =>
  text.trim().length > 200 ? "Es muy largo: van hasta 200 caracteres." : problems[key];

const ivaItems = [
  { value: "", label: "Sin condición de IVA" },
  ...ivaConditions.map((value) => ({ value, label: ivaLabels[value] })),
];

interface CustomerFormProps {
  start?: CustomerStart;
  /** The conversation a new customer is made from, theirs at once. */
  conversationId?: string;
  onSaved: (customerId: string) => void;
  onCancel: () => void;
}

/** A customer's fields, new or not, in a dialog, whose footer holds its buttons. */
export function CustomerForm({ start = {}, conversationId, onSaved, onCancel }: CustomerFormProps) {
  const [written, setWritten] = useState(() => ({
    name: start.name ?? "",
    phone: start.phone ?? "",
    email: start.email ?? "",
    deliveryAddress: start.deliveryAddress ?? "",
    legalName: start.legalName ?? "",
    taxId: start.taxId ?? "",
    ivaCondition: start.ivaCondition ?? "",
    fiscalAddress: start.fiscalAddress ?? "",
  }));
  const [wrong, setWrong] = useState<ReadonlySet<PropertyKey>>(new Set());
  const { id } = start;
  const saving = useSaving(
    "could not save a customer",
    async (fields: ReturnType<typeof customerFields.parse>) => {
      if (id === undefined) {
        return saveNewCustomer({ data: { ...fields, conversationId } });
      }
      const saved = await saveCustomer({ data: { ...fields, customerId: id } });
      return saved.ok ? { ...saved, customerId: id } : saved;
    },
  );
  const phone = useDebounced(written.phone, 300);
  const taxId = useDebounced(written.taxId, 300);
  const { data: similar = [] } = useQuery(
    similarCustomersQuery({ phone, taxId, exceptId: id ?? null }),
  );
  const samePhone = similar.find((other) => other.samePhone);
  const sameTaxId = similar.find((other) => other.sameTaxId);

  const field = (key: Key) => ({
    value: written[key],
    onChange: (value: string) => setWritten({ ...written, [key]: value }),
    problem: wrong.has(key) ? problemOf(key, written[key]) : undefined,
  });

  function save() {
    const read = customerFields.safeParse({
      ...written,
      email: written.email.trim(),
      ivaCondition: written.ivaCondition || null,
    });
    setWrong(new Set(read.error?.issues.flatMap(({ path }) => path)));
    if (read.success) {
      saving.mutate(read.data, { onSuccess: ({ customerId }) => onSaved(customerId) });
    }
  }

  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      {saving.isError && <NotSaved />}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField required label="Nombre" {...field("name")} />
        <TextField
          label="Teléfono"
          inputMode="tel"
          {...field("phone")}
          hint={samePhone && <Warning>{samePhone.name} tiene el mismo teléfono.</Warning>}
        />
        <TextField label="Email" inputMode="email" {...field("email")} />
        <TextField label="Domicilio de entrega" {...field("deliveryAddress")} />
        <TextField label="Razón social" {...field("legalName")} />
        <TextField
          label="CUIT o DNI"
          {...field("taxId")}
          hint={sameTaxId && <Warning>{sameTaxId.name} tiene el mismo número.</Warning>}
        />
        <Field>
          <FieldLabel>
            Condición de IVA
            <Optional />
          </FieldLabel>
          <Select
            value={written.ivaCondition}
            onValueChange={(value) => setWritten({ ...written, ivaCondition: value ?? "" })}
            items={ivaItems}
          >
            <SelectTrigger className="w-full" />
            <SelectContent>
              {ivaItems.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <TextField label="Domicilio fiscal" {...field("fiscalAddress")} />
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={written.name.trim() === "" || saving.isPending}>
          Guardar
        </Button>
      </DialogFooter>
    </form>
  );
}

/** A customer's form, over the page it was opened from. */
export const CustomerDialog = (props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  start?: CustomerStart;
  onSaved?: (customerId: string) => void;
}) => (
  <Dialog open={props.open} onOpenChange={props.onOpenChange}>
    <DialogContent size="xl">
      <DialogHeader title={props.start ? "Editar cliente" : "Nuevo cliente"} />
      <CustomerForm
        start={props.start}
        onCancel={() => props.onOpenChange(false)}
        onSaved={(customerId) => {
          props.onOpenChange(false);
          props.onSaved?.(customerId);
        }}
      />
    </DialogContent>
  </Dialog>
);
