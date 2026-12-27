import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import {
  CalendarClockIcon,
  CalendarIcon,
  CarIcon,
  CircleAlertIcon,
  SendIcon,
  TriangleAlertIcon,
  UsersIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { LineEditor, LineTable } from "#/components/quotes/line-editor.tsx";
import {
  AnswerButtons,
  DraftMenu,
  SendButton,
  useQuoteActions,
} from "#/components/quotes/quote-actions.tsx";
import { StatusBadge, quoteRow } from "#/components/quotes/quote-table.tsx";
import { Optional, RecordLink } from "#/components/records/parts.tsx";
import { Facts, MissingRecord, RecordCard, RecordPage } from "#/components/records/record-page.tsx";
import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Field, FieldDescription, FieldLabel } from "#/components/ui/field.tsx";
import { Input } from "#/components/ui/input.tsx";
import { Select, SelectContent, SelectItem, SelectTrigger } from "#/components/ui/select.tsx";
import { useQuoteDraft } from "#/hooks/use-quote-draft.ts";
import { vehiclesQuery } from "#/lib/customer-queries.ts";
import { statusLabel } from "#/lib/inbox-copy.ts";
import { totalLabel, whomOf, whyNotSent } from "#/lib/quote-copy.ts";
import { quoteQuery } from "#/lib/quote-queries.ts";
import type { OpenQuote } from "#/lib/quote-queries.ts";
import { quoteText } from "#/lib/quote-text.ts";
import { quoteTotal } from "#/lib/quotes.ts";
import { vehicleName } from "#/lib/vehicles.ts";

export function QuotePage({ quoteId }: { quoteId: string }) {
  const { data } = useSuspenseQuery(quoteQuery(quoteId));
  if (!data) {
    return <MissingRecord title="Presupuestos">No encontramos este presupuesto.</MissingRecord>;
  }
  return data.quote.status === "draft" ? <DraftPage open={data} /> : <SentPage open={data} />;
}

const parent = { label: "Presupuestos", to: "/presupuestos" } as const;

/** Written on its page and not in a dialog: a quote's lines are a list. */
function DraftPage({ open }: { open: OpenQuote }) {
  const { quote, readAt } = open;
  const draft = useQuoteDraft(open);
  const actions = useQuoteActions(quote.id);
  const { data: vehicles } = useQuery(vehiclesQuery());
  const why = whyNotSent(open);
  const isSettled = !draft.isWaiting && draft.wrong.size === 0;
  const lines = draft.content?.lines ?? [];
  const total = draft.content && quoteTotal(lines);
  // The quote's own as it was read with it: what is sent is what the message shows.
  const { vehicleId } = draft.written;
  const vehicle =
    quote.vehicle?.id === vehicleId
      ? quote.vehicle
      : (vehicles?.find(({ id }) => id === vehicleId) ?? null);
  return (
    <RecordPage
      title={<Heading number={quote.number} />}
      parent={parent}
      status={<StatusBadge status={quote.status} />}
      actions={
        <>
          <DraftMenu number={quote.number} actions={actions} />
          <SendButton open={open} canSend={why === null && isSettled} actions={actions} />
        </>
      }
      mainFirst
      alert={
        <>
          {actions.error && <Failed>{actions.error}</Failed>}
          {why !== null && (
            <Alert variant="warning">
              <TriangleAlertIcon aria-hidden />
              <AlertTitle>Todavía no se puede enviar</AlertTitle>
              <AlertDescription>
                {why}
                {open.unready === "anotherCustomersVehicle" && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2 flex"
                    onClick={() => draft.edit({})}
                  >
                    Dejarlo sin vehículo
                  </Button>
                )}
              </AlertDescription>
            </Alert>
          )}
        </>
      }
      side={
        <>
          <RecordCard title="Datos">
            <Facts facts={[whomFact(open), dayFact(open)]} />
            <div className="flex flex-col gap-4 pt-3">
              <VehicleChoice
                customerId={quote.customer?.id ?? null}
                value={draft.written.vehicleId}
                onPick={(vehicleId) => draft.edit({ vehicleId })}
              />
              <Field
                orientation="horizontal"
                className="w-auto"
                invalid={draft.wrong.has("validDays")}
              >
                <FieldLabel>Válido por</FieldLabel>
                <Input
                  className="w-14"
                  inputMode="numeric"
                  value={draft.written.validDays}
                  onValueChange={(validDays) => draft.edit({ validDays })}
                />
                <span className="text-sm">días</span>
              </Field>
            </div>
          </RecordCard>
          <RecordCard title="Mensaje">
            {draft.content === null || total === null || lines.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                Cuando tenga todos los precios, acá vas a ver el mensaje.
              </p>
            ) : (
              <MessagePreview
                text={quoteText({
                  number: quote.number,
                  vehicle,
                  ...draft.content,
                  sentAt: readAt,
                })}
              />
            )}
          </RecordCard>
        </>
      }
    >
      <RecordCard title="Repuestos">
        <div className="flex flex-col gap-4">
          <LineEditor draft={draft} />
          <Total label={totalLabel(total, lines)} />
        </div>
      </RecordCard>
    </RecordPage>
  );
}

/** What the customer was told, which no longer changes, and what became of it. */
function SentPage({ open }: { open: OpenQuote }) {
  const { quote } = open;
  const { vehicle, message } = quote;
  const actions = useQuoteActions(quote.id);
  return (
    <RecordPage
      title={<Heading number={quote.number} />}
      parent={parent}
      status={<StatusBadge status={quote.status} />}
      actions={<AnswerButtons status={quote.status} actions={actions} />}
      mainFirst
      alert={
        <>
          {actions.error && <Failed>{actions.error}</Failed>}
          {message?.status === "failed" && (
            <Failed>El mensaje no salió: el cliente no lo recibió. Duplicalo para mandarlo.</Failed>
          )}
        </>
      }
      side={
        <>
          <RecordCard title="Datos">
            <Facts
              facts={[
                whomFact(open),
                {
                  icon: CarIcon,
                  label: "Vehículo",
                  missing: "Sin vehículo",
                  value: vehicle && (
                    <RecordLink to="/vehiculos/$id" params={{ id: vehicle.id }}>
                      {vehicleName(vehicle)}
                    </RecordLink>
                  ),
                },
                {
                  icon: CalendarClockIcon,
                  label: "Validez",
                  value: `Válido por ${quote.validDays} ${quote.validDays === 1 ? "día" : "días"}`,
                },
                dayFact(open),
                ...(message?.status
                  ? [
                      {
                        icon: SendIcon,
                        label: "Mensaje",
                        value: statusLabel(message.status, message.error),
                      },
                    ]
                  : []),
              ]}
            />
          </RecordCard>
          {quote.sentText !== null && (
            <RecordCard title="Mensaje">
              <MessagePreview text={quote.sentText} />
            </RecordCard>
          )}
        </>
      }
    >
      <RecordCard title="Repuestos">
        <div className="flex flex-col gap-4">
          <LineTable lines={quote.lines} />
          <Total label={totalLabel(quote.total, quote.lines)} />
        </div>
      </RecordCard>
    </RecordPage>
  );
}

/** On a phone the number alone shows: its badge and buttons leave no room for more. */
const Heading = ({ number }: { number: number }) => (
  <>
    <span className="max-sm:sr-only">Presupuesto</span> N° {number}
  </>
);

const Failed = ({ children }: { children: ReactNode }) => (
  <Alert variant="destructive">
    <CircleAlertIcon aria-hidden />
    <AlertTitle>{children}</AlertTitle>
  </Alert>
);

const whomFact = ({ quote }: OpenQuote) => ({
  icon: UsersIcon,
  label: "Cliente",
  value: quote.customer ? (
    <RecordLink to="/clientes/$id" params={{ id: quote.customer.id }}>
      {quote.customer.name}
    </RecordLink>
  ) : (
    whomOf(quote)
  ),
});

const dayFact = ({ quote, readAt }: OpenQuote) => ({
  icon: CalendarIcon,
  label: "Fecha",
  value: quoteRow(quote, readAt).day,
});

const Total = ({ label }: { label: string }) => (
  <div className="flex items-baseline justify-between gap-4 border-t pt-3">
    <span className="text-muted-foreground text-sm">Total, IVA incluido</span>
    <span className="text-lg font-semibold tabular-nums">{label}</span>
  </div>
);

/** What it is for: one of its customer's vehicles. */
function VehicleChoice(props: {
  customerId: string | null;
  value: string | null;
  onPick: (vehicleId: string | null) => void;
}) {
  const { data: vehicles = [] } = useQuery(vehiclesQuery());
  const items = [
    { value: "", label: "Sin vehículo" },
    ...vehicles
      .filter(({ customer }) => customer.id === props.customerId)
      .map((vehicle) => ({ value: vehicle.id, label: vehicleName(vehicle) })),
  ];
  return (
    <Field>
      <FieldLabel>
        Vehículo
        <Optional />
      </FieldLabel>
      {props.customerId === null ? (
        <FieldDescription>
          Para elegirlo, primero vinculá la conversación a un cliente.
        </FieldDescription>
      ) : (
        <Select
          value={props.value ?? ""}
          onValueChange={(value) => props.onPick(value || null)}
          items={items}
        >
          <SelectTrigger className="w-full" />
          <SelectContent>
            {items.map(({ value, label }) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </Field>
  );
}

/** The message as WhatsApp shows it: a line between asterisks is in bold. */
const MessagePreview = ({ text }: { text: string }) => (
  <div className="bg-secondary self-start rounded-2xl rounded-ee-sm px-3 py-2 text-sm wrap-anywhere whitespace-pre-wrap">
    {text.split("\n").map((line, index, all) => {
      const bold = /^\*(.+)\*$/.exec(line)?.[1];
      return (
        <span key={`${index}-${line}`}>
          {bold ? <strong>{bold}</strong> : line}
          {index < all.length - 1 && "\n"}
        </span>
      );
    })}
  </div>
);
