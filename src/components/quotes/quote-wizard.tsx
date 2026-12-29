import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import { useState } from "react";

import { CustomerCombobox } from "#/components/records/customer-combobox.tsx";
import {
  CustomerForm,
  customerFrom,
  customerFromConversation,
} from "#/components/records/customer-form.tsx";
import { NotSaved } from "#/components/records/parts.tsx";
import { RecordCombobox } from "#/components/records/record-combobox.tsx";
import { VehicleForm } from "#/components/records/vehicle-dialog.tsx";
import { Step, WizardSteps } from "#/components/records/wizard-steps.tsx";
import { HeaderButton } from "#/components/ui/record-page.tsx";
import { Button } from "#/components/ui/button.tsx";
import { useDialogForm } from "#/components/ui/dialog-form.ts";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "#/components/ui/dialog.tsx";
import { Field } from "#/components/ui/field.tsx";
import { useDialog } from "#/hooks/use-dialog.ts";
import { useFocusFirstProblem } from "#/hooks/use-focus-first-problem.ts";
import { useSaving } from "#/hooks/use-saving.ts";
import { formatPhone } from "#/lib/argentine-phone.ts";
import { customersQuery, vehiclesQuery } from "#/lib/customer-queries.ts";
import { contactLabel } from "#/lib/inbox-copy.ts";
import type { ConversationSummary } from "#/lib/inbox-queries.ts";
import { vehicleName } from "#/lib/vehicles.ts";
import { saveNewQuote } from "#/server/quotes.functions.ts";

/** What is known of a new quote where it is started. */
interface QuoteStart {
  customerId?: string;
  vehicleId?: string;
  /** With a conversation, it needs no customer. */
  conversation?: Pick<ConversationSummary, "id" | "name" | "phone" | "customer">;
}

/** Asks whom it is for and which vehicle, but for what `from` already says. */
export function NewQuoteButton(props: {
  from?: QuoteStart;
  /** Its words on a phone too, away from the top bar. */
  labelled?: boolean;
}) {
  const asking = useDialog();
  return (
    <>
      {props.labelled ? (
        <Button onClick={asking.show}>
          <PlusIcon aria-hidden /> Nuevo presupuesto
        </Button>
      ) : (
        <HeaderButton icon={PlusIcon} label="Nuevo presupuesto" onClick={asking.show} />
      )}
      <QuoteWizard from={props.from ?? {}} {...asking.shown} />
    </>
  );
}

/** A new quote's first two answers, a step at a time; its parts are then written on its page. */
export const QuoteWizard = (props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  from: QuoteStart;
}) => (
  <Dialog open={props.open} onOpenChange={props.onOpenChange}>
    <DialogContent size="wide">
      <Wizard from={props.from} onClose={() => props.onOpenChange(false)} />
    </DialogContent>
  </Dialog>
);

/** Whom the new quote is for, and which vehicle. */
function useChoice({ customerId: known, vehicleId: start, conversation }: QuoteStart) {
  const owner = conversation?.customer?.id ?? null;
  // Until one is picked here it is the conversation's, who can become somebody else meanwhile.
  const [picked, setPicked] = useState<{ customerId: string | null } | null>(null);
  const customerId = picked ? picked.customerId : (known ?? owner);
  /** With whose it is: another customer's quote does not take it. */
  const [vehicle, setVehicle] = useState({ id: start ?? null, customerId });
  return {
    customerId,
    /** What was chosen here, not what the conversation says meanwhile. */
    chosen: { picked, vehicleId: vehicle.id },
    /** The conversation becomes the customer's who was picked, and the quote is for them. */
    linkTo: picked && customerId !== owner ? customerId : null,
    vehicleId: vehicle.customerId === customerId ? vehicle.id : null,
    pickCustomer: (id: string | null) => setPicked({ customerId: id }),
    pickVehicle: (id: string | null) => setVehicle({ id, customerId }),
  };
}

function Wizard({ from, onClose }: { from: QuoteStart; onClose: () => void }) {
  const { conversation } = from;
  const navigate = useNavigate();
  const { data: customers } = useQuery(customersQuery());
  const { customerId, linkTo, vehicleId, ...choice } = useChoice(from);
  const [step, setStep] = useState(customerId === null ? 0 : 1);
  /** The record that was not in its list, while it is created from what was typed there. */
  const [creating, setCreating] = useState<{ what: "customer" | "vehicle"; typed: string } | null>(
    null,
  );
  const [missing, setMissing] = useState<ReadonlySet<string>>(new Set());
  const customer = customers?.find(({ id }) => id === customerId);

  const saving = useSaving("could not create a quote", () =>
    saveNewQuote({
      data: conversation
        ? {
            conversationId: conversation.id,
            linkTo,
            vehicleId,
          }
        : { customerId, vehicleId },
    }),
  );

  const form = useFocusFirstProblem(missing, saving.isError);
  const leave = useDialogForm({ values: choice.chosen, isSaving: saving.isPending });

  function pickCustomer(id: string | null) {
    choice.pickCustomer(id);
    setMissing(new Set());
    if (id !== null) {
      setStep(1);
    }
  }

  function goOn() {
    if (customerId === null && !conversation) {
      setMissing(new Set(["customer"]));
    } else if (step === 0) {
      setStep(1);
    } else {
      saving.mutate(undefined, {
        onSuccess: ({ quoteId }) => {
          onClose();
          void navigate({ to: "/presupuestos/$id", params: { id: quoteId } });
        },
      });
    }
  }

  if (creating?.what === "customer") {
    return (
      <>
        <DialogHeader title="Nuevo cliente" />
        <CustomerForm
          start={
            conversation
              ? customerFromConversation(conversation, creating.typed)
              : customerFrom(creating.typed)
          }
          onCancel={() => setCreating(null)}
          onSaved={(created) => {
            setCreating(null);
            pickCustomer(created);
          }}
        />
      </>
    );
  }
  if (creating?.what === "vehicle" && customerId !== null) {
    return (
      <VehicleForm
        isCustomerFixed
        start={{ customerId, brand: creating.typed }}
        onClose={() => setCreating(null)}
        onSaved={choice.pickVehicle}
      />
    );
  }
  return (
    <form
      inert={saving.isPending}
      ref={form}
      method="post"
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        goOn();
      }}
    >
      <DialogHeader
        title="Nuevo presupuesto"
        description="Los repuestos y sus precios se cargan después, en el presupuesto."
      />
      {saving.isError && <NotSaved />}
      <WizardSteps current={step}>
        <Step
          index={0}
          title="Cliente"
          current={step}
          answer={
            customerId === null
              ? "Sin cliente"
              : [customer?.name, customer?.phone && formatPhone(customer.phone)]
                  .filter(Boolean)
                  .join(" · ")
          }
          onEdit={() => setStep(0)}
        >
          <CustomerCombobox
            autoFocus
            value={customerId}
            onPick={pickCustomer}
            onCreate={(typed) => setCreating({ what: "customer", typed })}
            problem={missing.size > 0 ? "Este campo es obligatorio." : null}
            optional={conversation !== undefined}
            hint={
              conversation &&
              `La conversación con ${contactLabel(conversation)} queda vinculada a este cliente.`
            }
          />
        </Step>
        <Step index={1} title="Vehículo" current={step} answer="" onEdit={() => setStep(1)}>
          {customerId === null ? (
            <NoCustomerYet />
          ) : (
            <VehicleCombobox
              customerId={customerId}
              value={vehicleId}
              onPick={choice.pickVehicle}
              onCreate={(typed) => setCreating({ what: "vehicle", typed })}
            />
          )}
        </Step>
      </WizardSteps>
      <DialogFooter>
        <Button variant="outline" disabled={saving.isPending} onClick={() => leave(onClose)}>
          Cancelar
        </Button>
        {step === 0 ? (
          <Button key="next" type="submit">
            Siguiente
          </Button>
        ) : (
          <Button key="create" type="submit" pending={saving.isPending}>
            Crear presupuesto
          </Button>
        )}
      </DialogFooter>
    </form>
  );
}

const NoCustomerYet = () => (
  <Field
    optional
    label="Vehículo"
    hint="Un vehículo siempre es de un cliente: para elegirlo, primero elegí el cliente."
  >
    {null}
  </Field>
);

/** Finds one of the customer's vehicles, or starts a new one. */
function VehicleCombobox(props: {
  customerId: string;
  value: string | null;
  onPick: (vehicleId: string | null) => void;
  onCreate: (typed: string) => void;
}) {
  const { customerId, ...field } = props;
  const { data, isError } = useQuery(vehiclesQuery());
  return (
    <RecordCombobox
      {...field}
      autoFocus
      optional
      label="Vehículo"
      placeholder="Buscar por marca, modelo o patente"
      none="Ningún vehículo de este cliente coincide con la búsqueda."
      records={data
        ?.filter(({ customer }) => customer.id === customerId)
        .map((vehicle) => ({
          value: vehicle.id,
          label: vehicleName(vehicle),
          detail: vehicle.licencePlate,
        }))}
      isError={isError}
    />
  );
}
