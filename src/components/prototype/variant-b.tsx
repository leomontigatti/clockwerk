import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeftIcon, PanelRightIcon, PlusIcon, UnlinkIcon } from "lucide-react";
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
  totalOf,
  useWhom,
} from "#/components/prototype/parts.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Sheet, SheetContent, SheetHeader, SheetTrigger } from "#/components/ui/sheet.tsx";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group.tsx";
import { searcher } from "#/lib/search-text.ts";

// PROTOTYPE, variant B: the work happens beside the chat. A wide panel with three tabs holds the
// customer's form, the vehicles and the quote editor, so nobody leaves the conversation. The
// menu's screens are the same panel, beside a list like the inbox's.

type Tab = "customer" | "vehicles" | "quotes";

function Tabs(props: { value: Tab; onChange: (tab: Tab) => void; counts: Record<Tab, number> }) {
  const labels = { customer: "Cliente", vehicles: "Vehículos", quotes: "Presupuestos" };
  const tabs = ["quotes", "customer", "vehicles"] as const;
  return (
    <ToggleGroup
      aria-label="Qué ver"
      size="sm"
      deselectable={false}
      value={[props.value]}
      onValueChange={(value) => {
        const next = tabs.find((tab) => value.includes(tab));
        if (next) {
          props.onChange(next);
        }
      }}
    >
      {tabs.map((tab) => (
        <ToggleGroupItem key={tab} value={tab}>
          {labels[tab]}
          {props.counts[tab] > 0 && ` ${props.counts[tab]}`}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

const QuoteButton = ({ quote, onOpen }: { quote: Quote; onOpen: () => void }) => (
  <Button
    variant="outline"
    className="h-auto w-full flex-col items-stretch gap-1 p-3 text-start font-normal"
    onClick={onOpen}
  >
    <span className="flex justify-between gap-2">
      <span className="font-medium">N° {quote.number}</span>
      <StatusBadge status={quote.status} />
    </span>
    <span className="text-muted-foreground truncate">{partsOf(quote)}</span>
    <span className="flex justify-between">
      <span className="tabular-nums">{totalOf(quote)}</span>
      <span className="text-muted-foreground">{quote.day}</span>
    </span>
  </Button>
);

function QuotePanel(props: { quote: Quote; onBack: () => void; onOpen: (id: string) => void }) {
  const { quote } = props;
  const { vehicles } = useWorld();
  const vehicle = vehicles.find(({ id }) => id === quote.vehicleId);
  const whom = useWhom(quote);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Volver a los presupuestos"
          onClick={props.onBack}
        >
          <ArrowLeftIcon aria-hidden />
        </Button>
        <h3 className="flex-1 text-sm font-medium">Presupuesto N° {quote.number}</h3>
        <StatusBadge status={quote.status} />
      </div>
      <p className="text-muted-foreground text-sm">
        Para {whom}
        {quote.status !== "draft" && vehicle && ` · ${nameOf(vehicle)}`}
      </p>
      {quote.status === "draft" ? (
        <>
          <VehicleChoice quote={quote} />
          <LineEditor stacked quote={quote} />
          <ValidDays quote={quote} />
        </>
      ) : (
        <LineTable quote={quote} />
      )}
      <Total quote={quote} />
      <QuoteActions quote={quote} onDuplicated={props.onOpen} />
    </div>
  );
}

/** All that is known of whom the conversation is with, or of a customer, to read and to change. */
function Panel(props: { chat?: string; customerId?: string }) {
  const from = useWorld();
  const [tab, setTab] = useState<Tab>("quotes");
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState<"no" | "pick" | "new">("no");
  const chat = props.chat ?? null;
  const customerId = props.customerId ?? chatOwner(from, chat);
  const customer = from.customers.find(({ id }) => id === customerId);
  const vehicles = from.vehicles.filter((one) => customer && one.customers.includes(customer.id));
  const quotes = from.quotes.filter(
    (quote) =>
      (chat !== null && quote.chat === chat) ||
      (customer && customerOf(from, quote)?.id === customer.id),
  );
  const open = quotes.find(({ id }) => id === openId);
  const done = () => setAdding("no");
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b p-2">
        <Tabs
          value={tab}
          counts={{ customer: 0, vehicles: vehicles.length, quotes: quotes.length }}
          onChange={(next) => {
            setTab(next);
            done();
          }}
        />
      </div>
      <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4 pb-20">
        {tab === "quotes" &&
          (open ? (
            <QuotePanel quote={open} onBack={() => setOpenId(null)} onOpen={setOpenId} />
          ) : (
            <>
              <Button
                className="self-start"
                onClick={() => setOpenId(newQuote(chat === null ? { customerId } : { chat }))}
              >
                <PlusIcon aria-hidden /> Nuevo presupuesto
              </Button>
              {quotes.map((quote) => (
                <QuoteButton key={quote.id} quote={quote} onOpen={() => setOpenId(quote.id)} />
              ))}
            </>
          ))}
        {tab === "customer" &&
          (customer ? (
            <>
              <CustomerForm
                key={customer.id}
                start={customer}
                onSaved={() => setTab("quotes")}
                onCancel={() => setTab("quotes")}
              />
              {chat !== null && (
                <Button variant="ghost" className="self-start" onClick={() => linkChat(chat, null)}>
                  <UnlinkIcon aria-hidden /> Desvincular de esta conversación
                </Button>
              )}
            </>
          ) : (
            chat !== null &&
            (adding === "new" ? (
              <CustomerForm
                start={{ name: chat, phone: "+54 9 11 0000-0101" }}
                onCancel={done}
                onSaved={(id) => {
                  linkChat(chat, id);
                  done();
                }}
              />
            ) : (
              <>
                <p className="text-muted-foreground text-sm">
                  Esta conversación todavía no es de ningún cliente.
                </p>
                <Picker
                  kind="customer"
                  onCancel={() => setTab("quotes")}
                  onNew={() => setAdding("new")}
                  onPick={(id) => linkChat(chat, id)}
                />
              </>
            ))
          ))}
        {tab === "vehicles" &&
          (customer ? (
            <>
              {adding === "no" && (
                <Button className="self-start" onClick={() => setAdding("pick")}>
                  <PlusIcon aria-hidden /> Agregar un vehículo
                </Button>
              )}
              {adding === "pick" && (
                <Picker
                  kind="vehicle"
                  except={vehicles.map(({ id }) => id)}
                  onCancel={done}
                  onNew={() => setAdding("new")}
                  onPick={(id) => {
                    linkVehicle(id, customer.id, true);
                    done();
                  }}
                />
              )}
              {adding === "new" && (
                <VehicleForm start={{ customers: [customer.id] }} onSaved={done} onCancel={done} />
              )}
              {vehicles.map((one) => (
                <div key={one.id} className="flex items-start gap-2 rounded-lg border p-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{nameOf(one)}</p>
                    <p className="text-muted-foreground wrap-anywhere">
                      {[one.engine, one.licencePlate, one.vin].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Desvincular ${nameOf(one)}`}
                    onClick={() => linkVehicle(one.id, customer.id, false)}
                  >
                    <UnlinkIcon aria-hidden />
                  </Button>
                </div>
              ))}
            </>
          ) : (
            <p className="text-muted-foreground text-sm">Vinculá primero un cliente.</p>
          ))}
      </div>
    </div>
  );
}

export const BesideB = ({ chat }: { chat: string }) => (
  <aside
    aria-label="Cliente y presupuestos"
    className="hidden w-[26rem] shrink-0 flex-col border-l lg:flex"
  >
    <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4 text-sm font-medium">
      Trabajar con {chat} <New />
    </header>
    <Panel key={chat} chat={chat} />
  </aside>
);

/** Where there is no room for both, the panel covers the chat. */
export const HeaderB = ({ chat }: { chat: string }) => (
  <Sheet>
    <Button
      variant="ghost"
      size="icon"
      className="lg:hidden"
      aria-label="Ver cliente y presupuestos"
      render={<SheetTrigger />}
    >
      <PanelRightIcon aria-hidden />
    </Button>
    <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
      <SheetHeader title={chat} />
      <Panel chat={chat} />
    </SheetContent>
  </Sheet>
);

/** A list like the inbox's, and beside it what is picked in it. */
function TwoPanes(props: { title: string; isOpen: boolean; list: ReactNode; children: ReactNode }) {
  return (
    <div className="flex h-svh min-h-0 md:h-[calc(100svh-1rem)]">
      <section
        aria-label={props.title}
        className={`flex w-full flex-col md:w-80 md:shrink-0 md:border-r ${props.isOpen ? "max-md:hidden" : ""}`}
      >
        <PageHeader title={props.title} />
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">{props.list}</div>
      </section>
      <section className={`flex min-w-0 flex-1 flex-col ${props.isOpen ? "" : "max-md:hidden"}`}>
        {props.children}
      </section>
    </div>
  );
}

const row =
  "hover:bg-muted aria-[current=page]:bg-muted flex flex-col rounded-lg px-3 py-2 text-sm";

export function CustomersB({ id }: { id?: string }) {
  const { customers, vehicles } = useWorld();
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const navigate = useNavigate();
  const customer = customers.find((one) => one.id === id);
  const holds = searcher(search);
  return (
    <TwoPanes
      title="Clientes"
      isOpen={id !== undefined || adding}
      list={
        <>
          <SearchBox
            label="Buscar cliente"
            placeholder="Nombre, teléfono, CUIT o vehículo"
            value={search}
            onChange={setSearch}
          />
          <Button variant="outline" onClick={() => setAdding(true)}>
            <PlusIcon aria-hidden /> Nuevo cliente
          </Button>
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
            .map(({ id: one, name, phone, cars }) => (
              <Link key={one} to="/clientes/$id" params={{ id: one }} className={row}>
                <span className="font-medium">{name}</span>
                <span className="text-muted-foreground truncate">
                  {[phone, ...cars.map(nameOf)].join(" · ")}
                </span>
              </Link>
            ))}
        </>
      }
    >
      {adding ? (
        <div className="max-w-2xl p-4">
          <CustomerForm
            columns
            onCancel={() => setAdding(false)}
            onSaved={(one) => {
              setAdding(false);
              void navigate({ to: "/clientes/$id", params: { id: one } });
            }}
          />
        </div>
      ) : (
        customer && (
          <>
            <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4 text-sm font-medium">
              <Button
                variant="ghost"
                size="icon"
                className="md:hidden"
                aria-label="Volver a los clientes"
                render={<Link to="/clientes" />}
              >
                <ArrowLeftIcon aria-hidden />
              </Button>
              {customer.name}
            </header>
            <div className="flex min-h-0 max-w-2xl flex-1 flex-col">
              <Panel key={customer.id} customerId={customer.id} />
            </div>
          </>
        )
      )}
    </TwoPanes>
  );
}

const QuoteLink = ({ quote }: { quote: Quote }) => (
  <Link to="/presupuestos/$id" params={{ id: quote.id }} className={`${row} gap-1`}>
    <span className="flex justify-between gap-2">
      <span className="truncate font-medium">
        N° {quote.number} · {useWhom(quote)}
      </span>
      <StatusBadge status={quote.status} />
    </span>
    <span className="text-muted-foreground flex justify-between">
      <span>{totalOf(quote)}</span>
      <span>{quote.day}</span>
    </span>
  </Link>
);

export function QuotesB({ id }: { id?: string }) {
  const { quotes } = useWorld();
  const navigate = useNavigate();
  const open = quotes.find((one) => one.id === id);
  return (
    <TwoPanes
      title="Presupuestos"
      isOpen={id !== undefined}
      list={quotes.map((quote) => (
        <QuoteLink key={quote.id} quote={quote} />
      ))}
    >
      {open && (
        <div className="max-w-2xl overflow-y-auto p-4 pb-20">
          <QuotePanel
            quote={open}
            onBack={() => void navigate({ to: "/presupuestos" })}
            onOpen={(one) => void navigate({ to: "/presupuestos/$id", params: { id: one } })}
          />
        </div>
      )}
    </TwoPanes>
  );
}
