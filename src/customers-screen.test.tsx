// @vitest-environment jsdom
import "#/test-support/jsdom.ts";

import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import type { Customer, Vehicle } from "#/lib/customer-queries.ts";
import { getRouter } from "#/router.tsx";

// Customers and vehicles, cut from the server: the tests say what each call answers.
const server = vi.hoisted(() => ({
  getCustomers: vi.fn(),
  getCustomer: vi.fn(),
  getSimilarCustomers: vi.fn(),
  saveNewCustomer: vi.fn(),
  saveCustomer: vi.fn(),
  saveConversationCustomer: vi.fn(),
  getVehicles: vi.fn(),
  getVehicle: vi.fn(),
  saveNewVehicle: vi.fn(),
  saveVehicle: vi.fn(),
  getConversation: vi.fn(),
  conversations: [
    { id: "free", name: "Lu por WhatsApp", customer: null },
    { id: "unnamed", name: null, phone: "5491100000103", customer: null },
    { id: "taken", name: "Taller por WhatsApp", customer: { id: "taller", name: "Taller Prueba" } },
  ].map((one) => ({
    phone: null,
    ...one,
    visibility: "active",
    unread: 0,
    last: { kind: "text", text: "Hola", at: 1, deleted: false, status: null },
  })),
}));
vi.mock("#/server/customers.functions.ts", () => server);
vi.mock("#/server/inbox.functions.ts", () => ({
  getConversations: () =>
    Promise.resolve({
      ok: true,
      counts: { unread: 0, hidden: 0 },
      hasMore: false,
      conversations: server.conversations,
    }),
  getConversation: server.getConversation,
}));
vi.mock("#/server/account.functions.ts", () => ({
  getViewer: () =>
    Promise.resolve({
      ok: true,
      viewer: {
        userId: "user-1",
        name: "Ana Prueba",
        email: "ana@prueba.example.com",
        role: "staff",
        organizationName: "Repuestos Prueba",
      },
    }),
}));
vi.mock("#/server/grimstroke.functions.ts", () => ({
  getGrimstroke: () =>
    Promise.resolve({
      ok: true,
      connection: "connected",
      pairedAt: 1,
      whatsapp: null,
      address: "",
    }),
}));
vi.mock("#/server/quotes.functions.ts", () => ({
  getQuotes: () => Promise.resolve({ ok: true, hasMore: false, quotes: [] }),
}));
vi.mock("#/server/sign-in.functions.ts", () => ({}));
vi.mock("#/server/media-store.ts", () => ({}));
vi.mock("#/server/with-organization.ts", () => ({}));
vi.mock("#/styles.css?url", () => ({ default: undefined }));

/** The live channel, whose signals the tests give. */
class FakeSocket extends EventTarget {
  static last: FakeSocket;
  constructor() {
    super();
    FakeSocket.last = this;
  }
  close() {}
}

const unknown = {
  phone: null,
  email: null,
  deliveryAddress: null,
  legalName: null,
  taxId: null,
  ivaCondition: null,
  fiscalAddress: null,
};
const lucia: Customer = {
  ...unknown,
  id: "lucia",
  name: "Lucía Muestra",
  phone: "11 0000-0201",
  vehicles: 1,
  conversations: 0,
};
const taller: Customer = {
  ...unknown,
  id: "taller",
  name: "Taller Prueba",
  phone: "11 0000-0102",
  deliveryAddress: "Calle Falsa 123",
  vehicles: 0,
  conversations: 1,
};
const ka: Vehicle = {
  id: "ka",
  customerId: "lucia",
  brand: "Ford",
  model: "Ka",
  year: 2009,
  vin: null,
  licencePlate: null,
  engine: null,
  createdAt: 1,
  updatedAt: 1,
  customer: { id: "lucia", name: "Lucía Muestra" },
};

beforeEach(() => {
  vi.stubGlobal("WebSocket", FakeSocket);
  for (const call of Object.values(server)) {
    if (vi.isMockFunction(call)) {
      call.mockReset();
    }
  }
  server.getCustomers.mockResolvedValue({ ok: true, hasMore: false, customers: [lucia, taller] });
  server.getVehicles.mockResolvedValue({ ok: true, hasMore: false, vehicles: [ka] });
  server.getSimilarCustomers.mockResolvedValue({ ok: true, customers: [] });
  server.getCustomer.mockResolvedValue({
    ok: true,
    customer: lucia,
    vehicles: [ka],
    conversations: [],
  });
  server.getVehicle.mockResolvedValue({
    ok: true,
    vehicle: ka,
    customer: { id: "lucia", name: "Lucía Muestra", phone: null },
  });
  server.saveNewCustomer.mockResolvedValue({ ok: true, customerId: "new" });
  server.saveCustomer.mockResolvedValue({ ok: true });
  server.saveNewVehicle.mockResolvedValue({ ok: true, vehicleId: "new" });
  server.saveVehicle.mockResolvedValue({ ok: true });
  server.saveConversationCustomer.mockResolvedValue({ ok: true });
});

async function open(path: string) {
  const router = getRouter(createMemoryHistory({ initialEntries: [path] }));
  render(<RouterProvider router={router} />, { container: document });
  await screen.findByRole("heading", { level: 1 });
  return router;
}
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const write = (name: RegExp, value: string) =>
  fireEvent.input(screen.getByRole("textbox", { name }), { target: { value } });
/** The names in the table, in order. */
const names = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getByRole("link").textContent);
async function pickCustomer(name: RegExp) {
  const field = await screen.findByRole("combobox", { name: "Cliente" });
  fireEvent.click(field);
  fireEvent.click(await screen.findByRole("option", { name }));
}

describe("the customers' list", () => {
  it("finds by a phone written another way, filters by what is missing, and sorts", async () => {
    await open("/clientes");
    expect(names()).toEqual(["Lucía Muestra", "Taller Prueba"]);

    write(/Buscar cliente/, "+54 9 11 0000-0102");
    expect(names()).toEqual(["Taller Prueba"]);
    write(/Buscar cliente/, "");

    press("Filtrar por Estado");
    fireEvent.click(await screen.findByRole("option", { name: "Incompleto" }));
    await waitFor(() => expect(names()).toEqual(["Lucía Muestra"]));
    press("Filtrar por Estado: Incompleto");
    fireEvent.click(await screen.findByRole("button", { name: "Limpiar filtro" }));

    const header = await screen.findByRole("columnheader", { name: /Nombre/ });
    fireEvent.click(within(header).getByRole("button"));
    fireEvent.click(within(header).getByRole("button"));
    await waitFor(() => expect(names()).toEqual(["Taller Prueba", "Lucía Muestra"]));
  });

  it("shows what another member changed, without a reload", async () => {
    await open("/clientes");
    server.getCustomers.mockResolvedValue({ ok: true, hasMore: false, customers: [taller] });
    await act(async () => FakeSocket.last.dispatchEvent(new Event("message")));

    await waitFor(() => expect(names()).toEqual(["Taller Prueba"]));
  });
});

describe("a list's pages and filters", () => {
  const vehicle = (id: string, rest: Partial<Vehicle>): Vehicle => ({ ...ka, id, ...rest });
  const listed = (vehicles: Vehicle[]) => ({ ok: true, hasMore: false, vehicles });
  const signal = () => act(async () => FakeSocket.last.dispatchEvent(new Event("message")));

  it("stays on the second page when something changes, and goes back to the first on a search", async () => {
    const many = Array.from({ length: 30 }, (_, index) =>
      vehicle(`v${index}`, { model: `Modelo ${index + 1}` }),
    );
    server.getVehicles.mockResolvedValue(listed(many));
    await open("/vehiculos");
    press("Siguiente");
    await waitFor(() => expect(names()).toHaveLength(5));

    server.getVehicles.mockResolvedValue(listed(many.slice(0, 29)));
    await signal();
    await waitFor(() => expect(names()).toHaveLength(4));
    write(/Buscar vehículo/, "modelo");
    await waitFor(() => expect(names()).toHaveLength(25));

    press("Siguiente");
    server.getVehicles.mockResolvedValue(listed(many.slice(0, 3)));
    await signal();
    await waitFor(() => expect(names()).toHaveLength(3));
  });

  it("drops a filter whose value no vehicle has any more", async () => {
    server.getVehicles.mockResolvedValue(listed([ka, vehicle("uno", { brand: "Fiat" })]));
    await open("/vehiculos");
    press("Filtrar por Marca");
    fireEvent.click(await screen.findByRole("option", { name: "Fiat" }));
    await waitFor(() => expect(names()).toHaveLength(1));

    server.getVehicles.mockResolvedValue(listed([ka, vehicle("uno", { brand: "Renault" })]));
    await signal();
    await waitFor(() => expect(names()).toHaveLength(2));

    server.getVehicles.mockResolvedValue(listed([ka, vehicle("uno", { brand: "Fiat" })]));
    await signal();
    press("Filtrar por Marca");
    await screen.findByRole("option", { name: "Fiat", selected: false });
    expect(names()).toHaveLength(2);
  });

  it("tells apart two customers with the same name", async () => {
    const other = { id: "other", name: ka.customer.name };
    server.getVehicles.mockResolvedValue(
      listed([ka, vehicle("uno", { model: "Uno", customerId: "other", customer: other })]),
    );
    await open("/vehiculos");
    const shown = async (index: number) => {
      fireEvent.click(screen.getByRole("button", { name: /Filtrar por Cliente/ }));
      const options = await screen.findAllByRole("option", { name: "Lucía Muestra" });
      fireEvent.click(options[index] ?? document.body);
      await waitFor(() => expect(names()).toHaveLength(1));
      return names()[0];
    };

    expect(new Set([await shown(0), await shown(1)])).toEqual(
      new Set(["Ford Ka 2009", "Ford Uno 2009"]),
    );
  });
});

describe("a customer's page", () => {
  it("links a conversation that is nobody's", async () => {
    await open("/clientes/lucia");
    press("Acciones");
    fireEvent.click(await screen.findByRole("menuitem", { name: "Vincular una conversación" }));
    fireEvent.click(await screen.findByRole("combobox", { name: "Conversación" }));
    await screen.findByRole("option", { name: /Lu por WhatsApp/ });
    expect(screen.queryByRole("option", { name: /Taller por WhatsApp/ })).toBeNull();
    fireEvent.click(screen.getByRole("option", { name: /Lu por WhatsApp/ }));
    press("Vincular");

    await waitFor(() =>
      expect(server.saveConversationCustomer.mock.calls).toEqual([
        [{ data: { conversationId: "free", customerId: "lucia" } }],
      ]),
    );
  });
});

describe("finding a conversation to link", () => {
  it("finds a contact with no name by the digits of their phone", async () => {
    await open("/clientes/lucia");
    press("Acciones");
    fireEvent.click(await screen.findByRole("menuitem", { name: "Vincular una conversación" }));
    const field = await screen.findByRole("combobox", { name: "Conversación" });
    fireEvent.input(field, { target: { value: "1100000103" } });

    await waitFor(() =>
      expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
        "11 0000-0103",
      ]),
    );
  });
});

describe("a customer's form", () => {
  it("warns of who has the same phone, saves it anyway, and opens the new customer", async () => {
    server.getSimilarCustomers.mockResolvedValue({
      ok: true,
      customers: [{ id: "taller", name: "Taller Prueba", samePhone: true, sameTaxId: false }],
    });
    const router = await open("/clientes");
    press("Nuevo cliente");
    write(/Nombre/, "Nora Ejemplo");
    write(/Teléfono/, "11 0000-0102");
    await screen.findByText("Taller Prueba tiene el mismo teléfono.");
    press("Crear cliente");

    await waitFor(() => expect(router.state.location.pathname).toBe("/clientes/new"));
    expect(server.saveNewCustomer.mock.calls).toMatchObject([
      [
        {
          data: { name: "Nora Ejemplo", phone: "+5491100000102", email: null, ivaCondition: null },
        },
      ],
    ]);
  });

  it("says what is wrong with an email and sends nothing until it is right", async () => {
    await open("/clientes/lucia");
    press("Editar");
    write(/Email/, "lucia@");
    press("Guardar cambios");
    await screen.findByText("Revisá el email.");
    expect(server.saveCustomer).not.toHaveBeenCalled();

    write(/Email/, "lucia@prueba.example.com");
    press("Guardar cambios");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(server.saveCustomer.mock.calls).toEqual([
      [{ data: { customerId: "lucia", email: "lucia@prueba.example.com" } }],
    ]);
  });

  it("sends only what was changed in it, a cleared field too, and not what another member changed", async () => {
    const stored = { ...lucia, email: "lucia@prueba.example.com", taxId: "20000000019" };
    const answer = (customer: Customer) => ({
      ok: true,
      customer,
      vehicles: [],
      conversations: [],
    });
    server.getCustomer.mockResolvedValue(answer(stored));
    await open("/clientes/lucia");
    press("Editar");
    server.getCustomer.mockResolvedValue(answer({ ...stored, phone: "+5491100000202" }));
    await act(async () => FakeSocket.last.dispatchEvent(new Event("message")));
    await screen.findByText("11 0000-0202");

    write(/Email/, "");
    write(/Nombre/, "Lucía Muestra ");
    press("Guardar cambios");
    await waitFor(() => expect(server.saveCustomer).toHaveBeenCalledTimes(1));
    expect(server.saveCustomer.mock.calls).toEqual([
      [{ data: { customerId: "lucia", email: null } }],
    ]);
  });

  it("keeps what was written when it could not be saved", async () => {
    await open("/clientes");
    server.saveNewCustomer.mockRejectedValueOnce(new Error("down"));
    press("Nuevo cliente");
    write(/Nombre/, "Nora Ejemplo");
    press("Crear cliente");

    await screen.findByText("No pudimos guardar. Probá de nuevo.");
    expect(screen.getByRole("textbox", { name: /Nombre/ })).toHaveProperty("value", "Nora Ejemplo");
  });
});

describe("leaving a form", () => {
  it("asks before losing a customer being written, and keeps them on going back", async () => {
    await open("/clientes");
    press("Nuevo cliente");
    write(/Nombre/, "Nora Ejemplo");
    press("Cancelar");
    press("Seguir editando");
    expect(screen.getByRole("textbox", { name: /Nombre/ })).toHaveProperty("value", "Nora Ejemplo");

    press("Cerrar");
    press("Descartar");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("goes back from a customer created on the way without closing the vehicle's", async () => {
    await open("/vehiculos");
    press("Nuevo vehículo");
    fireEvent.click(await screen.findByRole("combobox", { name: "Cliente" }));
    fireEvent.click(await screen.findByRole("option", { name: /Crear uno nuevo/ }));
    write(/Nombre/, "Nora Ejemplo");
    press("Cancelar");
    press("Descartar");

    expect(await screen.findByRole("dialog", { name: "Nuevo vehículo" })).toBeDefined();
    expect(screen.queryByText("¿Descartar los cambios?")).toBeNull();
  });
});

describe("a customer started from a search", () => {
  it("takes a foreign number as one to correct, never as a customer's", async () => {
    await open("/vehiculos");
    press("Nuevo vehículo");
    fireEvent.input(await screen.findByRole("combobox", { name: "Cliente" }), {
      target: { value: "+598 99 123 456" },
    });
    fireEvent.click(await screen.findByRole("option", { name: /Crear uno nuevo/ }));
    write(/Nombre/, "Nora Ejemplo");
    press("Crear cliente");
    await screen.findByText("Ingresá 10 números.");
    expect(screen.getByRole("textbox", { name: /Teléfono/ })).toHaveProperty("readOnly", false);
    expect(server.saveNewCustomer).not.toHaveBeenCalled();
  });
});

describe("a vehicle's form", () => {
  it("asks whose a new vehicle is first, and can create them on the way", async () => {
    const router = await open("/vehiculos");
    press("Nuevo vehículo");
    press("Siguiente");
    await screen.findByText("Este campo es obligatorio.");
    expect(document.activeElement).toBe(screen.getByRole("combobox", { name: "Cliente" }));
    fireEvent.click(screen.getByRole("combobox", { name: "Cliente" }));
    fireEvent.click(await screen.findByRole("option", { name: /Crear uno nuevo/ }));
    write(/Nombre/, "Nora Ejemplo");
    press("Crear cliente");

    await screen.findByRole("textbox", { name: /Marca/ });
    write(/Marca/, "Fiat");
    write(/Modelo/, "Uno");
    write(/Año/, "2010");
    press("Crear vehículo");
    await waitFor(() => expect(router.state.location.pathname).toBe("/vehiculos/new"));
    expect(server.saveNewVehicle.mock.calls).toMatchObject([
      [{ data: { customerId: "new", brand: "Fiat", model: "Uno", year: 2010, vin: null } }],
    ]);
  });

  it("makes a vehicle another customer's, and refuses a year that is not one", async () => {
    await open("/vehiculos/ka");
    press("Editar");
    write(/Año/, "09");
    press("Guardar cambios");
    await screen.findByText("Ingresá 4 números.");
    expect(server.saveVehicle).not.toHaveBeenCalled();

    write(/Año/, "");
    await pickCustomer(/Taller Prueba/);
    press("Guardar cambios");
    await waitFor(() => expect(server.saveVehicle).toHaveBeenCalledTimes(1));
    expect(server.saveVehicle.mock.calls).toEqual([
      [{ data: { vehicleId: "ka", customerId: "taller", year: null } }],
    ]);
  });

  it("sends only what was changed in it, and not what another member changed", async () => {
    const customer = { id: "lucia", name: "Lucía Muestra", phone: null };
    await open("/vehiculos/ka");
    press("Editar");
    server.getVehicle.mockResolvedValue({
      ok: true,
      vehicle: { ...ka, licencePlate: "AAA000" },
      customer,
    });
    await act(async () => FakeSocket.last.dispatchEvent(new Event("message")));
    await screen.findByText("AAA000");

    write(/Motor/, "1.0");
    press("Guardar cambios");
    await waitFor(() => expect(server.saveVehicle).toHaveBeenCalledTimes(1));
    expect(server.saveVehicle.mock.calls).toEqual([[{ data: { vehicleId: "ka", engine: "1.0" } }]]);
  });
});

describe("beside a conversation", () => {
  const conversation = (customer: { id: string; name: string } | null) => ({
    ok: true,
    conversation: {
      id: "chat",
      name: "Lucía",
      phone: "5491100000201",
      visibility: "active",
      customer,
    },
    hasEarlier: false,
    unreadIds: [],
    messages: [],
  });

  it("links it to a customer found, and unlinks it", async () => {
    server.getConversation.mockResolvedValue(conversation(null));
    await open("/conversaciones/chat");
    fireEvent.click(await screen.findByRole("button", { name: "Vincular un cliente" }));
    await pickCustomer(/Lucía Muestra/);
    server.getConversation.mockResolvedValue(conversation({ id: "lucia", name: "Lucía Muestra" }));
    press("Vincular");

    fireEvent.click(await screen.findByRole("button", { name: "Desvincular el cliente" }));
    await waitFor(() => expect(server.saveConversationCustomer).toHaveBeenCalledTimes(2));
    expect(server.saveConversationCustomer.mock.calls).toEqual([
      [{ data: { conversationId: "chat", customerId: "lucia" } }],
      [{ data: { conversationId: "chat", customerId: null } }],
    ]);
  });

  it("says in a toast that it could not be unlinked", async () => {
    server.getConversation.mockResolvedValue(conversation({ id: "lucia", name: "Lucía Muestra" }));
    server.saveConversationCustomer.mockRejectedValueOnce(new Error("down"));
    await open("/conversaciones/chat");
    fireEvent.click(await screen.findByRole("button", { name: "Desvincular el cliente" }));

    const toasts = await screen.findByRole("region", { name: "Avisos" });
    expect(toasts.textContent).toContain("No pudimos desvincularlo. Probá de nuevo.");
  });

  it("creates the customer from the contact, under the name searched for", async () => {
    server.getConversation.mockResolvedValue(conversation(null));
    await open("/conversaciones/chat");
    fireEvent.click(await screen.findByRole("button", { name: "Vincular un cliente" }));
    press("Vincular");
    await screen.findByText("Este campo es obligatorio.");
    const box = screen.getByRole("combobox", { name: "Cliente" });
    expect(document.activeElement).toBe(box);
    fireEvent.input(box, { target: { value: "Carla" } });
    fireEvent.click(await screen.findByRole("option", { name: /Crear uno nuevo/ }));
    press("Crear cliente");

    await waitFor(() => expect(server.saveNewCustomer).toHaveBeenCalledTimes(1));
    expect(server.saveNewCustomer.mock.calls).toMatchObject([
      [{ data: { name: "Carla", phone: "+5491100000201", conversationId: "chat" } }],
    ]);
  });
});
