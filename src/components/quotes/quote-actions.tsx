import { useNavigate } from "@tanstack/react-router";
import { CheckIcon, CopyIcon, SendIcon, Trash2Icon, UndoIcon, XIcon } from "lucide-react";
import { useState } from "react";

import { ActionsMenu, HeaderButton } from "#/components/records/record-page.tsx";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTrigger,
} from "#/components/ui/alert-dialog.tsx";
import { Button } from "#/components/ui/button.tsx";
import { DropdownMenuItem } from "#/components/ui/dropdown-menu.tsx";
import { Field, FieldLabel } from "#/components/ui/field.tsx";
import { Select, SelectContent, SelectItem, SelectTrigger } from "#/components/ui/select.tsx";
import { useDialog } from "#/hooks/use-dialog.ts";
import { useSaving } from "#/hooks/use-saving.ts";
import { contactLabel } from "#/lib/inbox-copy.ts";
import type { OpenQuote } from "#/lib/quote-queries.ts";
import { pesos } from "#/lib/quotes.ts";
import type { QuoteStatus } from "#/lib/quotes.ts";
import {
  copyQuote,
  removeQuote,
  saveQuoteAnswer,
  sendQuoteMessage,
} from "#/server/quotes.functions.ts";

/** What can be done with a quote from its page's header; `error` says what could not. */
export function useQuoteActions(quoteId: string) {
  const navigate = useNavigate();
  // The page leaves before the lists read again: it would show a quote that is not there.
  const removing = useSaving("could not delete a quote", async () => {
    const removed = await removeQuote({ data: { quoteId } });
    if (removed.ok) {
      await navigate({ to: "/presupuestos" });
    }
    return removed;
  });
  const copying = useSaving("could not copy a quote", () => copyQuote({ data: { quoteId } }));
  const answering = useSaving("could not mark an answer", (status: Exclude<QuoteStatus, "draft">) =>
    saveQuoteAnswer({ data: { quoteId, status } }),
  );
  const sending = useSaving(
    "could not send a quote",
    (input: { conversationId: string; revision: string }) =>
      sendQuoteMessage({ data: { quoteId, ...input } }),
  );
  let error: string | null = null;
  if (sending.isError) {
    error = "No pudimos enviarlo. Fijate si alguien lo cambió, y probá de nuevo.";
  } else if (removing.isError || copying.isError || answering.isError) {
    error = "No pudimos hacer el cambio. Probá de nuevo.";
  }
  return {
    error,
    isPending: [removing, copying, answering, sending].some(({ isPending }) => isPending),
    remove: () => removing.mutate(undefined),
    copy: () =>
      copying.mutate(undefined, {
        onSuccess: (copy) =>
          void navigate({ to: "/presupuestos/$id", params: { id: copy.quoteId } }),
      }),
    answer: (status: Exclude<QuoteStatus, "draft">) => answering.mutate(status),
    send: (input: { conversationId: string; revision: string }) => sending.mutate(input),
  };
}

type Actions = ReturnType<typeof useQuoteActions>;

/** Only a draft goes: a quote sent stays as what the customer was told. */
export function DraftMenu({ number, actions }: { number: number; actions: Actions }) {
  const deleting = useDialog();
  return (
    <>
      <ActionsMenu>
        <DropdownMenuItem value="delete" variant="destructive" onClick={deleting.show}>
          <Trash2Icon aria-hidden /> Eliminar
        </DropdownMenuItem>
      </ActionsMenu>
      <AlertDialog {...deleting.shown}>
        <AlertDialogContent>
          <AlertDialogHeader
            title={`¿Eliminar el presupuesto N° ${number}?`}
            description="Es un borrador: nadie lo recibió. No se puede recuperar."
          />
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={actions.remove}>
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** Asks before it sends, and where to when its customer has more than one conversation. */
export function SendButton(props: { open: OpenQuote; canSend: boolean; actions: Actions }) {
  const { open, canSend, actions } = props;
  const { quote, destinations } = open;
  const [picked, setPicked] = useState<string | null>(null);
  /** What staff read when they were asked: a draft changed since does not go. */
  const [revision, setRevision] = useState(quote.revision);
  const to = destinations.find(({ id }) => id === picked) ?? destinations[0];
  const items = destinations.map((one) => ({ value: one.id, label: contactLabel(one) }));
  return (
    <AlertDialog onOpenChange={() => setRevision(quote.revision)}>
      <AlertDialogTrigger render={<Button disabled={!canSend || actions.isPending} />}>
        <SendIcon aria-hidden /> Enviar
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader
          title={`¿Enviar el presupuesto a ${to ? contactLabel(to) : ""}?`}
          description={`Le llega por WhatsApp, por ${pesos(quote.total ?? 0)}. Una vez enviado no se puede cambiar, solo duplicar.`}
        />
        {items.length > 1 && (
          <Field>
            <FieldLabel>Conversación</FieldLabel>
            <Select value={to?.id ?? null} onValueChange={setPicked} items={items}>
              <SelectTrigger className="w-full" />
              <SelectContent>
                {items.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            data-agent-confirm="Le manda el presupuesto al cliente"
            disabled={!canSend || !to}
            onClick={() => to && actions.send({ conversationId: to.id, revision })}
          >
            Enviar por WhatsApp
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** What to do with a quote already sent. */
export const AnswerButtons = ({ status, actions }: { status: QuoteStatus; actions: Actions }) => {
  const mark = (answer: Exclude<QuoteStatus, "draft">) => () => actions.answer(answer);
  const button = { variant: "outline", disabled: actions.isPending } as const;
  return (
    <>
      <HeaderButton {...button} icon={CopyIcon} label="Duplicar" onClick={actions.copy} />
      {status === "sent" ? (
        <>
          <HeaderButton {...button} icon={XIcon} label="Rechazado" onClick={mark("rejected")} />
          <HeaderButton
            icon={CheckIcon}
            label="Aceptado"
            disabled={actions.isPending}
            onClick={mark("accepted")}
          />
        </>
      ) : (
        <HeaderButton {...button} icon={UndoIcon} label="Deshacer" onClick={mark("sent")} />
      )}
    </>
  );
};
