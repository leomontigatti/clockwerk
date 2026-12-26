import {
  CarIcon,
  CheckIcon,
  CopyIcon,
  PlusIcon,
  SearchIcon,
  SendIcon,
  Trash2Icon,
  TriangleAlertIcon,
  UserIcon,
  XIcon,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import {
  chatOf,
  customerOf,
  newQuote,
  noCustomer,
  noVehicle,
  saveCustomer,
  saveQuote,
  saveVehicle,
  useWorld,
  whyNotSent,
} from "#/components/prototype/data.ts";
import type { Customer, Quote, Vehicle } from "#/components/prototype/data.ts";
import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert.tsx";
import { Badge } from "#/components/ui/badge.tsx";
import { Button } from "#/components/ui/button.tsx";
import { DialogFooter } from "#/components/ui/dialog.tsx";
import { Field, FieldDescription, FieldLabel } from "#/components/ui/field.tsx";
import { InputGroup, InputGroupAddon, InputGroupInput } from "#/components/ui/input-group.tsx";
import { Input } from "#/components/ui/input.tsx";
import { Select, SelectContent, SelectItem, SelectTrigger } from "#/components/ui/select.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "#/components/ui/tooltip.tsx";
import { phoneKey } from "#/lib/phones.ts";
import { quoteText } from "#/lib/quote-text.ts";
import { pesos, quoteTotal } from "#/lib/quotes.ts";
import type { QuoteLine, QuoteStatus } from "#/lib/quotes.ts";
import { searcher } from "#/lib/search-text.ts";

// PROTOTYPE: what the three variants share. Where each part goes is the variant's.

/** Marks a pattern no screen of the app has yet. */
export const New = () => (
  <Badge size="sm" variant="info">
    nuevo
  </Badge>
);

const statuses: Record<
  QuoteStatus,
  { label: string; variant: "secondary" | "info" | "success" | "destructive" }
> = {
  draft: { label: "Borrador", variant: "secondary" },
  sent: { label: "Enviado", variant: "info" },
  accepted: { label: "Aceptado", variant: "success" },
  rejected: { label: "Rechazado", variant: "destructive" },
};

export const StatusBadge = ({ status }: { status: QuoteStatus }) => (
  <Badge variant={statuses[status].variant}>{statuses[status].label}</Badge>
);

export const statusLabels = statuses;

export const nameOf = (vehicle: Vehicle) =>
  [vehicle.brand, vehicle.model, vehicle.year].filter(Boolean).join(" ");

export const totalOf = (quote: Quote) => {
  const total = quoteTotal(quote.lines);
  return total === null ? "Sin precio" : pesos(total);
};

export const partsOf = (quote: Quote) =>
  quote.lines
    .map(({ description }) => description)
    .filter(Boolean)
    .join(", ") || "Sin repuestos";

/** A button that shows only an icon: its tooltip says what it does. */
export const IconButton = (props: { icon: LucideIcon; label: string; onClick: () => void }) => (
  <Tooltip>
    <TooltipTrigger
      render={
        <Button variant="ghost" size="icon-sm" aria-label={props.label} onClick={props.onClick} />
      }
    >
      <props.icon aria-hidden />
    </TooltipTrigger>
    <TooltipContent>{props.label}</TooltipContent>
  </Tooltip>
);

/** A label over its value. */
export const Detail = (props: { label: string; children: ReactNode }) => (
  <div className="flex min-w-0 flex-col gap-0.5">
    <dt className="text-muted-foreground text-xs">{props.label}</dt>
    <dd className="text-sm wrap-anywhere">{props.children}</dd>
  </div>
);

export function SearchBox(props: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <InputGroup>
      <InputGroupInput
        aria-label={props.label}
        placeholder={props.placeholder}
        value={props.value}
        onValueChange={props.onChange}
      />
      <InputGroupAddon>
        <SearchIcon aria-hidden />
      </InputGroupAddon>
    </InputGroup>
  );
}

function TextField(props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  hint?: ReactNode;
}) {
  return (
    <Field>
      <FieldLabel>
        {props.label}
        {!props.required && <span className="text-muted-foreground font-normal">(opcional)</span>}
      </FieldLabel>
      <Input value={props.value} onValueChange={props.onChange} />
      {props.hint && <FieldDescription>{props.hint}</FieldDescription>}
    </Field>
  );
}

const Warning = ({ children }: { children: ReactNode }) => (
  <span className="text-warning-foreground flex items-start gap-1">
    <TriangleAlertIcon aria-hidden className="mt-0.5 size-3.5 shrink-0" />
    <span>{children}</span>
  </span>
);

const ivaConditions = ["Responsable inscripto", "Monotributista", "Exento", "Consumidor final"];

/** A customer's fields, new or not. The invoicing ones wait behind a button until there are any. */
export function CustomerForm(props: {
  start?: Partial<Customer>;
  columns?: boolean;
  /** In a dialog: its buttons are the dialog's footer. */
  dialog?: boolean;
  onSaved: (id: string) => void;
  onCancel: () => void;
}) {
  const { customers } = useWorld();
  const [customer, setCustomer] = useState({ ...noCustomer, ...props.start });
  const [invoicing, setInvoicing] = useState(customer.taxId !== "" || customer.legalName !== "");
  const set = (key: keyof Customer) => (value: string) =>
    setCustomer({ ...customer, [key]: value });
  const same = (key: "phone" | "taxId", keyOf: (text: string) => string) =>
    customers.find(
      (other) =>
        other.id !== customer.id &&
        keyOf(customer[key]) !== "" &&
        keyOf(other[key]) === keyOf(customer[key]),
    );
  const samePhone = same("phone", phoneKey);
  const sameTaxId = same("taxId", (text) => text.replaceAll(/\D/g, ""));
  const grid = `grid gap-4 ${props.columns ? "sm:grid-cols-2" : ""}`;
  return (
    <div className="flex flex-col gap-4">
      <div className={grid}>
        <TextField required label="Nombre" value={customer.name} onChange={set("name")} />
        <TextField
          required
          label="Teléfono"
          value={customer.phone}
          onChange={set("phone")}
          hint={samePhone && <Warning>{samePhone.name} tiene el mismo teléfono.</Warning>}
        />
        <TextField label="Email" value={customer.email} onChange={set("email")} />
        <TextField
          label="Dirección de entrega"
          value={customer.deliveryAddress}
          onChange={set("deliveryAddress")}
        />
      </div>
      {invoicing ? (
        <div className={grid}>
          <TextField label="Razón social" value={customer.legalName} onChange={set("legalName")} />
          <TextField
            label="CUIT o DNI"
            value={customer.taxId}
            onChange={set("taxId")}
            hint={sameTaxId && <Warning>{sameTaxId.name} tiene el mismo número.</Warning>}
          />
          <Field>
            <FieldLabel>
              Condición de IVA
              <span className="text-muted-foreground font-normal">(opcional)</span>
            </FieldLabel>
            <Select
              value={customer.ivaCondition}
              onValueChange={(value) => set("ivaCondition")(value ?? "")}
              items={ivaConditions.map((value) => ({ value, label: value }))}
            >
              <SelectTrigger className="w-full" />
              <SelectContent>
                {ivaConditions.map((value) => (
                  <SelectItem key={value} value={value}>
                    {value}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <TextField
            label="Domicilio fiscal"
            value={customer.fiscalAddress}
            onChange={set("fiscalAddress")}
          />
        </div>
      ) : (
        <Button variant="outline" className="self-start" onClick={() => setInvoicing(true)}>
          <PlusIcon aria-hidden /> Datos para facturar
        </Button>
      )}
      <FormEnd
        dialog={props.dialog}
        canSave={customer.name.trim() !== "" && customer.phone.trim() !== ""}
        onCancel={props.onCancel}
        onSave={() => props.onSaved(saveCustomer(customer))}
      />
    </div>
  );
}

export function VehicleForm(props: {
  start?: Partial<Vehicle>;
  columns?: boolean;
  /** In a dialog: its buttons are the dialog's footer. */
  dialog?: boolean;
  onSaved: (id: string) => void;
  onCancel: () => void;
}) {
  const [vehicle, setVehicle] = useState({ ...noVehicle, ...props.start });
  const set = (key: keyof Vehicle) => (value: string) => setVehicle({ ...vehicle, [key]: value });
  const oddVin = vehicle.vin !== "" && !/^[A-HJ-NPR-Z0-9]{17}$/i.test(vehicle.vin.trim());
  return (
    <div className="flex flex-col gap-4">
      <div className={`grid gap-4 ${props.columns ? "sm:grid-cols-2" : ""}`}>
        <TextField required label="Marca" value={vehicle.brand} onChange={set("brand")} />
        <TextField required label="Modelo" value={vehicle.model} onChange={set("model")} />
        <TextField label="Año" value={vehicle.year} onChange={set("year")} />
        <TextField label="Motor o versión" value={vehicle.engine} onChange={set("engine")} />
        <TextField label="Patente" value={vehicle.licencePlate} onChange={set("licencePlate")} />
        <TextField
          label="VIN o chasis"
          value={vehicle.vin}
          onChange={set("vin")}
          hint={oddVin && <Warning>Un VIN tiene 17 letras y números. Revisalo.</Warning>}
        />
      </div>
      <FormEnd
        dialog={props.dialog}
        canSave={vehicle.brand.trim() !== "" && vehicle.model.trim() !== ""}
        onCancel={props.onCancel}
        onSave={() => props.onSaved(saveVehicle(vehicle))}
      />
    </div>
  );
}

function FormEnd(props: {
  dialog?: boolean;
  canSave: boolean;
  onSave: () => void;
  onCancel: () => void;
}) {
  const save = (
    <Button disabled={!props.canSave} onClick={props.onSave}>
      Guardar
    </Button>
  );
  const cancel = (
    <Button variant={props.dialog ? "outline" : "ghost"} onClick={props.onCancel}>
      Cancelar
    </Button>
  );
  return props.dialog ? (
    <DialogFooter>
      {cancel}
      {save}
    </DialogFooter>
  ) : (
    <div className="flex gap-2">
      {save}
      {cancel}
    </div>
  );
}

/** Finds a record to link, or makes a new one. */
export function Picker(props: {
  kind: "customer" | "vehicle";
  except?: string[];
  onPick: (id: string) => void;
  onNew: () => void;
  onCancel: () => void;
}) {
  const { customers, vehicles } = useWorld();
  const [search, setSearch] = useState("");
  const isCustomer = props.kind === "customer";
  const holds = searcher(search);
  const options = isCustomer
    ? customers.map(({ id, name, phone }) => ({ id, name, note: phone }))
    : vehicles.map((one) => ({ id: one.id, name: nameOf(one), note: one.licencePlate }));
  const found = options.filter(
    ({ id, name, note }) =>
      !props.except?.includes(id) && holds({ texts: [name, note], numbers: [note] }),
  );
  return (
    <div className="flex flex-col gap-2 rounded-lg border p-2">
      <div className="flex gap-1">
        <SearchBox
          label={isCustomer ? "Buscar cliente" : "Buscar vehículo"}
          placeholder={isCustomer ? "Nombre o teléfono" : "Marca, modelo o patente"}
          value={search}
          onChange={setSearch}
        />
        <Button variant="ghost" size="icon" aria-label="Cancelar" onClick={props.onCancel}>
          <XIcon aria-hidden />
        </Button>
      </div>
      <div className="flex max-h-48 flex-col overflow-y-auto">
        {found.map(({ id, name, note }) => (
          <Button
            key={id}
            variant="ghost"
            className="justify-start"
            onClick={() => props.onPick(id)}
          >
            {isCustomer ? <UserIcon aria-hidden /> : <CarIcon aria-hidden />}
            <span className="truncate">{name}</span>
            <span className="text-muted-foreground ms-auto font-normal">{note}</span>
          </Button>
        ))}
        <Button variant="ghost" className="justify-start" onClick={props.onNew}>
          <PlusIcon aria-hidden /> {isCustomer ? "Crear un cliente nuevo" : "Crear uno nuevo"}
        </Button>
      </div>
    </div>
  );
}

const priceText = (unitPrice: number | null) => (unitPrice === null ? "" : String(unitPrice / 100));

function useLines(quote: Quote) {
  const save = (lines: QuoteLine[]) => saveQuote({ ...quote, lines });
  return {
    set: (index: number, next: Partial<QuoteLine>) =>
      save(quote.lines.map((one, at) => (at === index ? { ...one, ...next } : one))),
    remove: (index: number) => save(quote.lines.filter((_, at) => at !== index)),
    add: () =>
      save([...quote.lines, { description: "", partNumber: null, quantity: 1, unitPrice: null }]),
  };
}

/** The lines as a table to type in, or stacked, where there is little width. */
export function LineEditor({ quote, stacked = false }: { quote: Quote; stacked?: boolean }) {
  const { set, remove, add } = useLines(quote);
  const columns = "sm:grid-cols-[1fr_5.5rem_3rem_6.5rem_5.5rem_2rem]";
  return (
    <div className="flex flex-col gap-2">
      {!stacked && (
        <div
          aria-hidden
          className={`text-muted-foreground hidden gap-2 text-xs sm:grid ${columns}`}
        >
          <span>Repuesto</span>
          <span>Código</span>
          <span>Cant.</span>
          <span>Precio c/u</span>
          <span className="text-end">Subtotal</span>
        </div>
      )}
      {quote.lines.map((one, index) => {
        const name = `Repuesto ${index + 1}`;
        return (
          <div
            // The lines have no id: their place is what names them.
            key={`${quote.id}-${String(index)}`}
            className={`grid grid-cols-[1fr_4rem_1fr_2rem] items-center gap-2 ${stacked ? "rounded-lg border p-2" : columns}`}
          >
            <Input
              aria-label={`${name}: descripción`}
              placeholder="Qué repuesto es"
              className={stacked ? "col-span-full" : "max-sm:col-span-full"}
              value={one.description}
              onValueChange={(description) => set(index, { description })}
            />
            <Input
              aria-label={`${name}: código`}
              placeholder="Código"
              value={one.partNumber ?? ""}
              onValueChange={(text) => set(index, { partNumber: text || null })}
            />
            <Input
              aria-label={`${name}: cantidad`}
              inputMode="numeric"
              value={one.quantity}
              onValueChange={(text) => set(index, { quantity: Number(text) || 1 })}
            />
            <Input
              aria-label={`${name}: precio de cada uno`}
              inputMode="decimal"
              placeholder="$"
              value={priceText(one.unitPrice)}
              onValueChange={(text) =>
                set(index, { unitPrice: text === "" ? null : Math.round(Number(text) * 100) || 0 })
              }
            />
            {!stacked && (
              <span className="hidden text-end text-sm tabular-nums sm:block">
                {one.unitPrice === null ? "–" : pesos(one.quantity * one.unitPrice)}
              </span>
            )}
            <IconButton
              icon={Trash2Icon}
              label={`Quitar ${name.toLowerCase()}`}
              onClick={() => remove(index)}
            />
          </div>
        );
      })}
      <Button variant="outline" size="sm" className="self-start" onClick={add}>
        <PlusIcon aria-hidden /> Agregar repuesto
      </Button>
    </div>
  );
}

/** A quote that no longer changes. */
export const LineTable = ({ quote }: { quote: Quote }) => (
  <ul className="flex flex-col divide-y text-sm">
    {quote.lines.map(({ description, partNumber, quantity, unitPrice }) => (
      <li key={description} className="flex justify-between gap-4 py-2">
        <span>
          {quantity} × {description}
          {partNumber && <span className="text-muted-foreground"> · {partNumber}</span>}
        </span>
        <span className="tabular-nums">{pesos(quantity * (unitPrice ?? 0))}</span>
      </li>
    ))}
  </ul>
);

export const Total = ({ quote }: { quote: Quote }) => (
  <div className="flex items-baseline justify-between gap-4">
    <span className="text-muted-foreground text-sm">Total, IVA incluido</span>
    <span className="text-lg font-semibold tabular-nums">{totalOf(quote)}</span>
  </div>
);

export function ValidDays({ quote }: { quote: Quote }) {
  return (
    <Field orientation="horizontal" className="w-auto">
      <FieldLabel>Válido por</FieldLabel>
      <Input
        className="w-14"
        inputMode="numeric"
        value={quote.validDays}
        onValueChange={(text) => saveQuote({ ...quote, validDays: Number(text) || 1 })}
      />
      <span className="text-sm">días</span>
    </Field>
  );
}

/** What it is for: one of the customer's vehicles or, with none known, any. */
export function VehicleChoice({ quote }: { quote: Quote }) {
  const from = useWorld();
  const customer = customerOf(from, quote);
  const theirs = from.vehicles.filter(
    (one) => one.id === quote.vehicleId || (customer && one.customers.includes(customer.id)),
  );
  const items = [
    { value: "", label: "Sin vehículo" },
    ...(theirs.length > 0 ? theirs : from.vehicles).map((one) => ({
      value: one.id,
      label: nameOf(one),
    })),
  ];
  return (
    <Field>
      <FieldLabel>
        Vehículo <span className="text-muted-foreground font-normal">(opcional)</span>
      </FieldLabel>
      <Select
        value={quote.vehicleId ?? ""}
        onValueChange={(value) => saveQuote({ ...quote, vehicleId: value || null })}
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
    </Field>
  );
}

const previewAt = Date.parse("2026-12-26T15:00:00Z");

/** The message as WhatsApp shows it, `*bold*` included. */
export function MessagePreview({ quote }: { quote: Quote }) {
  const { vehicles } = useWorld();
  const vehicle = vehicles.find(({ id }) => id === quote.vehicleId);
  if (quoteTotal(quote.lines) === null) {
    return (
      <p className="text-muted-foreground text-sm">
        Cuando tenga todos los precios, acá vas a ver el mensaje.
      </p>
    );
  }
  const text = quoteText({
    ...quote,
    lines: quote.lines.filter(({ description }) => description !== ""),
    vehicle: vehicle ? { ...vehicle, year: Number(vehicle.year) || null } : null,
    sentAt: previewAt,
  });
  return (
    <div className="bg-secondary self-start rounded-2xl rounded-ee-sm px-3 py-2 text-sm whitespace-pre-wrap">
      {text
        .split("*")
        .map((part, index) =>
          index % 2 === 1 ? <strong key={part}>{part}</strong> : <span key={part}>{part}</span>,
        )}
    </div>
  );
}

/** What can be done with a quote now, and why it cannot be sent when it cannot. */
export function QuoteActions(props: { quote: Quote; onDuplicated: (id: string) => void }) {
  const { quote } = props;
  const from = useWorld();
  const mark = (status: QuoteStatus) => saveQuote({ ...quote, status });
  const why = whyNotSent(from, quote);
  if (quote.status === "draft") {
    return (
      <div className="flex flex-col gap-2">
        {why !== null && (
          <Alert variant="warning">
            <TriangleAlertIcon aria-hidden />
            <AlertTitle>Todavía no se puede enviar</AlertTitle>
            <AlertDescription>{why}</AlertDescription>
          </Alert>
        )}
        <Button
          className="self-start"
          data-agent-confirm="Le manda el presupuesto al cliente"
          disabled={why !== null}
          onClick={() => saveQuote({ ...quote, chat: chatOf(from, quote), status: "sent" })}
        >
          <SendIcon aria-hidden /> Enviar por WhatsApp
        </Button>
        {why === null && (
          <p className="text-muted-foreground text-xs">
            Le llega a {chatOf(from, quote)}. Una vez enviado no se puede cambiar, solo duplicar.
          </p>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      {quote.status === "sent" ? (
        <>
          <Button onClick={() => mark("accepted")}>
            <CheckIcon aria-hidden /> Aceptado
          </Button>
          <Button variant="outline" onClick={() => mark("rejected")}>
            <XIcon aria-hidden /> Rechazado
          </Button>
        </>
      ) : (
        <Button variant="ghost" onClick={() => mark("sent")}>
          Deshacer
        </Button>
      )}
      <Button
        variant="outline"
        onClick={() => {
          const { customerId, chat, vehicleId, validDays, lines } = quote;
          props.onDuplicated(newQuote({ customerId, chat, vehicleId, validDays, lines }));
        }}
      >
        <CopyIcon aria-hidden /> Duplicar
      </Button>
    </div>
  );
}

/** Whom it is for, in words. */
export function useWhom(quote: Quote) {
  const from = useWorld();
  return customerOf(from, quote)?.name ?? (quote.chat ? `${quote.chat} (sin cliente)` : "");
}
