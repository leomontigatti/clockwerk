import { useState } from "react";

import { noVehicle, saveVehicle, useWorld } from "#/components/prototype/data.ts";
import { CustomerForm, VehicleFields, isNamed } from "#/components/prototype/parts.tsx";
import { RecordCombobox } from "#/components/prototype/record-combobox.tsx";
import { Step, WizardSteps } from "#/components/prototype/wizard-steps.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "#/components/ui/dialog.tsx";

// PROTOTYPE: a new vehicle, whose it is first. Nobody's is an answer too.

interface Wizard {
  onSaved: (id: string) => void;
}

export const VehicleWizard = (
  props: Wizard & { open: boolean; onOpenChange: (open: boolean) => void },
) => (
  <Dialog open={props.open} onOpenChange={props.onOpenChange}>
    <DialogContent size="xl">
      <Content onSaved={props.onSaved} onClose={() => props.onOpenChange(false)} />
    </DialogContent>
  </Dialog>
);

function Content({ onSaved, onClose }: Wizard & { onClose: () => void }) {
  const { customers } = useWorld();
  const [vehicle, setVehicle] = useState(noVehicle);
  const [step, setStep] = useState(0);
  const [creating, setCreating] = useState(false);
  const customer = customers.find(({ id }) => id === vehicle.customerId);
  const pick = (customerId: string | null) => {
    setVehicle({ ...vehicle, customerId });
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
  return (
    <>
      <DialogHeader title="Nuevo vehículo" />
      <WizardSteps current={step}>
        <Step
          index={0}
          title="Cliente"
          current={step}
          answer={customer?.name ?? "Sin cliente"}
          onEdit={() => setStep(0)}
        >
          <RecordCombobox
            kind="customer"
            value={vehicle.customerId}
            onPick={pick}
            onCreate={() => setCreating(true)}
            optional
          />
        </Step>
        <Step index={1} title="Vehículo" current={step} answer="" onEdit={() => setStep(1)}>
          <div className="flex flex-col gap-3">
            <p className="flex min-h-6 items-center text-sm font-medium">Vehículo</p>
            <VehicleFields vehicle={vehicle} onChange={setVehicle} />
          </div>
        </Step>
      </WizardSteps>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        {step === 0 ? (
          <Button key="next" onClick={() => setStep(1)}>
            Siguiente
          </Button>
        ) : (
          <Button
            key="save"
            disabled={!isNamed(vehicle)}
            onClick={() => {
              onClose();
              onSaved(saveVehicle(vehicle));
            }}
          >
            Crear vehículo
          </Button>
        )}
      </DialogFooter>
    </>
  );
}
