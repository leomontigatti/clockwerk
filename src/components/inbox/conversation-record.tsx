import { useQuery } from "@tanstack/react-query";
import { LinkIcon, PanelRightIcon, PlusIcon, UnlinkIcon, UsersIcon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { CustomerCombobox } from "#/components/records/customer-combobox.tsx";
import { CustomerForm, customerFromConversation } from "#/components/records/customer-form.tsx";
import { VehicleItems } from "#/components/records/vehicle-items.tsx";
import { QuoteItems } from "#/components/quotes/quote-table.tsx";
import { QuoteWizard } from "#/components/quotes/quote-wizard.tsx";
import { LinkForm } from "#/components/records/link-dialog.tsx";
import { IconButton, RecordLink } from "#/components/records/parts.tsx";
import { LinkedItem } from "#/components/records/record-page.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Dialog, DialogContent, DialogHeader } from "#/components/ui/dialog.tsx";
import { IconTooltip } from "#/components/ui/icon-tooltip.tsx";
import { Sheet, SheetContent, SheetHeader, SheetTrigger } from "#/components/ui/sheet.tsx";
import { toast } from "#/components/ui/toast.ts";
import { useDialog } from "#/hooks/use-dialog.ts";
import { useLinking } from "#/hooks/use-linking.ts";
import { formatPhone } from "#/lib/argentine-phone.ts";
import { customerQuery } from "#/lib/customer-queries.ts";
import { quotesQuery } from "#/lib/quote-queries.ts";
import type { ConversationSummary } from "#/lib/inbox-queries.ts";

// Beside a conversation: whose it is, in short, and the way to each page.

type Conversation = Pick<ConversationSummary, "id" | "name" | "phone" | "customer">;

/** The column at the end of a wide screen. */
export const ConversationRecord = ({ conversation }: { conversation: Conversation }) => (
  <aside aria-label="Ficha" className="hidden w-72 shrink-0 flex-col border-l xl:flex">
    <header className="flex h-14 shrink-0 items-center border-b px-4 text-sm font-medium">
      Ficha
    </header>
    <Record conversation={conversation} />
  </aside>
);

/** What opens the same over the conversation, where the column does not fit. */
export const ConversationRecordButton = ({ conversation }: { conversation: Conversation }) => (
  <Sheet>
    <IconTooltip
      label="Ver la ficha"
      render={
        <SheetTrigger
          render={
            <Button variant="ghost" size="icon" className="xl:hidden" aria-label="Ver la ficha" />
          }
        />
      }
    >
      <PanelRightIcon aria-hidden />
    </IconTooltip>
    <SheetContent>
      <SheetHeader title="Ficha" />
      <Record conversation={conversation} />
    </SheetContent>
  </Sheet>
);

function Record({ conversation }: { conversation: Conversation }) {
  const { customer } = conversation;
  const linking = useDialog();
  const unlinking = useLinking();
  const { data } = useQuery({
    ...customerQuery(customer?.id ?? ""),
    enabled: customer !== null,
  });
  const vehicles = data?.vehicles ?? [];
  const quoting = useDialog();
  const { data: quoted } = useQuery(
    quotesQuery(customer ? { customerId: customer.id } : { conversationId: conversation.id }),
  );
  return (
    <div className="flex flex-col gap-5 overflow-y-auto p-4">
      <RecordPart title="Cliente">
        {customer ? (
          <LinkedItem
            icon={UsersIcon}
            link={
              <RecordLink to="/clientes/$id" params={{ id: customer.id }}>
                {customer.name}
              </RecordLink>
            }
            note={data?.customer.phone && formatPhone(data.customer.phone)}
            action={
              <IconButton
                icon={UnlinkIcon}
                label="Desvincular el cliente"
                tooltip="Desvincular"
                disabled={unlinking.isPending}
                onClick={() =>
                  unlinking.mutate(
                    { conversationId: conversation.id, customerId: null },
                    {
                      onError: () => toast.destructive("No pudimos desvincularlo. Probá de nuevo."),
                    },
                  )
                }
              />
            }
          />
        ) : (
          <Button variant="outline" className="self-start" onClick={linking.show}>
            <LinkIcon aria-hidden /> Vincular un cliente
          </Button>
        )}
      </RecordPart>
      {vehicles.length > 0 && (
        <RecordPart title="Vehículos">
          <VehicleItems vehicles={vehicles} />
        </RecordPart>
      )}
      <RecordPart title="Presupuestos">
        {quoted && quoted.quotes.length > 0 && <QuoteItems {...quoted} />}
        <Button size="sm" variant="outline" className="self-start" onClick={quoting.show}>
          <PlusIcon aria-hidden /> Nuevo presupuesto
        </Button>
      </RecordPart>
      <QuoteWizard from={{ conversation }} {...quoting.shown} />
      <Dialog {...linking.shown}>
        <DialogContent size="wide">
          <LinkCustomer
            conversation={conversation}
            onClose={() => linking.shown.onOpenChange(false)}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}

const RecordPart = (props: { title: string; children: ReactNode }) => (
  <section className="flex flex-col gap-2">
    <h3 className="text-muted-foreground text-xs font-medium">{props.title}</h3>
    {props.children}
  </section>
);

/** Finds whose the conversation is, or creates them from it. */
function LinkCustomer(props: { conversation: Conversation; onClose: () => void }) {
  const { conversation, onClose } = props;
  const [picked, setPicked] = useState<string | null>(null);
  /** What was typed to find the customer who is not there, while they are created. */
  const [creating, setCreating] = useState<string | null>(null);
  if (creating !== null) {
    return (
      <>
        <DialogHeader title="Nuevo cliente" />
        <CustomerForm
          start={customerFromConversation(conversation, creating)}
          conversationId={conversation.id}
          onSaved={onClose}
          onCancel={() => setCreating(null)}
        />
      </>
    );
  }
  return (
    <LinkForm
      title="Vincular un cliente"
      conversationId={conversation.id}
      customerId={picked}
      onClose={onClose}
    >
      {(problem) => (
        <CustomerCombobox
          autoFocus
          problem={problem}
          value={picked}
          onPick={setPicked}
          onCreate={setCreating}
        />
      )}
    </LinkForm>
  );
}
