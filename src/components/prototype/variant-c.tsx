import { Link, useNavigate } from "@tanstack/react-router";
import { CarIcon, FileTextIcon, MessageCircleIcon, PlusIcon, UserIcon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { PageHeader } from "#/components/page-header.tsx";
import {
  chatOwner,
  customerOf,
  linkChat,
  linkVehicle,
  newQuote,
  useWorld,
} from "#/components/prototype/data.ts";
import type { Quote } from "#/components/prototype/data.ts";
import {
  CustomerForm,
  LineEditor,
  LineTable,
  MessagePreview,
  New,
  Picker,
  QuoteActions,
  SearchBox,
  StatusBadge,
  Total,
  ValidDays,
  VehicleChoice,
  VehicleForm,
  nameOf,
  partsOf,
  statusLabels,
  totalOf,
  useWhom,
} from "#/components/prototype/parts.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Sheet, SheetContent, SheetHeader } from "#/components/ui/sheet.tsx";
import { searcher } from "#/lib/search-text.ts";

// PROTOTYPE, variant C: the chat keeps its width. A strip under its header names the customer,
// the vehicles and the last quote, and each opens a sheet over the page to work in. A customer's
// page is one column with everything in it, vehicles included; quotes are grouped by status.

type Opened = { kind: "customer" | "vehicle" } | { kind: "quote"; id: string } | null;

function QuoteSheet(props: { id: string; onOpen: (id: string) => void }) {
  const { quotes, vehicles } = useWorld();
  const quote = quotes.find(({ id }) => id === props.id);
  if (!quote) {
    return null;
  }
  const vehicle = vehicles.find(({ id }) => id === quote.vehicleId);
  return (
    <>
      <SheetHeader title={`Presupuesto N° ${quote.number}`}>
        <div className="flex items-center gap-2">
          <StatusBadge status={quote.status} />
          {quote.status !== "draft" && vehicle && (
            <span className="text-muted-foreground">{nameOf(vehicle)}</span>
          )}
        </div>
      </SheetHeader>
      <div className="flex flex-col gap-4 overflow-y-auto p-4 pt-0">
        {quote.status === "draft" && <VehicleChoice quote={quote} />}
        {quote.status === "draft" ? <LineEditor quote={quote} /> : <LineTable quote={quote} />}
        {quote.status === "draft" && <ValidDays quote={quote} />}
        <Total quote={quote} />
        <div className="flex flex-col gap-2">
          <h3 className="text-muted-foreground flex items-center gap-2 text-xs">
            Así le llega <New />
          </h3>
          <MessagePreview quote={quote} />
        </div>
        <QuoteActions quote={quote} onDuplicated={props.onOpen} />
      </div>
    </>
  );
}

function CustomerSheet({ chat, onDone }: { chat: string; onDone: () => void }) {
  const from = useWorld();
  const [isNew, setIsNew] = useState(false);
  const customer = from.customers.find(({ id }) => id === chatOwner(from, chat));
  const link = (id: string) => {
    linkChat(chat, id);
    onDone();
  };
  return (
    <>
      <SheetHeader title={customer ? customer.name : `¿Quién es ${chat}?`} />
      <div className="flex flex-col gap-4 overflow-y-auto p-4 pt-0">
        {customer || isNew ? (
          <CustomerForm
            start={customer ?? { name: chat, phone: "+54 9 11 0000-0101" }}
            onSaved={link}
            onCancel={onDone}
          />
        ) : (
          <Picker kind="customer" onPick={link} onNew={() => setIsNew(true)} onCancel={onDone} />
        )}
        {customer && (
          <Button variant="ghost" className="self-start" onClick={() => linkChat(chat, null)}>
            Desvincular de esta conversación
          </Button>
        )}
      </div>
    </>
  );
}

function VehicleSheet({ customerId, onDone }: { customerId: string; onDone: () => void }) {
  const { vehicles } = useWorld();
  const [isNew, setIsNew] = useState(false);
  const theirs = vehicles.filter(({ customers }) => customers.includes(customerId));
  return (
    <>
      <SheetHeader title="Vehículos" />
      <div className="flex flex-col gap-4 overflow-y-auto p-4 pt-0">
        {theirs.map((one) => (
          <div key={one.id} className="flex items-center justify-between gap-2 text-sm">
            <span>
              {nameOf(one)}
              <span className="text-muted-foreground block">
                {[one.engine, one.licencePlate].filter(Boolean).join(" · ")}
              </span>
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => linkVehicle(one.id, customerId, false)}
            >
              Desvincular
            </Button>
          </div>
        ))}
        {isNew ? (
          <VehicleForm
            start={{ customers: [customerId] }}
            onSaved={() => setIsNew(false)}
            onCancel={() => setIsNew(false)}
          />
        ) : (
          <Picker
            kind="vehicle"
            except={theirs.map(({ id }) => id)}
            onNew={() => setIsNew(true)}
            onPick={(id) => linkVehicle(id, customerId, true)}
            onCancel={onDone}
          />
        )}
      </div>
    </>
  );
}

export function StripC({ chat }: { chat: string }) {
  const from = useWorld();
  const [opened, setOpened] = useState<Opened>(null);
  const customer = from.customers.find(({ id }) => id === chatOwner(from, chat));
  const vehicles = from.vehicles.filter((one) => customer && one.customers.includes(customer.id));
  const quotes = from.quotes.filter(
    (quote) => quote.chat === chat || (customer && customerOf(from, quote)?.id === customer.id),
  );
  const close = () => setOpened(null);
  return (
    <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b px-2 py-1.5">
      <Button size="sm" variant="outline" pill onClick={() => setOpened({ kind: "customer" })}>
        <UserIcon aria-hidden /> {customer?.name ?? "Vincular un cliente"}
      </Button>
      {customer && (
        <Button size="sm" variant="outline" pill onClick={() => setOpened({ kind: "vehicle" })}>
          <CarIcon aria-hidden />
          {vehicles.length === 1 ? vehicles.map(nameOf) : `${vehicles.length} vehículos`}
        </Button>
      )}
      {quotes.slice(0, 2).map((quote) => (
        <Button
          key={quote.id}
          size="sm"
          variant="outline"
          pill
          onClick={() => setOpened({ kind: "quote", id: quote.id })}
        >
          <FileTextIcon aria-hidden /> N° {quote.number} · {statusLabels[quote.status].label}
        </Button>
      ))}
      <Button
        size="sm"
        variant="ghost"
        pill
        onClick={() => setOpened({ kind: "quote", id: newQuote({ chat }) })}
      >
        <PlusIcon aria-hidden /> Presupuesto
      </Button>
      <New />
      <Sheet open={opened !== null} onOpenChange={(open) => !open && close()}>
        <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-2xl">
          {opened?.kind === "customer" && <CustomerSheet chat={chat} onDone={close} />}
          {opened?.kind === "vehicle" && customer && (
            <VehicleSheet customerId={customer.id} onDone={close} />
          )}
          {opened?.kind === "quote" && (
            <QuoteSheet id={opened.id} onOpen={(id) => setOpened({ kind: "quote", id })} />
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

const Column = (props: { title: string; children: ReactNode }) => (
  <>
    <PageHeader title={props.title} />
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4 pb-20">{props.children}</div>
  </>
);

/** Customers and vehicles are found in one place: who has it, or what they have. */
export function DirectoryC() {
  const { customers, vehicles } = useWorld();
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const navigate = useNavigate();
  const holds = searcher(search);
  return (
    <Column title="Clientes y vehículos">
      <SearchBox
        label="Buscar cliente o vehículo"
        placeholder="Nombre, teléfono, CUIT, modelo o patente"
        value={search}
        onChange={setSearch}
      />
      {adding ? (
        <CustomerForm
          columns
          onCancel={() => setAdding(false)}
          onSaved={(id) => void navigate({ to: "/clientes/$id", params: { id } })}
        />
      ) : (
        <Button variant="outline" className="self-start" onClick={() => setAdding(true)}>
          <PlusIcon aria-hidden /> Nuevo cliente
        </Button>
      )}
      <ul className="flex flex-col divide-y rounded-xl border">
        {customers
          .map((one) => ({
            ...one,
            cars: vehicles.filter(({ customers: owners }) => owners.includes(one.id)),
          }))
          .filter(({ name, phone, taxId, cars }) =>
            holds({
              texts: [name, ...cars.flatMap((car) => [nameOf(car), car.licencePlate])],
              numbers: [phone, taxId],
            }),
          )
          .map(({ id, name, phone, cars }) => (
            <li key={id}>
              <Link
                to="/clientes/$id"
                params={{ id }}
                className="hover:bg-muted flex flex-col gap-1.5 p-3 text-sm"
              >
                <span className="flex justify-between gap-2">
                  <span className="font-medium">{name}</span>
                  <span className="text-muted-foreground">{phone}</span>
                </span>
                {cars.map((car) => (
                  <span key={car.id} className="text-muted-foreground flex items-center gap-1.5">
                    <CarIcon aria-hidden className="size-3.5" /> {nameOf(car)}
                    {car.licencePlate && ` · ${car.licencePlate}`}
                  </span>
                ))}
              </Link>
            </li>
          ))}
      </ul>
    </Column>
  );
}

const QuoteLinkC = ({ quote, whom = false }: { quote: Quote; whom?: boolean }) => {
  const name = useWhom(quote);
  return (
    <Link
      to="/presupuestos/$id"
      params={{ id: quote.id }}
      className="hover:bg-muted flex items-center gap-3 rounded-lg border p-3 text-sm"
    >
      <span className="min-w-0 flex-1">
        <span className="font-medium">
          N° {quote.number}
          {whom && ` · ${name}`}
        </span>
        <span className="text-muted-foreground block truncate">{partsOf(quote)}</span>
      </span>
      <span className="text-end">
        <span className="block tabular-nums">{totalOf(quote)}</span>
        {whom ? (
          <span className="text-muted-foreground text-xs">{quote.day}</span>
        ) : (
          <StatusBadge status={quote.status} />
        )}
      </span>
    </Link>
  );
};

export function CustomerC({ id }: { id: string }) {
  const from = useWorld();
  const navigate = useNavigate();
  const [sheet, setSheet] = useState<"customer" | "vehicles" | null>(null);
  const customer = from.customers.find((one) => one.id === id);
  if (!customer) {
    return <Column title="Clientes y vehículos">No encontramos este cliente.</Column>;
  }
  const facts = [
    customer.phone,
    customer.email,
    customer.deliveryAddress,
    [customer.legalName, customer.taxId, customer.ivaCondition].filter(Boolean).join(" · "),
  ].filter(Boolean);
  return (
    <Column title={customer.name}>
      <div className="flex items-start justify-between gap-4">
        <ul className="text-sm">
          {facts.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
        <Button variant="outline" size="sm" onClick={() => setSheet("customer")}>
          Editar
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        {from.vehicles
          .filter((one) => one.customers.includes(id))
          .map((one) => (
            <Button key={one.id} variant="secondary" pill onClick={() => setSheet("vehicles")}>
              <CarIcon aria-hidden /> {nameOf(one)}
            </Button>
          ))}
        <Button variant="ghost" pill onClick={() => setSheet("vehicles")}>
          <PlusIcon aria-hidden /> Vehículo
        </Button>
        {from.chats
          .filter((chat) => chat.customerId === id)
          .map(({ name }) => (
            <Button key={name} variant="secondary" pill render={<Link to="/conversaciones" />}>
              <MessageCircleIcon aria-hidden /> {name}
            </Button>
          ))}
      </div>
      <Button
        className="self-start"
        onClick={() =>
          void navigate({
            to: "/presupuestos/$id",
            params: { id: newQuote({ customerId: id }) },
          })
        }
      >
        <PlusIcon aria-hidden /> Nuevo presupuesto
      </Button>
      {from.quotes
        .filter((quote) => customerOf(from, quote)?.id === id)
        .map((quote) => (
          <QuoteLinkC key={quote.id} quote={quote} />
        ))}
      <Sheet open={sheet !== null} onOpenChange={(open) => !open && setSheet(null)}>
        <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
          {sheet === "customer" && (
            <>
              <SheetHeader title={customer.name} />
              <div className="overflow-y-auto p-4 pt-0">
                <CustomerForm
                  start={customer}
                  onSaved={() => setSheet(null)}
                  onCancel={() => setSheet(null)}
                />
              </div>
            </>
          )}
          {sheet === "vehicles" && <VehicleSheet customerId={id} onDone={() => setSheet(null)} />}
        </SheetContent>
      </Sheet>
    </Column>
  );
}

/** The quotes by status, those that wait for somebody first; one opens in a sheet over them. */
export function QuotesC({ id }: { id?: string }) {
  const { quotes } = useWorld();
  const navigate = useNavigate();
  return (
    <Column title="Presupuestos">
      {(["draft", "sent", "accepted", "rejected"] as const).map((status) => {
        const some = quotes.filter((quote) => quote.status === status);
        return (
          some.length > 0 && (
            <section key={status} className="flex flex-col gap-2">
              <h2 className="text-muted-foreground text-xs font-medium">
                {statusLabels[status].label} · {some.length}
              </h2>
              {some.map((quote) => (
                <QuoteLinkC key={quote.id} whom quote={quote} />
              ))}
            </section>
          )
        );
      })}
      <Sheet
        open={id !== undefined}
        onOpenChange={(open) => !open && void navigate({ to: "/presupuestos" })}
      >
        <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-2xl">
          {id !== undefined && (
            <QuoteSheet
              id={id}
              onOpen={(copy) => void navigate({ to: "/presupuestos/$id", params: { id: copy } })}
            />
          )}
        </SheetContent>
      </Sheet>
    </Column>
  );
}
