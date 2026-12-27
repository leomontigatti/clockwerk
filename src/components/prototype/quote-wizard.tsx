import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { chatOwner, linkChat, newQuote, useWorld } from "#/components/prototype/data.ts";
import { CustomerForm, VehicleForm, nameOf } from "#/components/prototype/parts.tsx";
import { RecordCombobox } from "#/components/prototype/record-combobox.tsx";
import { Step, WizardSteps } from "#/components/prototype/wizard-steps.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "#/components/ui/dialog.tsx";
import { Field, FieldDescription, FieldLabel } from "#/components/ui/field.tsx";

// PROTOTYPE: a new quote's first two answers, a step at a time, as mirana books an appointment.
// An answered step folds into its answer; the parts are then written on the quote's page.

export interface QuoteStart {
  customerId?: string | null;
  vehicleId?: string | null;
  /** The conversation it is started from: with one, it needs no customer. */
  chat?: string;
}

export function QuoteWizard(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  from: QuoteStart;
}) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent size="xl">
        <Wizard from={props.from} onClose={() => props.onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

const NoCustomerYet = () => (
  <Field>
    <FieldLabel>
      Vehículo <span className="text-muted-foreground font-normal">(opcional)</span>
    </FieldLabel>
    <FieldDescription>
      Un vehículo siempre es de un cliente: para elegirlo, primero elegí el cliente.
    </FieldDescription>
  </Field>
);

function Wizard({ from, onClose }: { from: QuoteStart; onClose: () => void }) {
  const world = useWorld();
  const navigate = useNavigate();
  const { chat = null } = from;
  const [customerId, setCustomerId] = useState(from.customerId ?? chatOwner(world, chat));
  const [vehicleId, setVehicleId] = useState(from.vehicleId ?? null);
  const [step, setStep] = useState(customerId === null ? 0 : 1);
  const [creating, setCreating] = useState<"customer" | "vehicle" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const customer = world.customers.find(({ id }) => id === customerId);
  const vehicle = world.vehicles.find(({ id }) => id === vehicleId);

  const pickCustomer = (id: string | null) => {
    setCustomerId(id);
    if (id !== vehicle?.customerId) {
      setVehicleId(null);
    }
    setProblem(null);
    if (id !== null) {
      setStep(1);
    }
  };
  const next = () => {
    if (customerId === null && chat === null) {
      setProblem("Elegí para quién es.");
      return;
    }
    setStep(1);
  };
  const create = () => {
    if (chat !== null && customerId !== null) {
      linkChat(chat, customerId);
    }
    onClose();
    const id = newQuote({ customerId: chat === null ? customerId : null, chat, vehicleId });
    void navigate({ to: "/presupuestos/$id", params: { id } });
  };

  if (creating !== null) {
    const form = { dialog: true, onCancel: () => setCreating(null) };
    return (
      <>
        <DialogHeader title={creating === "customer" ? "Nuevo cliente" : "Nuevo vehículo"} />
        {creating === "customer" ? (
          <CustomerForm
            {...form}
            columns
            start={chat === null ? undefined : { name: chat, phone: "+54 9 11 0000-0101" }}
            onSaved={(id) => {
              setCreating(null);
              pickCustomer(id);
            }}
          />
        ) : (
          <VehicleForm
            {...form}
            start={{ customerId: customerId ?? "" }}
            onSaved={(id) => {
              setCreating(null);
              setVehicleId(id);
            }}
          />
        )}
      </>
    );
  }
  return (
    <>
      <DialogHeader
        title="Nuevo presupuesto"
        description="Los repuestos y sus precios se cargan después, en el presupuesto."
      />
      <WizardSteps current={step}>
        <Step
          index={0}
          title="Cliente"
          current={step}
          answer={
            customer ? [customer.name, customer.phone].filter(Boolean).join(" · ") : "Sin cliente"
          }
          onEdit={() => setStep(0)}
        >
          <RecordCombobox
            kind="customer"
            value={customerId}
            onPick={pickCustomer}
            onCreate={() => setCreating("customer")}
            problem={problem}
            optional={chat !== null}
            hint={
              chat === null
                ? undefined
                : `La conversación con ${chat} queda vinculada a este cliente.`
            }
          />
        </Step>
        <Step
          index={1}
          title="Vehículo"
          current={step}
          answer={vehicle ? nameOf(vehicle) : ""}
          onEdit={() => setStep(1)}
        >
          {customer ? (
            <RecordCombobox
              kind="vehicle"
              value={vehicleId}
              owner={customer}
              onPick={setVehicleId}
              onCreate={() => setCreating("vehicle")}
              optional
            />
          ) : (
            <NoCustomerYet />
          )}
        </Step>
      </WizardSteps>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        {step === 0 ? (
          <Button key="next" onClick={next}>
            Siguiente
          </Button>
        ) : (
          <Button key="create" onClick={create}>
            Crear presupuesto
          </Button>
        )}
      </DialogFooter>
    </>
  );
}
