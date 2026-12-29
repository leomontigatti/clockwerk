import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { CustomerCombobox } from "#/components/records/customer-combobox.tsx";
import { CustomerForm, customerFrom } from "#/components/records/customer-form.tsx";
import { NotSaved, TextField } from "#/components/records/parts.tsx";
import { Step, WizardSteps } from "#/components/records/wizard-steps.tsx";
import { Button } from "#/components/ui/button.tsx";
import { useDialogForm } from "#/components/ui/dialog-form.ts";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "#/components/ui/dialog.tsx";
import { useFocusFirstProblem } from "#/hooks/use-focus-first-problem.ts";
import { useSaving } from "#/hooks/use-saving.ts";
import { changedFields } from "#/lib/changed-fields.ts";
import { customersQuery } from "#/lib/customer-queries.ts";
import { isOddVin, vehicleFields } from "#/lib/vehicles.ts";
import { saveNewVehicle, saveVehicle } from "#/server/customers.functions.ts";

const blank = { brand: "", model: "", year: "", vin: "", licencePlate: "", engine: "" };
type Written = typeof blank;

/** What the form starts with: a vehicle to edit has an `id`. */
type VehicleStart = {
  id?: string;
  customerId: string;
  year?: number | null;
} & Partial<Record<Exclude<keyof Written, "year">, string | null>>;

interface Editing {
  start?: VehicleStart;
  onSaved?: (vehicleId: string) => void;
}

/**
 * A vehicle's form. A new one asks first whose it is, unless that is known; an existing one
 * shows it all, and is where a vehicle that was sold changes customer.
 */
export const VehicleDialog = (
  props: Editing & { open: boolean; onOpenChange: (open: boolean) => void },
) => (
  <Dialog open={props.open} onOpenChange={props.onOpenChange}>
    <DialogContent size="wide">
      <VehicleForm {...props} onClose={() => props.onOpenChange(false)} />
    </DialogContent>
  </Dialog>
);

/** `isCustomerFixed` leaves out whose it is: `start` says it, and it is not to change here. */
export function VehicleForm(props: Editing & { onClose: () => void; isCustomerFixed?: boolean }) {
  const { start, onSaved, onClose, isCustomerFixed } = props;
  // As it was stored when the form opened: another person may change it meanwhile.
  const [stored] = useState(start);
  const [written, setWritten] = useState<Written>(() => ({
    brand: start?.brand ?? "",
    model: start?.model ?? "",
    year: String(start?.year ?? ""),
    vin: start?.vin ?? "",
    licencePlate: start?.licencePlate ?? "",
    engine: start?.engine ?? "",
  }));
  const [customerId, setCustomerId] = useState(start?.customerId ?? null);
  const [step, setStep] = useState(customerId === null ? 0 : 1);
  /** What was typed for a customer who is not there yet, while they are created. */
  const [creating, setCreating] = useState<string | null>(null);
  const [wrong, setWrong] = useState<ReadonlyMap<PropertyKey, string>>(new Map());
  const { data: customers } = useQuery(customersQuery());
  const id = start?.id;
  const isNew = id === undefined;
  const saving = useSaving(
    "could not save a vehicle",
    async (fields: ReturnType<typeof vehicleFields.parse>) => {
      if (id === undefined) {
        return saveNewVehicle({ data: fields });
      }
      const saved = await saveVehicle({
        data: { ...changedFields(fields, stored ?? {}), vehicleId: id },
      });
      return saved.ok ? { ...saved, vehicleId: id } : saved;
    },
  );

  const form = useFocusFirstProblem(wrong, saving.isError);
  const leave = useDialogForm({
    values: { written, customerId },
    isSaving: saving.isPending,
  });

  function pick(picked: string | null) {
    setCustomerId(picked);
    if (isNew) {
      setWrong(new Map());
    }
    if (picked !== null) {
      setStep(1);
    }
  }

  function save() {
    if (customerId === null) {
      setWrong(new Map([["customerId", "Este campo es obligatorio."]]));
      return;
    }
    if (step === 0) {
      setStep(1);
      return;
    }
    const year = written.year.trim();
    const read = vehicleFields.safeParse({
      ...written,
      customerId,
      year: year === "" ? null : Number(year),
    });
    setWrong(
      new Map(
        read.error?.issues.flatMap(({ path }) => path.map((key) => [key, problemOf(key, written)])),
      ),
    );
    if (read.success) {
      saving.mutate(read.data, {
        onSuccess: ({ vehicleId }) => {
          onClose();
          onSaved?.(vehicleId);
        },
      });
    }
  }

  if (creating !== null) {
    return (
      <>
        <DialogHeader title="Nuevo cliente" />
        <CustomerForm
          start={customerFrom(creating)}
          onCancel={() => setCreating(null)}
          onSaved={(created) => {
            setCreating(null);
            pick(created);
          }}
        />
      </>
    );
  }
  const whose = (
    <CustomerCombobox
      value={customerId}
      onPick={pick}
      onCreate={setCreating}
      problem={wrong.get("customerId")}
      autoFocus={isNew}
    />
  );
  const fields = <VehicleInputs written={written} onChange={setWritten} wrong={wrong} />;
  return (
    <form
      inert={saving.isPending}
      ref={form}
      method="post"
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <DialogHeader title={isNew ? "Nuevo vehículo" : "Editar vehículo"} />
      {saving.isError && <NotSaved />}
      {isCustomerFixed && fields}
      {!isCustomerFixed && isNew && (
        <WizardSteps current={step}>
          <Step
            index={0}
            title="Cliente"
            current={step}
            answer={customers?.find((one) => one.id === customerId)?.name ?? ""}
            onEdit={() => setStep(0)}
          >
            {whose}
          </Step>
          <Step index={1} title="Vehículo" current={step} answer="" onEdit={() => setStep(1)}>
            <div className="flex flex-col gap-3">
              <p className="flex min-h-6 items-center text-sm font-medium">Vehículo</p>
              {fields}
            </div>
          </Step>
        </WizardSteps>
      )}
      {!isCustomerFixed && !isNew && (
        <>
          {whose}
          {fields}
        </>
      )}
      <DialogFooter>
        <Button variant="outline" disabled={saving.isPending} onClick={() => leave(onClose)}>
          Cancelar
        </Button>
        {step === 0 ? (
          <Button key="next" type="submit">
            Siguiente
          </Button>
        ) : (
          <Button key="save" type="submit" pending={saving.isPending}>
            {isNew ? "Crear vehículo" : "Guardar cambios"}
          </Button>
        )}
      </DialogFooter>
    </form>
  );
}

/** What to do about a field that was refused. */
function problemOf(key: PropertyKey, written: Written) {
  if (key === "year") {
    return "Ingresá 4 números.";
  }
  return (key === "brand" || key === "model") && written[key].trim() === ""
    ? "Este campo es obligatorio."
    : "Hasta 200 caracteres.";
}

function VehicleInputs(props: {
  written: Written;
  onChange: (written: Written) => void;
  wrong: ReadonlyMap<PropertyKey, string>;
}) {
  const { written, onChange, wrong } = props;
  const field = (key: keyof Written) => ({
    value: written[key],
    onChange: (value: string) => onChange({ ...written, [key]: value }),
    problem: wrong.get(key),
  });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField required label="Marca" {...field("brand")} />
      <TextField required label="Modelo" {...field("model")} />
      <TextField label="Año" inputMode="numeric" placeholder="2015" {...field("year")} />
      <TextField label="Motor o versión" {...field("engine")} />
      <TextField label="Patente" placeholder="AB123CD" {...field("licencePlate")} />
      <TextField
        label="VIN o chasis"
        placeholder="9BD00000000123456"
        {...field("vin")}
        warning={isOddVin(written.vin) && "Van 17 letras y números."}
      />
    </div>
  );
}
