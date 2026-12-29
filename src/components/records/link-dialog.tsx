import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { ReactNode } from "react";

import { NotSaved } from "#/components/records/parts.tsx";
import { RecordCombobox } from "#/components/records/record-combobox.tsx";
import { Button } from "#/components/ui/button.tsx";
import { useDialogForm } from "#/components/ui/dialog-form.ts";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "#/components/ui/dialog.tsx";
import { useFocusFirstProblem } from "#/hooks/use-focus-first-problem.ts";
import { useLinking } from "#/hooks/use-linking.ts";
import { contactLabel, phoneLabel } from "#/lib/inbox-copy.ts";
import { conversationsQuery } from "#/lib/inbox-queries.ts";

/** Links the conversation and the customer once both are known. */
export function LinkForm(props: {
  title: string;
  conversationId: string | null;
  customerId: string | null;
  onClose: () => void;
  /** Picks the one that is not known, with the problem of leaving it unpicked. */
  children: (problem: string | null) => ReactNode;
}) {
  const { conversationId, customerId, onClose } = props;
  const linking = useLinking();
  const [missing, setMissing] = useState<ReadonlySet<string>>(new Set());
  const form = useFocusFirstProblem(missing, linking.isError);
  const leave = useDialogForm({
    values: { conversationId, customerId },
    isSaving: linking.isPending,
  });
  const known = conversationId !== null && customerId !== null;
  return (
    <form
      inert={linking.isPending}
      ref={form}
      method="post"
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setMissing(new Set(known ? [] : ["picked"]));
        if (known) {
          linking.mutate({ conversationId, customerId }, { onSuccess: onClose });
        }
      }}
    >
      <DialogHeader title={props.title} />
      {linking.isError && <NotSaved />}
      {props.children(missing.size > 0 ? "Este campo es obligatorio." : null)}
      <DialogFooter>
        <Button variant="outline" disabled={linking.isPending} onClick={() => leave(onClose)}>
          Cancelar
        </Button>
        <Button type="submit" pending={linking.isPending}>
          Vincular
        </Button>
      </DialogFooter>
    </form>
  );
}

/** From a customer's page: finds a conversation of theirs among those that are nobody's. */
export const LinkConversationDialog = (props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customerId: string;
}) => (
  <Dialog open={props.open} onOpenChange={props.onOpenChange}>
    <DialogContent>
      <LinkConversation customerId={props.customerId} onClose={() => props.onOpenChange(false)} />
    </DialogContent>
  </Dialog>
);

function LinkConversation(props: { customerId: string; onClose: () => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const { data, isError } = useQuery(
    conversationsQuery({ filter: "all", search: "", limit: 100_000 }),
  );
  return (
    <LinkForm title="Vincular una conversación" conversationId={picked} {...props}>
      {(problem) => (
        <RecordCombobox
          autoFocus
          problem={problem}
          label="Conversación"
          placeholder="Buscar por nombre o teléfono"
          none="Ninguna conversación sin cliente coincide con la búsqueda."
          records={data?.conversations
            .filter(({ customer }) => customer === null)
            .map(({ id, name, phone }) => ({
              value: id,
              label: contactLabel({ name, phone }),
              detail: name === null || phone === null ? null : phoneLabel(phone),
            }))}
          isError={isError}
          value={picked}
          onPick={setPicked}
        />
      )}
    </LinkForm>
  );
}
