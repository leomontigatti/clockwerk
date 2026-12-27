import { useState } from "react";

import { noVehicle, saveVehicle, useWorld } from "#/components/prototype/data.ts";
import type { Vehicle } from "#/components/prototype/data.ts";
import { CustomerForm, VehicleFields, isNamed } from "#/components/prototype/parts.tsx";
import { RecordCombobox } from "#/components/prototype/record-combobox.tsx";
import { Step, WizardSteps } from "#/components/prototype/wizard-steps.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "#/components/ui/dialog.tsx";

// PROTOTYPE: a vehicle's form. A new one asks first whose it is, unless that is known; an
// existing one shows it all, and is where a vehicle that was sold changes customer.

interface Editing {
  start?: Partial<Vehicle>;
  onSaved?: (id: string) => void;
}

export const VehicleDialog = (
  props: Editing & { open: boolean; onOpenChange: (open: boolean) => void },
) => (
  <Dialog open={props.open} onOpenChange={props.onOpenChange}>
    <DialogContent size="xl">
      <Content {...props} onClose={() => props.onOpenChange(false)} />
    </DialogContent>
  </Dialog>
);

function Content({ start, onSaved, onClose }: Editing & { onClose: () => void }) {
  const { customers } = useWorld();
  const [vehicle, setVehicle] = useState({ ...noVehicle, ...start });
  const [step, setStep] = useState(vehicle.customerId ? 1 : 0);
  const [creating, setCreating] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const customer = customers.find(({ id }) => id === vehicle.customerId);
  const isNew = vehicle.id === "";
  const pick = (customerId: string | null) => {
    setVehicle({ ...vehicle, customerId: customerId ?? "" });
    setProblem(null);
    if (customerId !== null) {
      setStep(1);
    }
  };
  if (creating) {
    return (
      <>
        <DialogHeader title="Nuevo cliente" />
        <CustomerForm
          columns
          dialog
          onCancel={() => setCreating(false)}
          onSaved={(id) => {
            setCreating(false);
            pick(id);
          }}
        />
      </>
    );
  }
  const whose = (
    <RecordCombobox
      kind="customer"
      value={vehicle.customerId || null}
      onPick={pick}
      onCreate={() => setCreating(true)}
      problem={problem}
      autoFocus={isNew}
    />
  );
  const fields = <VehicleFields vehicle={vehicle} onChange={setVehicle} />;
  return (
    <>
      <DialogHeader title={isNew ? "Nuevo vehículo" : "Editar vehículo"} />
      {isNew ? (
        <WizardSteps current={step}>
          <Step
            index={0}
            title="Cliente"
            current={step}
            answer={customer?.name ?? ""}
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
      ) : (
        <div className="flex flex-col gap-4">
          {whose}
          {fields}
        </div>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        {isNew && step === 0 ? (
          <Button
            key="next"
            onClick={() => (customer ? setStep(1) : setProblem("Elegí de quién es."))}
          >
            Siguiente
          </Button>
        ) : (
          <Button
            key="save"
            disabled={!isNamed(vehicle) || !customer}
            onClick={() => {
              const id = saveVehicle(vehicle);
              onClose();
              onSaved?.(id);
            }}
          >
            {isNew ? "Crear vehículo" : "Guardar"}
          </Button>
        )}
      </DialogFooter>
    </>
  );
}
