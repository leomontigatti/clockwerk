import { useQuery } from "@tanstack/react-query";
import { LinkIcon, PanelRightIcon, UnlinkIcon, UsersIcon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { CustomerCombobox } from "#/components/records/customer-combobox.tsx";
import { CustomerForm } from "#/components/records/customer-form.tsx";
import { VehicleItems } from "#/components/records/customer-page.tsx";
import { IconButton, NotSaved, RecordLink } from "#/components/records/parts.tsx";
import { LinkedItem } from "#/components/records/record-page.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "#/components/ui/dialog.tsx";
import { Sheet, SheetContent, SheetHeader, SheetTrigger } from "#/components/ui/sheet.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "#/components/ui/tooltip.tsx";
import { useDialog } from "#/hooks/use-dialog.ts";
import { useSaving } from "#/hooks/use-saving.ts";
import { customerQuery } from "#/lib/customer-queries.ts";
import { phoneLabel } from "#/lib/inbox-copy.ts";
import type { ConversationSummary } from "#/lib/inbox-queries.ts";
import { saveConversationCustomer } from "#/server/customers.functions.ts";

// Beside a conversation: whose it is, in short, and the way to each page.

type Conversation = Pick<ConversationSummary, "id" | "name" | "phone" | "customer">;

const useLinking = () =>
  useSaving(
    "could not link a conversation",
    (input: { conversationId: string; customerId: string | null }) =>
      saveConversationCustomer({ data: input }),
  );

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
    <Tooltip>
      <TooltipTrigger
        render={
          <SheetTrigger
            render={
              <Button variant="ghost" size="icon" className="xl:hidden" aria-label="Ver la ficha" />
            }
          />
        }
      >
        <PanelRightIcon aria-hidden />
      </TooltipTrigger>
      <TooltipContent>Ver la ficha</TooltipContent>
    </Tooltip>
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
            note={data?.customer.phone}
            action={
              <IconButton
                icon={UnlinkIcon}
                label="Desvincular el cliente"
                tooltip="Desvincular"
                disabled={unlinking.isPending}
                onClick={() =>
                  unlinking.mutate({ conversationId: conversation.id, customerId: null })
                }
              />
            }
          />
        ) : (
          <Button variant="outline" className="self-start" onClick={linking.show}>
            <LinkIcon aria-hidden /> Vincular un cliente
          </Button>
        )}
        {unlinking.isError && <NotSaved />}
      </RecordPart>
      {vehicles.length > 0 && (
        <RecordPart title="Vehículos">
          <VehicleItems vehicles={vehicles} />
        </RecordPart>
      )}
      <Dialog {...linking.shown}>
        <DialogContent size="xl">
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
  const [creating, setCreating] = useState(false);
  const linking = useLinking();
  if (creating) {
    return (
      <>
        <DialogHeader title="Nuevo cliente" />
        <CustomerForm
          start={{
            name: conversation.name,
            phone: conversation.phone && phoneLabel(conversation.phone),
          }}
          conversationId={conversation.id}
          onSaved={onClose}
          onCancel={() => setCreating(false)}
        />
      </>
    );
  }
  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        linking.mutate(
          { conversationId: conversation.id, customerId: picked },
          { onSuccess: onClose },
        );
      }}
    >
      <DialogHeader title="Vincular un cliente" />
      {linking.isError && <NotSaved />}
      <CustomerCombobox
        autoFocus
        value={picked}
        onPick={setPicked}
        onCreate={() => setCreating(true)}
      />
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={picked === null || linking.isPending}>
          Vincular
        </Button>
      </DialogFooter>
    </form>
  );
}
