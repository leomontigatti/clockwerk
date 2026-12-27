import { Link, useNavigate } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import {
  BuildingIcon,
  CalendarClockIcon,
  CalendarIcon,
  CarIcon,
  CircleAlertIcon,
  EllipsisIcon,
  FingerprintIcon,
  GaugeIcon,
  IdCardIcon,
  MailIcon,
  MapPinIcon,
  PhoneIcon,
  RectangleEllipsisIcon,
  TruckIcon,
  CheckIcon,
  CopyIcon,
  FileTextIcon,
  LinkIcon,
  MessagesSquareIcon,
  PanelRightIcon,
  PencilIcon,
  PlusIcon,
  ReceiptTextIcon,
  SendIcon,
  TagIcon,
  Trash2Icon,
  TriangleAlertIcon,
  UndoIcon,
  UnlinkIcon,
  UsersIcon,
  XIcon,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { PageHeader } from "#/components/page-header.tsx";
import {
  chatOf,
  chatOwner,
  customerLacks,
  customerOf,
  deleteQuote,
  linkChat,
  linkVehicle,
  newQuote,
  saveQuote,
  useWorld,
  vehicleLacks,
  whyNotSent,
} from "#/components/prototype/data.ts";
import type { Customer, Quote, Vehicle } from "#/components/prototype/data.ts";
import { DataTable } from "#/components/prototype/data-table.tsx";
import type { Column, Filter } from "#/components/prototype/data-table.tsx";
import {
  CustomerForm,
  IconButton,
  LineEditor,
  LineTable,
  MessagePreview,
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
import { VehicleWizard } from "#/components/prototype/vehicle-wizard.tsx";
import { QuoteWizard } from "#/components/prototype/quote-wizard.tsx";
import type { QuoteStart } from "#/components/prototype/quote-wizard.tsx";
import { RecordCombobox } from "#/components/prototype/record-combobox.tsx";
import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert.tsx";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTrigger,
} from "#/components/ui/alert-dialog.tsx";
import { Badge } from "#/components/ui/badge.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Card, CardAction, CardContent, CardHeader } from "#/components/ui/card.tsx";
import {
  DataList,
  DataListItem,
  DataListItemLabel,
  DataListItemValue,
} from "#/components/ui/data-list.tsx";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "#/components/ui/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "#/components/ui/item.tsx";
import { Sheet, SheetContent, SheetHeader, SheetTrigger } from "#/components/ui/sheet.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "#/components/ui/tooltip.tsx";
import { quoteTotal } from "#/lib/quotes.ts";

// PROTOTYPE, variant A: every record has a page of its own, reached from the menu, with mirana's
// lists and record pages. Forms open in a dialog; a quote's lines, which are a list, do not.
// Beside a conversation there is a narrow column that sums the customer up.

// The dialogs

type Kind = "customer" | "vehicle";

const words = {
  customer: {
    create: "Nuevo cliente",
    edit: "Editar cliente",
    link: "Vincular un cliente",
  },
  vehicle: {
    create: "Nuevo vehículo",
    edit: "Editar vehículo",
    link: "Vincular un vehículo",
  },
};

interface Shown {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** A customer's or a vehicle's form, over the page it was opened from. */
function RecordDialog(
  props: Shown & { onSaved?: (id: string) => void } & (
      | { kind: "customer"; start?: Partial<Customer> }
      | { kind: "vehicle"; start?: Partial<Vehicle> }
    ),
) {
  const { open, onOpenChange } = props;
  const close = () => onOpenChange(false);
  const form = {
    dialog: true,
    onCancel: close,
    onSaved: (id: string) => {
      close();
      props.onSaved?.(id);
    },
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl">
        <DialogHeader title={words[props.kind][props.start?.id ? "edit" : "create"]} />
        {props.kind === "customer" ? (
          <CustomerForm columns start={props.start} {...form} />
        ) : (
          <VehicleForm start={props.start} {...form} />
        )}
      </DialogContent>
    </Dialog>
  );
}

interface Picking {
  kind: Kind;
  except?: string[];
  title?: string;
  /** What a new customer starts with. */
  start?: Partial<Customer>;
  onPick: (id: string) => void;
}

/** Links a record: finds it, or creates it in the same dialog. */
const PickDialog = ({ open, onOpenChange, ...picking }: Shown & Picking) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent size="xl">
      <Pick {...picking} onClose={() => onOpenChange(false)} />
    </DialogContent>
  </Dialog>
);

function Pick(props: Picking & { onClose: () => void }) {
  const { kind } = props;
  const [picked, setPicked] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const { customers, vehicles } = useWorld();
  const ownerId = kind === "vehicle" && vehicles.find(({ id }) => id === picked)?.customerId;
  const owner = customers.find(({ id }) => id === ownerId);
  const pick = (id: string) => {
    props.onClose();
    props.onPick(id);
  };
  if (creating) {
    const form = { dialog: true, onSaved: pick, onCancel: () => setCreating(false) };
    return (
      <>
        <DialogHeader title={words[kind].create} />
        {kind === "customer" ? (
          <CustomerForm columns start={props.start} {...form} />
        ) : (
          <VehicleForm {...form} />
        )}
      </>
    );
  }
  return (
    <>
      <DialogHeader title={props.title ?? words[kind].link} />
      <RecordCombobox
        kind={kind}
        value={picked}
        except={props.except}
        onPick={setPicked}
        onCreate={() => setCreating(true)}
        hint={owner && `Deja de ser de ${owner.name}.`}
      />
      <DialogFooter>
        <Button variant="outline" onClick={props.onClose}>
          Cancelar
        </Button>
        <Button disabled={picked === null} onClick={() => picked !== null && pick(picked)}>
          Vincular
        </Button>
      </DialogFooter>
    </>
  );
}

function useDialog() {
  const [open, onOpenChange] = useState(false);
  return { show: () => onOpenChange(true), shown: { open, onOpenChange } };
}

// The lists

const ListPage = (props: { title: string; action: ReactNode; children: ReactNode }) => (
  <>
    <PageHeader title={props.title} actions={props.action} />
    <div className="flex flex-col gap-4 p-4 pb-20">{props.children}</div>
  </>
);

/** An action of the page: on a phone, its icon alone, with a tooltip. */
function HeaderButton(props: {
  icon: LucideIcon;
  label: string;
  variant?: "default" | "outline" | "ghost";
  onClick: () => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={<Button variant={props.variant} aria-label={props.label} onClick={props.onClick} />}
      >
        <props.icon aria-hidden /> <span className="max-sm:hidden">{props.label}</span>
      </TooltipTrigger>
      <TooltipContent className="sm:hidden">{props.label}</TooltipContent>
    </Tooltip>
  );
}

/** What else can be done from a record's page. */
const ActionsMenu = ({ children }: { children: ReactNode }) => (
  <DropdownMenu>
    <DropdownMenuTrigger render={<Button variant="outline" />}>
      <EllipsisIcon aria-hidden /> <span className="max-sm:sr-only">Acciones</span>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-auto">
      {children}
    </DropdownMenuContent>
  </DropdownMenu>
);

/** The cell that names a row, the only one that opens it. */
const RowLink = (props: LinkProps & { children: ReactNode }) => (
  <Link {...props} className="font-medium underline-offset-4 hover:underline" />
);

const orMissing = (text: string, missing: string) =>
  text || <span className="text-muted-foreground">{missing}</span>;

const yesNo = [
  { value: "si", label: "Con" },
  { value: "no", label: "Sin" },
];
const withOrWithout = (what: string) =>
  yesNo.map(({ value, label }) => ({ value, label: `${label} ${what}` }));

/** Its options in the list, by whether something is missing. */
const completeness = [
  { value: "incomplete", label: "Incompleto" },
  { value: "complete", label: "Completo" },
];

type CustomerRow = Customer & { vehicles: string; hasChat: boolean };

const customerColumns: Column<CustomerRow>[] = [
  {
    id: "name",
    header: "Nombre",
    sortBy: ({ name }) => name,
    cell: ({ id, name }) => (
      <RowLink to="/clientes/$id" params={{ id }}>
        {name}
      </RowLink>
    ),
  },
  { id: "phone", header: "Teléfono", cell: ({ phone }) => orMissing(phone, "Sin teléfono") },
  { id: "taxId", header: "CUIT o DNI", cell: ({ taxId }) => orMissing(taxId, "Sin CUIT o DNI") },
  {
    id: "vehicles",
    header: "Vehículos",
    cell: ({ vehicles }) => orMissing(vehicles, "Sin vehículos"),
  },
  {
    id: "status",
    header: "Estado",
    sortBy: (customer) => (customerLacks(customer) ? 0 : 1),
    cell: (customer) => <CompletenessBadge lacks={customerLacks(customer)} />,
  },
];

const ivaOptions = ["Responsable inscripto", "Monotributista", "Exento", "Consumidor final"];

const customerFilters: Filter<CustomerRow>[] = [
  {
    id: "status",
    label: "Estado",
    icon: CircleAlertIcon,
    options: completeness,
    holds: (customer, value) => (customerLacks(customer) !== "") === (value === "incomplete"),
  },
  {
    id: "vehicle",
    label: "Vehículo",
    icon: CarIcon,
    options: withOrWithout("vehículo"),
    holds: ({ vehicles }, value) => (vehicles !== "") === (value === "si"),
  },
  {
    id: "chat",
    label: "Conversación",
    icon: MessagesSquareIcon,
    options: withOrWithout("conversación"),
    holds: ({ hasChat }, value) => hasChat === (value === "si"),
  },
  {
    id: "iva",
    label: "Condición de IVA",
    icon: ReceiptTextIcon,
    options: ivaOptions.map((value) => ({ value, label: value })),
    holds: ({ ivaCondition }, value) => ivaCondition === value,
  },
];

export function CustomersA() {
  const { customers, vehicles, chats } = useWorld();
  const navigate = useNavigate();
  const adding = useDialog();
  return (
    <ListPage
      title="Clientes"
      action={<HeaderButton icon={PlusIcon} label="Nuevo cliente" onClick={adding.show} />}
    >
      <DataTable
        icon={UsersIcon}
        rows={customers.map((customer) => ({
          ...customer,
          vehicles: vehicles
            .filter((one) => one.customerId === customer.id)
            .map(nameOf)
            .join(", "),
          hasChat: chats.some(({ customerId }) => customerId === customer.id),
        }))}
        columns={customerColumns}
        search={{
          label: "Buscar cliente",
          placeholder: "Nombre, teléfono o CUIT",
          of: ({ name, phone, taxId }) => ({ texts: [name], numbers: [phone, taxId] }),
        }}
        filters={customerFilters}
      />
      <RecordDialog
        kind="customer"
        {...adding.shown}
        onSaved={(id) => void navigate({ to: "/clientes/$id", params: { id } })}
      />
    </ListPage>
  );
}

type VehicleRow = Vehicle & { owner: string };

const vehicleColumns: Column<VehicleRow>[] = [
  {
    id: "name",
    header: "Vehículo",
    sortBy: nameOf,
    cell: (one) => (
      <RowLink to="/vehiculos/$id" params={{ id: one.id }}>
        {nameOf(one)}
      </RowLink>
    ),
  },
  { id: "engine", header: "Motor", cell: ({ engine }) => orMissing(engine, "Sin motor") },
  {
    id: "plate",
    header: "Patente",
    cell: ({ licencePlate }) => orMissing(licencePlate, "Sin patente"),
  },
  { id: "owner", header: "Cliente", cell: ({ owner }) => orMissing(owner, "Sin cliente") },
  {
    id: "status",
    header: "Estado",
    sortBy: (one) => (vehicleLacks(one) ? 0 : 1),
    cell: (one) => <CompletenessBadge lacks={vehicleLacks(one)} />,
  },
];

export function VehiclesA() {
  const { customers, vehicles } = useWorld();
  const navigate = useNavigate();
  const adding = useDialog();
  const brands = [...new Set(vehicles.map(({ brand }) => brand))].toSorted();
  return (
    <ListPage
      title="Vehículos"
      action={<HeaderButton icon={PlusIcon} label="Nuevo vehículo" onClick={adding.show} />}
    >
      <DataTable
        icon={CarIcon}
        rows={vehicles.map((one) => ({
          ...one,
          owner: customers.find(({ id }) => id === one.customerId)?.name ?? "",
        }))}
        columns={vehicleColumns}
        search={{
          label: "Buscar vehículo",
          placeholder: "Modelo, patente o chasis",
          of: (one) => ({
            texts: [nameOf(one), one.licencePlate, one.vin, one.engine],
            numbers: [],
          }),
        }}
        filters={[
          {
            id: "status",
            label: "Estado",
            icon: CircleAlertIcon,
            options: completeness,
            holds: (one, value) => (vehicleLacks(one) !== "") === (value === "incomplete"),
          },
          {
            id: "brand",
            label: "Marca",
            icon: TagIcon,
            options: brands.map((value) => ({ value, label: value })),
            holds: ({ brand }, value) => brand === value,
          },
          {
            id: "owner",
            label: "Cliente",
            icon: UsersIcon,
            options: withOrWithout("cliente"),
            holds: ({ owner }, value) => (owner !== "") === (value === "si"),
          },
        ]}
      />
      <VehicleWizard
        {...adding.shown}
        onSaved={(id) => void navigate({ to: "/vehiculos/$id", params: { id } })}
      />
    </ListPage>
  );
}

type QuoteRow = Quote & { customer: string; vehicle: string };

const quoteColumns: Column<QuoteRow>[] = [
  {
    id: "number",
    header: "Número",
    sortBy: ({ number }) => number,
    cell: ({ id, number }) => (
      <RowLink to="/presupuestos/$id" params={{ id }}>
        N° {number}
      </RowLink>
    ),
  },
  {
    id: "customer",
    header: "Cliente",
    className: "max-sm:max-w-20 truncate",
    sortBy: ({ customer }) => customer,
    cell: ({ customer }) => customer,
  },
  {
    id: "parts",
    header: "Repuestos",
    className: "max-sm:hidden",
    cell: (quote) => (
      <span className="text-muted-foreground block max-w-80 truncate">{partsOf(quote)}</span>
    ),
  },
  {
    id: "total",
    header: "Total",
    sortBy: ({ lines }) => quoteTotal(lines) ?? -1,
    cell: totalOf,
  },
  {
    id: "day",
    header: "Fecha",
    className: "max-sm:hidden",
    sortBy: ({ number }) => number,
    cell: ({ day }) => day,
  },
  {
    id: "status",
    header: "Estado",
    sortBy: ({ status }) => statusLabels[status].label,
    cell: ({ status }) => <StatusBadge status={status} />,
  },
];

const quoteRow = (from: ReturnType<typeof useWorld>, quote: Quote): QuoteRow => {
  const vehicle = from.vehicles.find(({ id }) => id === quote.vehicleId);
  return {
    ...quote,
    customer: customerOf(from, quote)?.name ?? (quote.chat ? `${quote.chat} (sin cliente)` : ""),
    vehicle: vehicle ? nameOf(vehicle) : "",
  };
};

const reducedWidths = new Map([
  ["day", "max-sm:hidden"],
  ["customer", "max-sm:max-w-20 truncate"],
]);

/** The quotes' columns for a card: no sorting, and the parts take the width the rest leave. */
const reduced = (without: string): Column<QuoteRow>[] =>
  quoteColumns.flatMap(({ id, header, cell }) => {
    if (id === without) {
      return [];
    }
    return id === "parts"
      ? {
          id,
          header,
          cell: (quote) => <span className="text-muted-foreground">{partsOf(quote)}</span>,
          className: "w-full max-w-0 truncate max-sm:hidden",
        }
      : { id, header, cell, className: reducedWidths.get(id) };
  });
const customerQuoteColumns = reduced("customer");
const vehicleQuoteColumns = reduced("day");

/** A record's quotes: the quotes' list, reduced to its table. */
function QuotesCard(props: { quotes: Quote[]; columns: Column<QuoteRow>[] }) {
  const from = useWorld();
  return (
    <RecordCard title="Presupuestos">
      {props.quotes.length === 0 ? (
        <None>No tiene presupuestos.</None>
      ) : (
        <DataTable
          icon={FileTextIcon}
          rows={props.quotes.map((quote) => quoteRow(from, quote))}
          columns={props.columns}
        />
      )}
    </RecordCard>
  );
}

export function QuotesA() {
  const from = useWorld();
  const rows = from.quotes.map((quote) => quoteRow(from, quote));
  const customers = [...new Set(rows.map(({ customer }) => customer))].toSorted();
  return (
    <ListPage title="Presupuestos" action={<NewQuoteButton />}>
      <DataTable
        icon={FileTextIcon}
        rows={rows}
        columns={quoteColumns}
        search={{
          label: "Buscar presupuesto",
          placeholder: "Número, cliente o repuesto",
          of: (quote) => ({
            texts: [
              quote.customer,
              quote.vehicle,
              String(quote.number),
              ...quote.lines.flatMap(({ description, partNumber }) => [
                description,
                partNumber ?? "",
              ]),
            ],
            numbers: [],
          }),
        }}
        filters={[
          {
            id: "status",
            label: "Estado",
            icon: FileTextIcon,
            options: Object.entries(statusLabels).map(([value, { label }]) => ({ value, label })),
            holds: ({ status }, value) => status === value,
          },
          {
            id: "customer",
            label: "Cliente",
            icon: UsersIcon,
            options: customers.map((value) => ({ value, label: value })),
            holds: ({ customer }, value) => customer === value,
          },
        ]}
      />
    </ListPage>
  );
}

function useNewQuote() {
  const navigate = useNavigate();
  return (from: Parameters<typeof newQuote>[0]) =>
    void navigate({ to: "/presupuestos/$id", params: { id: newQuote(from) } });
}

/** Asks whom it is for and which vehicle, but for what `from` already says. */
function NewQuoteButton({ from = {} }: { from?: QuoteStart }) {
  const asking = useDialog();
  return (
    <>
      <HeaderButton icon={PlusIcon} label="Nuevo presupuesto" onClick={asking.show} />
      <QuoteWizard from={from} {...asking.shown} />
    </>
  );
}

const CompletenessBadge = ({ lacks }: { lacks: string }) => (
  <Badge variant={lacks ? "warning" : "secondary"}>{lacks ? "Incompleto" : "Completo"}</Badge>
);

/** Says what an incomplete record needs, above its page. */
const IncompleteAlert = ({ what, lacks }: { what: string; lacks: string }) =>
  lacks && (
    <Alert variant="warning">
      <TriangleAlertIcon aria-hidden />
      <AlertTitle>{what} incompleto</AlertTitle>
      <AlertDescription>
        {lacks.includes(" y ") ? "Faltan" : "Falta"} {lacks}.
      </AlertDescription>
    </Alert>
  );

// The record pages

function RecordPage(props: {
  title: string;
  parent: { label: string; to: LinkProps["to"] };
  status?: ReactNode;
  actions?: ReactNode;
  alert?: ReactNode;
  /** The narrow column, at the end; on a phone, first unless `mainFirst`. */
  side: ReactNode;
  mainFirst?: boolean;
  children: ReactNode;
}) {
  return (
    <>
      <PageHeader
        title={props.title}
        parent={props.parent}
        status={props.status}
        actions={props.actions}
      />
      <div className="flex flex-col gap-4 p-4 pb-20">
        {props.alert}
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-3 lg:items-start">
          <div className="flex flex-col gap-4 lg:col-span-2">{props.children}</div>
          <div className={`flex flex-col gap-4 lg:order-none ${props.mainFirst ? "" : "-order-1"}`}>
            {props.side}
          </div>
        </div>
      </div>
    </>
  );
}

const Missing = (props: { title: string; children: ReactNode }) => (
  <>
    <PageHeader title={props.title} />
    <p className="p-4 text-sm">{props.children}</p>
  </>
);

const RecordCard = (props: { title: string; action?: ReactNode; children: ReactNode }) => (
  <Card>
    <CardHeader title={props.title}>
      {props.action && <CardAction>{props.action}</CardAction>}
    </CardHeader>
    <CardContent>{props.children}</CardContent>
  </Card>
);

const EditButton = ({ onClick }: { onClick: () => void }) => (
  <Button variant="ghost" size="sm" onClick={onClick}>
    <PencilIcon aria-hidden /> Editar
  </Button>
);

const None = ({ children }: { children: ReactNode }) => (
  <p className="text-muted-foreground text-sm">{children}</p>
);

interface Fact {
  icon: LucideIcon;
  /** What the icon stands for: its tooltip, and what a screen reader hears. */
  label: string;
  value: ReactNode;
  missing?: string;
}

/** What is known of a record: each value after its icon, a missing one in muted text. */
const Data = ({ facts }: { facts: Fact[] }) => (
  <DataList className="gap-0">
    {facts.map(({ icon: Icon, label, value, missing = "" }) => (
      <DataListItem key={label} className="items-start! gap-3 py-1.5">
        <DataListItemLabel className="min-w-0">
          <Tooltip>
            <TooltipTrigger render={<span className="flex h-5 items-center" />}>
              <Icon aria-hidden className="size-4" />
              <span className="sr-only">{label}</span>
            </TooltipTrigger>
            <TooltipContent side="left">{label}</TooltipContent>
          </Tooltip>
        </DataListItemLabel>
        <DataListItemValue className="min-w-0 wrap-anywhere">
          {typeof value === "string" ? orMissing(value, missing) : value}
        </DataListItemValue>
      </DataListItem>
    ))}
  </DataList>
);

/** A record linked to this one: its name opens it, and it can be unlinked. */
const LinkedItem = (props: {
  icon: LucideIcon;
  link: ReactNode;
  note?: string;
  unlink?: { label: string; onClick: () => void };
}) => (
  <Item size="xs" variant="outline">
    <ItemMedia variant="icon">
      <props.icon aria-hidden />
    </ItemMedia>
    <ItemContent>
      <ItemTitle>{props.link}</ItemTitle>
      {props.note && <ItemDescription>{props.note}</ItemDescription>}
    </ItemContent>
    {props.unlink && (
      <ItemActions>
        <IconButton icon={UnlinkIcon} tooltip="Desvincular" {...props.unlink} />
      </ItemActions>
    )}
  </Item>
);

/** A conversation's quotes, where a table does not fit. */
function QuoteItems({ quotes }: { quotes: Quote[] }) {
  return (
    <ItemGroup>
      {quotes.map((quote) => (
        <Item
          key={quote.id}
          size="sm"
          variant="outline"
          render={<Link to="/presupuestos/$id" params={{ id: quote.id }} />}
        >
          <ItemContent className="min-w-0">
            <ItemTitle>
              N° {quote.number} · {totalOf(quote)}
            </ItemTitle>
            <ItemDescription className="line-clamp-1">
              {quote.day} · {partsOf(quote)}
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <StatusBadge status={quote.status} />
          </ItemActions>
        </Item>
      ))}
    </ItemGroup>
  );
}

export function CustomerA({ id }: { id: string }) {
  const from = useWorld();
  const editing = useDialog();
  const linking = useDialog();
  const customer = from.customers.find((one) => one.id === id);
  if (!customer) {
    return <Missing title="Clientes">No encontramos este cliente.</Missing>;
  }
  const vehicles = from.vehicles.filter((one) => one.customerId === id);
  const chats = from.chats.filter((chat) => chat.customerId === id);
  return (
    <RecordPage
      title={customer.name}
      parent={{ label: "Clientes", to: "/clientes" }}
      status={customerLacks(customer) && <CompletenessBadge lacks={customerLacks(customer)} />}
      alert={<IncompleteAlert what="Cliente" lacks={customerLacks(customer)} />}
      actions={
        <>
          {chats.length > 0 && (
            <ActionsMenu>
              {chats.map(({ name }) => (
                <DropdownMenuItem key={name} value={name} render={<Link to="/conversaciones" />}>
                  <MessagesSquareIcon aria-hidden />
                  {chats.length === 1 ? "Ver conversación" : `Ver conversación con ${name}`}
                </DropdownMenuItem>
              ))}
            </ActionsMenu>
          )}
          <NewQuoteButton from={{ customerId: id }} />
        </>
      }
      side={
        <>
          <RecordCard title="Datos" action={<EditButton onClick={editing.show} />}>
            <Data
              facts={[
                {
                  icon: PhoneIcon,
                  label: "Teléfono",
                  missing: "Sin teléfono",
                  value: customer.phone,
                },
                { icon: MailIcon, label: "Email", missing: "Sin email", value: customer.email },
                {
                  icon: TruckIcon,
                  label: "Domicilio de entrega",
                  missing: "Sin domicilio de entrega",
                  value: customer.deliveryAddress,
                },
                {
                  icon: BuildingIcon,
                  label: "Razón social",
                  missing: "Sin razón social",
                  value: customer.legalName,
                },
                {
                  icon: IdCardIcon,
                  label: "CUIT o DNI",
                  missing: "Sin CUIT o DNI",
                  value: customer.taxId,
                },
                {
                  icon: ReceiptTextIcon,
                  label: "Condición de IVA",
                  missing: "Sin condición de IVA",
                  value: customer.ivaCondition,
                },
                {
                  icon: MapPinIcon,
                  label: "Domicilio fiscal",
                  missing: "Sin domicilio fiscal",
                  value: customer.fiscalAddress,
                },
              ]}
            />
          </RecordCard>
          <RecordCard
            title="Vehículos"
            action={
              <IconButton icon={PlusIcon} label="Vincular un vehículo" onClick={linking.show} />
            }
          >
            {vehicles.length === 0 ? (
              <None>No tiene vehículos.</None>
            ) : (
              <ItemGroup>
                {vehicles.map((one) => (
                  <LinkedItem
                    key={one.id}
                    icon={CarIcon}
                    link={
                      <RowLink to="/vehiculos/$id" params={{ id: one.id }}>
                        {nameOf(one)}
                      </RowLink>
                    }
                    note={one.licencePlate}
                    unlink={{
                      label: `Desvincular ${nameOf(one)}`,
                      onClick: () => linkVehicle(one.id, null),
                    }}
                  />
                ))}
              </ItemGroup>
            )}
          </RecordCard>
          <RecordDialog kind="customer" start={customer} {...editing.shown} />
          <PickDialog
            kind="vehicle"
            except={vehicles.map((one) => one.id)}
            {...linking.shown}
            onPick={(vehicleId) => linkVehicle(vehicleId, id)}
          />
        </>
      }
    >
      <QuotesCard
        columns={customerQuoteColumns}
        quotes={from.quotes.filter((quote) => customerOf(from, quote)?.id === id)}
      />
    </RecordPage>
  );
}

export function VehicleA({ id }: { id: string }) {
  const { vehicles, customers, quotes } = useWorld();
  const editing = useDialog();
  const linking = useDialog();
  const vehicle = vehicles.find((one) => one.id === id);
  if (!vehicle) {
    return <Missing title="Vehículos">No encontramos este vehículo.</Missing>;
  }
  const owner = customers.find((one) => one.id === vehicle.customerId);
  return (
    <RecordPage
      title={nameOf(vehicle)}
      parent={{ label: "Vehículos", to: "/vehiculos" }}
      status={vehicleLacks(vehicle) && <CompletenessBadge lacks={vehicleLacks(vehicle)} />}
      alert={<IncompleteAlert what="Vehículo" lacks={vehicleLacks(vehicle)} />}
      actions={
        <>
          <ActionsMenu>
            <DropdownMenuItem value="link" onClick={linking.show}>
              <LinkIcon aria-hidden /> {owner ? "Cambiar cliente" : "Vincular un cliente"}
            </DropdownMenuItem>
            {owner && (
              <DropdownMenuItem value="unlink" onClick={() => linkVehicle(id, null)}>
                <UnlinkIcon aria-hidden /> Desvincular cliente
              </DropdownMenuItem>
            )}
          </ActionsMenu>
          <NewQuoteButton from={{ vehicleId: id, customerId: vehicle.customerId }} />
        </>
      }
      side={
        <>
          <RecordCard title="Datos" action={<EditButton onClick={editing.show} />}>
            <Data
              facts={[
                {
                  icon: UsersIcon,
                  label: "Cliente",
                  missing: "Sin cliente",
                  value: owner ? (
                    <RowLink to="/clientes/$id" params={{ id: owner.id }}>
                      {owner.name}
                    </RowLink>
                  ) : (
                    ""
                  ),
                },
                { icon: TagIcon, label: "Marca", value: vehicle.brand },
                { icon: CarIcon, label: "Modelo", value: vehicle.model },
                { icon: CalendarIcon, label: "Año", missing: "Sin año", value: vehicle.year },
                {
                  icon: GaugeIcon,
                  label: "Motor o versión",
                  missing: "Sin motor",
                  value: vehicle.engine,
                },
                {
                  icon: RectangleEllipsisIcon,
                  label: "Patente",
                  missing: "Sin patente",
                  value: vehicle.licencePlate,
                },
                {
                  icon: FingerprintIcon,
                  label: "VIN o chasis",
                  missing: "Sin VIN o chasis",
                  value: vehicle.vin,
                },
              ]}
            />
          </RecordCard>
          <RecordDialog kind="vehicle" start={vehicle} {...editing.shown} />
          <PickDialog
            kind="customer"
            title={owner && "Cambiar cliente"}
            except={owner && [owner.id]}
            {...linking.shown}
            onPick={(customerId) => linkVehicle(id, customerId)}
          />
        </>
      }
    >
      <QuotesCard
        columns={vehicleQuoteColumns}
        quotes={quotes.filter((quote) => quote.vehicleId === id)}
      />
    </RecordPage>
  );
}

export function QuoteA({ id }: { id: string }) {
  const quote = useWorld().quotes.find((one) => one.id === id);
  return quote ? (
    <QuotePage key={id} quote={quote} />
  ) : (
    <Missing title="Presupuestos">No encontramos este presupuesto.</Missing>
  );
}

/** The exception to forms in a dialog: a quote's lines are a list, written on its page. */
function QuotePage({ quote }: { quote: Quote }) {
  const from = useWorld();
  const whom = useWhom(quote);
  const customer = customerOf(from, quote);
  const vehicle = from.vehicles.find(({ id }) => id === quote.vehicleId);
  const isDraft = quote.status === "draft";
  const why = isDraft ? whyNotSent(from, quote) : null;
  return (
    <RecordPage
      title={`Presupuesto N° ${quote.number}`}
      parent={{ label: "Presupuestos", to: "/presupuestos" }}
      status={<StatusBadge status={quote.status} />}
      actions={
        isDraft ? (
          <>
            <DraftMenu quote={quote} />
            <SendButton quote={quote} disabled={why !== null} />
          </>
        ) : (
          <Answer quote={quote} />
        )
      }
      mainFirst
      alert={
        why !== null && (
          <Alert variant="warning">
            <TriangleAlertIcon aria-hidden />
            <AlertTitle>Todavía no se puede enviar</AlertTitle>
            <AlertDescription>{why}</AlertDescription>
          </Alert>
        )
      }
      side={
        <>
          <RecordCard title="Datos">
            <Data
              facts={[
                {
                  icon: UsersIcon,
                  label: "Cliente",
                  value: customer ? (
                    <RowLink to="/clientes/$id" params={{ id: customer.id }}>
                      {customer.name}
                    </RowLink>
                  ) : (
                    whom
                  ),
                },
                ...(isDraft
                  ? []
                  : [
                      {
                        icon: CarIcon,
                        label: "Vehículo",
                        missing: "Sin vehículo",
                        value: vehicle ? (
                          <RowLink to="/vehiculos/$id" params={{ id: vehicle.id }}>
                            {nameOf(vehicle)}
                          </RowLink>
                        ) : (
                          ""
                        ),
                      },
                      {
                        icon: CalendarClockIcon,
                        label: "Validez",
                        value: `Válido por ${quote.validDays} días`,
                      },
                    ]),
                { icon: CalendarIcon, label: "Fecha", value: quote.day },
              ]}
            />
            {isDraft && (
              <div className="flex flex-col gap-4 pt-3">
                <VehicleChoice quote={quote} />
                <ValidDays quote={quote} />
              </div>
            )}
          </RecordCard>
          <RecordCard title="Mensaje">
            <MessagePreview quote={quote} />
          </RecordCard>
        </>
      }
    >
      <RecordCard title="Repuestos">
        <div className="flex flex-col gap-4">
          {isDraft ? <LineEditor quote={quote} /> : <LineTable quote={quote} />}
          <div className="border-t pt-3">
            <Total quote={quote} />
          </div>
        </div>
      </RecordCard>
    </RecordPage>
  );
}

/** Only a draft goes: a quote sent stays as what the customer was told. */
function DraftMenu({ quote }: { quote: Quote }) {
  const navigate = useNavigate();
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
            title={`¿Eliminar el presupuesto N° ${quote.number}?`}
            description="Es un borrador: nadie lo recibió. No se puede recuperar."
          />
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                deleteQuote(quote.id);
                void navigate({ to: "/presupuestos" });
              }}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function SendButton({ quote, disabled }: { quote: Quote; disabled: boolean }) {
  const chat = chatOf(useWorld(), quote);
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button disabled={disabled} />}>
        <SendIcon aria-hidden /> Enviar
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader
          title={`¿Enviar el presupuesto a ${chat ?? ""}?`}
          description={`Le llega por WhatsApp, por ${totalOf(quote)}. Una vez enviado no se puede cambiar, solo duplicar.`}
        />
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            data-agent-confirm="Le manda el presupuesto al cliente"
            onClick={() => saveQuote({ ...quote, chat, status: "sent" })}
          >
            Enviar por WhatsApp
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** What to do with a quote already sent. */
function Answer({ quote }: { quote: Quote }) {
  const start = useNewQuote();
  const mark = (status: Quote["status"]) => () => saveQuote({ ...quote, status });
  const { customerId, chat, vehicleId, validDays, lines } = quote;
  return (
    <>
      <HeaderButton
        variant="outline"
        icon={CopyIcon}
        label="Duplicar"
        onClick={() => start({ customerId, chat, vehicleId, validDays, lines })}
      />
      {quote.status === "sent" ? (
        <>
          <HeaderButton
            variant="outline"
            icon={XIcon}
            label="Rechazado"
            onClick={mark("rejected")}
          />
          <HeaderButton icon={CheckIcon} label="Aceptado" onClick={mark("accepted")} />
        </>
      ) : (
        <HeaderButton variant="outline" icon={UndoIcon} label="Deshacer" onClick={mark("sent")} />
      )}
    </>
  );
}

// Beside the conversation

/** Who it is with, in short, and the way to each page. */
function Summary({ chat }: { chat: string }) {
  const from = useWorld();
  const quoting = useDialog();
  const linking = useDialog();
  const customer = from.customers.find(({ id }) => id === chatOwner(from, chat));
  const vehicles = from.vehicles.filter((one) => customer && one.customerId === customer.id);
  const quotes = from.quotes.filter(
    (quote) => quote.chat === chat || (customer && customerOf(from, quote)?.id === customer.id),
  );
  return (
    <div className="flex flex-col gap-5 overflow-y-auto p-4">
      <SummaryPart title="Cliente">
        {customer ? (
          <LinkedItem
            icon={UsersIcon}
            link={
              <RowLink to="/clientes/$id" params={{ id: customer.id }}>
                {customer.name}
              </RowLink>
            }
            note={customer.phone}
            unlink={{ label: "Desvincular el cliente", onClick: () => linkChat(chat, null) }}
          />
        ) : (
          <Button variant="outline" className="self-start" onClick={linking.show}>
            <LinkIcon aria-hidden /> Vincular un cliente
          </Button>
        )}
      </SummaryPart>
      {vehicles.length > 0 && (
        <SummaryPart title="Vehículos">
          <ItemGroup>
            {vehicles.map((one) => (
              <LinkedItem
                key={one.id}
                icon={CarIcon}
                link={
                  <RowLink to="/vehiculos/$id" params={{ id: one.id }}>
                    {nameOf(one)}
                  </RowLink>
                }
                note={one.licencePlate}
              />
            ))}
          </ItemGroup>
        </SummaryPart>
      )}
      <SummaryPart title="Presupuestos">
        {quotes.length > 0 && <QuoteItems quotes={quotes} />}
        <Button size="sm" variant="outline" className="self-start" onClick={quoting.show}>
          <PlusIcon aria-hidden /> Nuevo presupuesto
        </Button>
      </SummaryPart>
      <QuoteWizard from={{ chat }} {...quoting.shown} />
      <PickDialog
        kind="customer"
        start={{ name: chat, phone: "+54 9 11 0000-0101" }}
        {...linking.shown}
        onPick={(id) => linkChat(chat, id)}
      />
    </div>
  );
}

const SummaryPart = (props: { title: string; children: ReactNode }) => (
  <section className="flex flex-col gap-2">
    <h3 className="text-muted-foreground text-xs font-medium">{props.title}</h3>
    {props.children}
  </section>
);

export const BesideA = ({ chat }: { chat: string }) => (
  <aside
    aria-label="Cliente y presupuestos"
    className="hidden w-72 shrink-0 flex-col border-l xl:flex"
  >
    <header className="flex h-14 shrink-0 items-center border-b px-4 text-sm font-medium">
      Ficha
    </header>
    <Summary chat={chat} />
  </aside>
);

export const HeaderA = ({ chat }: { chat: string }) => (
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
      <Summary chat={chat} />
    </SheetContent>
  </Sheet>
);
