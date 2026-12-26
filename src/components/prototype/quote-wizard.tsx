import { useNavigate } from "@tanstack/react-router";
import { PencilIcon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { chatOwner, linkChat, newQuote, useWorld } from "#/components/prototype/data.ts";
import { CustomerForm, VehicleForm, nameOf } from "#/components/prototype/parts.tsx";
import { RecordCombobox } from "#/components/prototype/record-combobox.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "#/components/ui/dialog.tsx";
import {
  Steps,
  StepsIndicator,
  StepsItem,
  StepsList,
  StepsSeparator,
} from "#/components/ui/steps.tsx";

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
    const form = { columns: true, dialog: true, onCancel: () => setCreating(null) };
    return (
      <>
        <DialogHeader title={creating === "customer" ? "Nuevo cliente" : "Nuevo vehículo"} />
        {creating === "customer" ? (
          <CustomerForm
            {...form}
            start={chat === null ? undefined : { name: chat, phone: "+54 9 11 0000-0101" }}
            onSaved={(id) => {
              setCreating(null);
              pickCustomer(id);
            }}
          />
        ) : (
          <VehicleForm
            {...form}
            start={{ customers: customerId === null ? [] : [customerId] }}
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
      <Steps
        orientation="vertical"
        count={2}
        value={step}
        className="min-h-0! [--steps-size:--spacing(6)]"
      >
        <StepsList className="w-full">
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
            <RecordCombobox
              kind="vehicle"
              value={vehicleId}
              owner={customer}
              onPick={setVehicleId}
              onCreate={() => setCreating("vehicle")}
              optional
            />
          </Step>
        </StepsList>
      </Steps>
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

/** A numbered step: open with its field, which names it, folded into its answer, or still to come. */
function Step(props: {
  index: number;
  title: string;
  current: number;
  answer: string;
  onEdit: () => void;
  children: ReactNode;
}) {
  const { index, title, current } = props;
  return (
    <StepsItem index={index} className="w-full gap-3 pb-5 last:pb-0">
      <StepsIndicator>{index + 1}</StepsIndicator>
      <StepsSeparator />
      <div className="min-w-0 flex-1">
        {index === current ? (
          props.children
        ) : (
          <div className="flex min-h-6 items-center justify-between gap-2">
            <div className="flex min-w-0 flex-col text-sm">
              <p className={index > current ? "text-muted-foreground font-medium" : "font-medium"}>
                {title}
              </p>
              {props.answer && <p className="text-muted-foreground truncate">{props.answer}</p>}
            </div>
            {index < current && (
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Editar ${title.toLocaleLowerCase("es")}`}
                onClick={props.onEdit}
              >
                <PencilIcon aria-hidden /> Editar
              </Button>
            )}
          </div>
        )}
      </div>
    </StepsItem>
  );
}
