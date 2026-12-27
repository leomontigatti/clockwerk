import { useSyncExternalStore } from "react";

import { quoteTotal } from "#/lib/quotes.ts";
import type { QuoteLine, QuoteStatus } from "#/lib/quotes.ts";

// PROTOTYPE of issue 4's screens, on the conversations, the customers, the vehicles and the
// quotes: design A, which the owner chose. All of this is made up, in memory, and gone on reload.

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  deliveryAddress: string;
  legalName: string;
  taxId: string;
  ivaCondition: string;
  fiscalAddress: string;
}

export interface Vehicle {
  id: string;
  brand: string;
  model: string;
  year: string;
  vin: string;
  licencePlate: string;
  engine: string;
  customers: string[];
}

export interface Quote {
  id: string;
  number: number;
  status: QuoteStatus;
  customerId: string | null;
  /** The contact's name: the prototype's stand-in for the conversation. */
  chat: string | null;
  vehicleId: string | null;
  validDays: number;
  day: string;
  lines: QuoteLine[];
}

interface World {
  customers: Customer[];
  vehicles: Vehicle[];
  quotes: Quote[];
  /** Whose each conversation is, by its contact's name. */
  chats: { name: string; customerId: string | null }[];
}

export const noCustomer: Customer = {
  id: "",
  name: "",
  phone: "",
  email: "",
  deliveryAddress: "",
  legalName: "",
  taxId: "",
  ivaCondition: "",
  fiscalAddress: "",
};
export const noVehicle: Vehicle = {
  id: "",
  brand: "",
  model: "",
  year: "",
  vin: "",
  licencePlate: "",
  engine: "",
  customers: [],
};

const line = (
  description: string,
  quantity: number,
  price: number | null,
  partNumber: string | null = null,
): QuoteLine => ({
  description,
  quantity,
  partNumber,
  unitPrice: price === null ? null : price * 100,
});

const seed: World = {
  customers: [
    {
      ...noCustomer,
      id: "taller",
      name: "Taller Prueba",
      phone: "11 0000-0102",
      email: "taller@prueba.example.com",
      deliveryAddress: "Calle Falsa 123, portón verde",
      legalName: "Taller Prueba SRL",
      taxId: "30-00000002-0",
      ivaCondition: "Responsable inscripto",
      fiscalAddress: "Calle Falsa 123, CABA",
    },
    { ...noCustomer, id: "lucia", name: "Lucía Muestra", phone: "11 0000-0201" },
    {
      ...noCustomer,
      id: "ramon",
      name: "Ramón Muestra",
      phone: "0351 15 500-0301",
      taxId: "20-00000003-9",
      ivaCondition: "Monotributista",
    },
    { ...noCustomer, id: "nora", name: "Nora Ejemplo", deliveryAddress: "Avenida Inventada 456" },
  ],
  vehicles: [
    {
      ...noVehicle,
      id: "gol",
      brand: "Volkswagen",
      model: "Gol Power",
      year: "2012",
      engine: "1.6 8v",
      licencePlate: "AAA000",
      vin: "9BWAA05U0CP000001",
      customers: ["taller"],
    },
    {
      ...noVehicle,
      id: "hilux",
      brand: "Toyota",
      model: "Hilux",
      year: "2016",
      engine: "2.8 TDI",
      licencePlate: "AA000AA",
      customers: ["taller", "ramon"],
    },
    {
      ...noVehicle,
      id: "ka",
      brand: "Ford",
      model: "Ka",
      year: "2009",
      vin: "9BF000",
      customers: ["lucia"],
    },
  ],
  quotes: [
    {
      id: "q5",
      number: 5,
      status: "draft",
      customerId: null,
      chat: "Marcos Ejemplo",
      vehicleId: null,
      validDays: 7,
      day: "Hoy",
      lines: [
        line("Pastillas de freno delanteras", 1, 38_500, "PF-1020"),
        line("Pastillas de freno traseras", 1, null),
      ],
    },
    {
      id: "q4",
      number: 4,
      status: "draft",
      customerId: "lucia",
      chat: null,
      vehicleId: "ka",
      validDays: 7,
      day: "Ayer",
      lines: [line("Kit de embrague", 1, 145_000, "EM-77")],
    },
    {
      id: "q3",
      number: 3,
      status: "sent",
      customerId: null,
      chat: "Taller Prueba",
      vehicleId: "gol",
      validDays: 7,
      day: "Ayer",
      lines: [line("Bujía", 4, 9800, "BKR6E"), line("Juego de cables", 1, 32_400)],
    },
    {
      id: "q2",
      number: 2,
      status: "accepted",
      customerId: null,
      chat: "Taller Prueba",
      vehicleId: "hilux",
      validDays: 7,
      day: "12 de diciembre",
      lines: [
        line("Filtro de aceite", 2, 14_200),
        line("Filtro de aire", 1, 21_900),
        line("Aceite 5W30, 4 litros", 2, 48_750),
      ],
    },
    {
      id: "q1",
      number: 1,
      status: "rejected",
      customerId: "ramon",
      chat: null,
      vehicleId: "hilux",
      validDays: 15,
      day: "3 de diciembre",
      lines: [line("Amortiguador delantero", 2, 118_000)],
    },
  ],
  chats: [
    { name: "Marcos Ejemplo", customerId: null },
    { name: "Taller Prueba", customerId: "taller" },
  ],
};

let world = seed;
const listeners = new Set<() => void>();

function change(next: Partial<World>) {
  world = { ...world, ...next };
  for (const listener of listeners) {
    listener();
  }
}

export function useWorld() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => world,
    () => seed,
  );
}

const put = <T extends { id: string }>(all: T[], one: T) =>
  all.some(({ id }) => id === one.id)
    ? all.map((other) => (other.id === one.id ? one : other))
    : [one, ...all];

export function saveCustomer(customer: Customer) {
  const saved = { ...customer, id: customer.id || crypto.randomUUID() };
  change({ customers: put(world.customers, saved) });
  return saved.id;
}

export function saveVehicle(vehicle: Vehicle) {
  const saved = { ...vehicle, id: vehicle.id || crypto.randomUUID() };
  change({ vehicles: put(world.vehicles, saved) });
  return saved.id;
}

export function saveQuote(quote: Quote) {
  change({ quotes: put(world.quotes, quote) });
  linkQuoted(quote);
}

export function deleteQuote(id: string) {
  change({ quotes: world.quotes.filter((quote) => quote.id !== id) });
}

/** A quoted vehicle is its customer's. */
function linkQuoted(quote: Quote) {
  const customerId = quote.customerId ?? chatOwner(world, quote.chat);
  if (customerId !== null && quote.vehicleId !== null) {
    linkVehicle(quote.vehicleId, customerId, true);
  }
}

export function linkChat(name: string, customerId: string | null) {
  const others = world.chats.filter((chat) => chat.name !== name);
  change({ chats: [...others, { name, customerId }] });
  for (const quote of world.quotes) {
    if (quote.chat === name && quote.customerId === null) {
      linkQuoted(quote);
    }
  }
}

export function linkVehicle(vehicleId: string, customerId: string, linked: boolean) {
  change({
    vehicles: world.vehicles.map((vehicle) =>
      vehicle.id === vehicleId
        ? {
            ...vehicle,
            customers: linked
              ? [...new Set([...vehicle.customers, customerId])]
              : vehicle.customers.filter((id) => id !== customerId),
          }
        : vehicle,
    ),
  });
}

type From = Partial<Pick<Quote, "customerId" | "chat" | "vehicleId" | "lines" | "validDays">>;

/** Adds a draft and returns its id. */
export function newQuote(from: From) {
  const id = crypto.randomUUID();
  saveQuote({
    id,
    number: Math.max(...world.quotes.map(({ number }) => number)) + 1,
    status: "draft",
    customerId: null,
    chat: null,
    vehicleId: null,
    validDays: 7,
    day: "Hoy",
    lines: [line("", 1, null)],
    ...from,
  });
  return id;
}

export const chatOwner = (from: World, chat: string | null) =>
  from.chats.find(({ name }) => name === chat)?.customerId ?? null;

export const customerOf = (from: World, quote: Quote) =>
  from.customers.find(({ id }) => id === (quote.customerId ?? chatOwner(from, quote.chat)));

/** Where a quote would go: its conversation, or its customer's. */
export const chatOf = (from: World, quote: Quote) =>
  quote.chat ??
  from.chats.find(({ customerId }) => customerId !== null && customerId === quote.customerId)
    ?.name ??
  null;

export function whyNotSent(from: World, quote: Quote) {
  if (chatOf(from, quote) === null) {
    return "Este cliente no tiene ninguna conversación. Cuando te escriba por WhatsApp, vinculala y vas a poder enviarlo.";
  }
  const isBlank = quote.lines.every(({ description }) => description === "");
  if (isBlank) {
    return "Agregá al menos un repuesto.";
  }
  return quoteTotal(quote.lines) === null ? "Falta un precio." : null;
}

const listed = new Intl.ListFormat("es");

/** What a customer still needs, in words; empty once complete. */
export const customerLacks = ({ phone, deliveryAddress }: Customer) =>
  listed.format([
    ...(phone.trim() === "" ? ["el teléfono"] : []),
    ...(deliveryAddress.trim() === "" ? ["el domicilio de entrega"] : []),
  ]);

/** What a vehicle still needs, in words; empty once complete. */
export const vehicleLacks = ({ vin }: Vehicle) => (vin.trim() === "" ? "el VIN o chasis" : "");
