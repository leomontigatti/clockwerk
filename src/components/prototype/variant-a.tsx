import { Link, useNavigate } from "@tanstack/react-router";
import { CarIcon, LinkIcon, PanelRightIcon, PencilIcon, PlusIcon, UnlinkIcon } from "lucide-react";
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
  Detail,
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
  totalOf,
  useWhom,
} from "#/components/prototype/parts.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Sheet, SheetContent, SheetHeader, SheetTrigger } from "#/components/ui/sheet.tsx";
import { searcher } from "#/lib/search-text.ts";

// PROTOTYPE, variant A: every record has a page of its own, reached from the menu. Beside a
// conversation there is a narrow column that sums the customer up and links to those pages.

function Card(props: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border p-4">
      <header className="flex min-h-8 items-center justify-between gap-2">
        <h2 className="text-sm font-medium">{props.title}</h2>
        {props.action}
      </header>
      {props.children}
    </section>
  );
}

function Table(props: { head: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-muted-foreground text-start">
          <tr>
            {props.head.map((title) => (
              <th key={title} className="px-3 py-2 text-start font-medium whitespace-nowrap">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">{props.children}</tbody>
      </table>
    </div>
  );
}

const cell = "px-3 py-2.5";

function Page(props: { title: string; children: ReactNode }) {
  return (
    <>
      <PageHeader title={props.title} />
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-4 pb-20">{props.children}</div>
    </>
  );
}

export function CustomersA() {
  const { customers, vehicles } = useWorld();
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const navigate = useNavigate();
  const holds = searcher(search);
  return (
    <Page title="Clientes">
      <div className="flex gap-2">
        <SearchBox
          label="Buscar cliente"
          placeholder="Buscar por nombre, teléfono o CUIT"
          value={search}
          onChange={setSearch}
        />
        <Button onClick={() => setAdding(true)}>
          <PlusIcon aria-hidden /> Nuevo cliente
        </Button>
      </div>
      {adding && (
        <Card title="Nuevo cliente">
          <CustomerForm
            columns
            onCancel={() => setAdding(false)}
            onSaved={(id) => void navigate({ to: "/clientes/$id", params: { id } })}
          />
        </Card>
      )}
      <div className="flex items-center gap-2 text-xs">
        Tabla <New />
      </div>
      <Table head={["Nombre", "Teléfono", "CUIT o DNI", "Vehículos"]}>
        {customers
          .filter(({ name, phone, taxId }) => holds({ texts: [name], numbers: [phone, taxId] }))
          .map(({ id, name, phone, taxId }) => (
            <tr key={id} className="hover:bg-muted/50">
              <td className={cell}>
                <Link to="/clientes/$id" params={{ id }} className="font-medium hover:underline">
                  {name}
                </Link>
              </td>
              <td className={`${cell} whitespace-nowrap`}>{phone}</td>
              <td className={`${cell} whitespace-nowrap`}>{taxId || "–"}</td>
              <td className={cell}>
                {vehicles
                  .filter((vehicle) => vehicle.customers.includes(id))
                  .map(nameOf)
                  .join(", ") || "–"}
              </td>
            </tr>
          ))}
      </Table>
    </Page>
  );
}

export function VehiclesA() {
  const { customers, vehicles } = useWorld();
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const navigate = useNavigate();
  const holds = searcher(search);
  return (
    <Page title="Vehículos">
      <div className="flex gap-2">
        <SearchBox
          label="Buscar vehículo"
          placeholder="Buscar por marca, modelo, patente o chasis"
          value={search}
          onChange={setSearch}
        />
        <Button onClick={() => setAdding(true)}>
          <PlusIcon aria-hidden /> Nuevo vehículo
        </Button>
      </div>
      {adding && (
        <Card title="Nuevo vehículo">
          <VehicleForm
            columns
            onCancel={() => setAdding(false)}
            onSaved={(id) => void navigate({ to: "/vehiculos/$id", params: { id } })}
          />
        </Card>
      )}
      <Table head={["Vehículo", "Motor", "Patente", "Clientes"]}>
        {vehicles
          .filter((one) =>
            holds({ texts: [nameOf(one), one.licencePlate, one.vin, one.engine], numbers: [] }),
          )
          .map((one) => (
            <tr key={one.id} className="hover:bg-muted/50">
              <td className={cell}>
                <Link
                  to="/vehiculos/$id"
                  params={{ id: one.id }}
                  className="font-medium hover:underline"
                >
                  {nameOf(one)}
                </Link>
              </td>
              <td className={cell}>{one.engine || "–"}</td>
              <td className={cell}>{one.licencePlate || "–"}</td>
              <td className={cell}>
                {customers
                  .filter(({ id }) => one.customers.includes(id))
                  .map(({ name }) => name)
                  .join(", ") || "–"}
              </td>
            </tr>
          ))}
      </Table>
    </Page>
  );
}

function QuoteTableRow({ quote }: { quote: Quote }) {
  const whom = useWhom(quote);
  return (
    <tr className="hover:bg-muted/50">
      <td className={cell}>
        <Link
          to="/presupuestos/$id"
          params={{ id: quote.id }}
          className="font-medium whitespace-nowrap hover:underline"
        >
          N° {quote.number}
        </Link>
      </td>
      <td className={cell}>
        <StatusBadge status={quote.status} />
      </td>
      <td className={cell}>{whom}</td>
      <td className={`${cell} text-muted-foreground max-w-64 truncate`}>{partsOf(quote)}</td>
      <td className={`${cell} whitespace-nowrap tabular-nums`}>{totalOf(quote)}</td>
      <td className={`${cell} text-muted-foreground whitespace-nowrap`}>{quote.day}</td>
    </tr>
  );
}

const QuoteTable = ({ quotes }: { quotes: Quote[] }) => (
  <Table head={["Número", "Estado", "Para", "Repuestos", "Total", "Fecha"]}>
    {quotes.map((quote) => (
      <QuoteTableRow key={quote.id} quote={quote} />
    ))}
  </Table>
);

export function QuotesA() {
  const { quotes } = useWorld();
  return (
    <Page title="Presupuestos">
      <QuoteTable quotes={quotes} />
    </Page>
  );
}

const NewQuoteButton = (props: { from: Parameters<typeof newQuote>[0]; small?: boolean }) => {
  const navigate = useNavigate();
  return (
    <Button
      size={props.small ? "sm" : "default"}
      variant={props.small ? "outline" : "default"}
      onClick={() =>
        void navigate({ to: "/presupuestos/$id", params: { id: newQuote(props.from) } })
      }
    >
      <PlusIcon aria-hidden /> Nuevo presupuesto
    </Button>
  );
};

export function CustomerA({ id }: { id: string }) {
  const from = useWorld();
  const customer = from.customers.find((one) => one.id === id);
  const [editing, setEditing] = useState(false);
  const [picking, setPicking] = useState<"no" | "pick" | "new">("no");
  if (!customer) {
    return <Page title="Clientes">No encontramos este cliente.</Page>;
  }
  const vehicles = from.vehicles.filter((one) => one.customers.includes(id));
  const chats = from.chats.filter((chat) => chat.customerId === id);
  return (
    <Page title={customer.name}>
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="flex flex-col gap-4">
          <Card
            title="Datos"
            action={
              <Button variant="ghost" size="sm" onClick={() => setEditing(!editing)}>
                <PencilIcon aria-hidden /> Editar
              </Button>
            }
          >
            {editing ? (
              <CustomerForm
                columns
                start={customer}
                onSaved={() => setEditing(false)}
                onCancel={() => setEditing(false)}
              />
            ) : (
              <dl className="grid gap-4 sm:grid-cols-2">
                <Detail label="Teléfono">{customer.phone}</Detail>
                <Detail label="Email">{customer.email || "–"}</Detail>
                <Detail label="Dirección de entrega">{customer.deliveryAddress || "–"}</Detail>
                <Detail label="Razón social">{customer.legalName || "–"}</Detail>
                <Detail label="CUIT o DNI">{customer.taxId || "–"}</Detail>
                <Detail label="Condición de IVA">{customer.ivaCondition || "–"}</Detail>
              </dl>
            )}
          </Card>
        </div>
        <div className="flex flex-col gap-4">
          <Card
            title="Vehículos"
            action={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Agregar un vehículo"
                onClick={() => setPicking("pick")}
              >
                <PlusIcon aria-hidden />
              </Button>
            }
          >
            {picking === "pick" && (
              <Picker
                kind="vehicle"
                except={vehicles.map((one) => one.id)}
                onCancel={() => setPicking("no")}
                onNew={() => setPicking("new")}
                onPick={(vehicleId) => {
                  linkVehicle(vehicleId, id, true);
                  setPicking("no");
                }}
              />
            )}
            {picking === "new" && (
              <VehicleForm
                start={{ customers: [id] }}
                onCancel={() => setPicking("no")}
                onSaved={() => setPicking("no")}
              />
            )}
            {vehicles.map((one) => (
              <div key={one.id} className="flex items-center gap-2 text-sm">
                <CarIcon aria-hidden className="size-4" />
                <Link
                  to="/vehiculos/$id"
                  params={{ id: one.id }}
                  className="min-w-0 flex-1 truncate hover:underline"
                >
                  {nameOf(one)}
                </Link>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Desvincular ${nameOf(one)}`}
                  onClick={() => linkVehicle(one.id, id, false)}
                >
                  <UnlinkIcon aria-hidden />
                </Button>
              </div>
            ))}
          </Card>
          <Card title="Conversaciones">
            {chats.length === 0 && (
              <p className="text-muted-foreground text-sm">
                Ninguna. Se vincula desde la conversación, cuando escriba.
              </p>
            )}
            {chats.map(({ name }) => (
              <Link key={name} to="/conversaciones" className="text-sm hover:underline">
                {name}
              </Link>
            ))}
          </Card>
        </div>
      </div>
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium">Presupuestos</h2>
        <NewQuoteButton small from={{ customerId: id }} />
      </div>
      <QuoteTable quotes={from.quotes.filter((quote) => customerOf(from, quote)?.id === id)} />
    </Page>
  );
}

export function VehicleA({ id }: { id: string }) {
  const { vehicles, customers, quotes } = useWorld();
  const [editing, setEditing] = useState(false);
  const [picking, setPicking] = useState(false);
  const vehicle = vehicles.find((one) => one.id === id);
  if (!vehicle) {
    return <Page title="Vehículos">No encontramos este vehículo.</Page>;
  }
  return (
    <Page title={nameOf(vehicle)}>
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
        <Card
          title="Datos"
          action={
            <Button variant="ghost" size="sm" onClick={() => setEditing(!editing)}>
              <PencilIcon aria-hidden /> Editar
            </Button>
          }
        >
          {editing ? (
            <VehicleForm
              columns
              start={vehicle}
              onSaved={() => setEditing(false)}
              onCancel={() => setEditing(false)}
            />
          ) : (
            <dl className="grid gap-4 sm:grid-cols-2">
              <Detail label="Motor o versión">{vehicle.engine || "–"}</Detail>
              <Detail label="Patente">{vehicle.licencePlate || "–"}</Detail>
              <Detail label="VIN o chasis">{vehicle.vin || "–"}</Detail>
            </dl>
          )}
        </Card>
        <Card
          title="Clientes"
          action={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Vincular un cliente"
              onClick={() => setPicking(true)}
            >
              <PlusIcon aria-hidden />
            </Button>
          }
        >
          {picking && (
            <Picker
              kind="customer"
              except={vehicle.customers}
              onCancel={() => setPicking(false)}
              onNew={() => setPicking(false)}
              onPick={(customerId) => {
                linkVehicle(id, customerId, true);
                setPicking(false);
              }}
            />
          )}
          {customers
            .filter((one) => vehicle.customers.includes(one.id))
            .map((one) => (
              <div key={one.id} className="flex items-center gap-2 text-sm">
                <Link
                  to="/clientes/$id"
                  params={{ id: one.id }}
                  className="min-w-0 flex-1 truncate hover:underline"
                >
                  {one.name}
                </Link>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Desvincular a ${one.name}`}
                  onClick={() => linkVehicle(id, one.id, false)}
                >
                  <UnlinkIcon aria-hidden />
                </Button>
              </div>
            ))}
        </Card>
      </div>
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium">Presupuestos</h2>
        <NewQuoteButton small from={{ vehicleId: id, customerId: vehicle.customers[0] ?? null }} />
      </div>
      <QuoteTable quotes={quotes.filter((quote) => quote.vehicleId === id)} />
    </Page>
  );
}

export function QuoteA({ id }: { id: string }) {
  const { quotes, vehicles } = useWorld();
  const quote = quotes.find((one) => one.id === id);
  return quote ? (
    <QuotePage quote={quote} vehicle={vehicles.find((one) => one.id === quote.vehicleId)} />
  ) : (
    <Page title="Presupuestos">No encontramos este presupuesto.</Page>
  );
}

function QuotePage(props: { quote: Quote; vehicle: Parameters<typeof nameOf>[0] | undefined }) {
  const { quote, vehicle } = props;
  const whom = useWhom(quote);
  const navigate = useNavigate();
  return (
    <Page title={`Presupuesto N° ${quote.number}`}>
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
        <Card title="Repuestos" action={<StatusBadge status={quote.status} />}>
          <p className="text-muted-foreground text-sm">
            Para {whom}
            {quote.status !== "draft" && vehicle && ` · ${nameOf(vehicle)}`}
          </p>
          {quote.status === "draft" && <VehicleChoice quote={quote} />}
          {quote.status === "draft" ? <LineEditor quote={quote} /> : <LineTable quote={quote} />}
          {quote.status === "draft" && <ValidDays quote={quote} />}
          <div className="border-t pt-3">
            <Total quote={quote} />
          </div>
          <QuoteActions
            key={quote.id}
            quote={quote}
            onDuplicated={(copy) =>
              void navigate({ to: "/presupuestos/$id", params: { id: copy } })
            }
          />
        </Card>
        <Card title="Así le llega" action={<New />}>
          <MessagePreview quote={quote} />
        </Card>
      </div>
    </Page>
  );
}

/** Beside the conversation: who it is with, in short, and the way to each page. */
function Summary({ chat }: { chat: string }) {
  const from = useWorld();
  const [picking, setPicking] = useState<"no" | "pick" | "new">("no");
  const customer = from.customers.find(({ id }) => id === chatOwner(from, chat));
  const vehicles = from.vehicles.filter((one) => customer && one.customers.includes(customer.id));
  const quotes = from.quotes.filter(
    (quote) => quote.chat === chat || (customer && customerOf(from, quote)?.id === customer.id),
  );
  const link = (id: string) => {
    linkChat(chat, id);
    setPicking("no");
  };
  return (
    <div className="flex flex-col gap-5 overflow-y-auto p-4">
      <section className="flex flex-col gap-2">
        <h3 className="text-muted-foreground text-xs font-medium">Cliente</h3>
        {customer ? (
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <Link
                to="/clientes/$id"
                params={{ id: customer.id }}
                className="font-medium hover:underline"
              >
                {customer.name}
              </Link>
              <p className="text-muted-foreground text-sm">{customer.phone}</p>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Desvincular el cliente"
              onClick={() => linkChat(chat, null)}
            >
              <UnlinkIcon aria-hidden />
            </Button>
          </div>
        ) : (
          picking === "no" && (
            <Button variant="outline" className="self-start" onClick={() => setPicking("pick")}>
              <LinkIcon aria-hidden /> Vincular un cliente
            </Button>
          )
        )}
        {picking === "pick" && (
          <Picker
            kind="customer"
            onPick={link}
            onNew={() => setPicking("new")}
            onCancel={() => setPicking("no")}
          />
        )}
        {picking === "new" && (
          <CustomerForm
            start={{ name: chat, phone: "+54 9 11 0000-0101" }}
            onSaved={link}
            onCancel={() => setPicking("no")}
          />
        )}
      </section>
      {customer && (
        <section className="flex flex-col gap-2">
          <h3 className="text-muted-foreground text-xs font-medium">Vehículos</h3>
          {vehicles.map((one) => (
            <Link
              key={one.id}
              to="/vehiculos/$id"
              params={{ id: one.id }}
              className="flex items-center gap-2 text-sm hover:underline"
            >
              <CarIcon aria-hidden className="size-4" /> {nameOf(one)}
            </Link>
          ))}
        </section>
      )}
      <section className="flex flex-col gap-2">
        <h3 className="text-muted-foreground text-xs font-medium">Presupuestos</h3>
        {quotes.map((quote) => (
          <Link
            key={quote.id}
            to="/presupuestos/$id"
            params={{ id: quote.id }}
            className="hover:bg-muted flex flex-col gap-1 rounded-lg border p-2 text-sm"
          >
            <span className="flex justify-between gap-2">
              N° {quote.number} <StatusBadge status={quote.status} />
            </span>
            <span className="text-muted-foreground truncate">{partsOf(quote)}</span>
            <span className="tabular-nums">{totalOf(quote)}</span>
          </Link>
        ))}
        <div>
          <NewQuoteButton small from={{ chat }} />
        </div>
      </section>
    </div>
  );
}

export const BesideA = ({ chat }: { chat: string }) => (
  <aside
    aria-label="Cliente y presupuestos"
    className="hidden w-72 shrink-0 flex-col border-l xl:flex"
  >
    <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4 text-sm font-medium">
      Ficha <New />
    </header>
    <Summary chat={chat} />
  </aside>
);

export const HeaderA = ({ chat }: { chat: string }) => (
  <Sheet>
    <Button
      variant="ghost"
      size="icon"
      className="xl:hidden"
      aria-label="Ver la ficha"
      render={<SheetTrigger />}
    >
      <PanelRightIcon aria-hidden />
    </Button>
    <SheetContent>
      <SheetHeader title="Ficha" />
      <Summary chat={chat} />
    </SheetContent>
  </Sheet>
);
