// @vitest-environment jsdom
import "#/test-support/jsdom.ts";

import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { toaster } from "#/components/ui/toast.ts";
import type { OpenQuote } from "#/lib/quote-queries.ts";
import type { QuoteInput } from "#/organization/quotes.ts";
import { getRouter } from "#/router.tsx";

// The quotes, cut from the server: the tests say what each call answers.
const server = vi.hoisted(() => ({
  getQuotes: vi.fn(),
  getQuote: vi.fn(),
  saveNewQuote: vi.fn(),
  saveQuote:
    vi.fn<
      (call: { data: QuoteInput }) => Promise<{ ok: boolean; revision?: string; reason?: string }>
    >(),
  removeQuote: vi.fn(),
  copyQuote: vi.fn(),
  sendQuoteMessage: vi.fn(),
  saveQuoteAnswer: vi.fn(),
}));
const customers = vi.hoisted(() => ({
  getCustomers: vi.fn(),
  getCustomer: vi.fn(),
  getVehicles: vi.fn(),
  getSimilarCustomers: vi.fn(),
  saveNewVehicle: vi.fn(),
  saveConversationCustomer: vi.fn(),
}));
/** Whose the conversation is. */
interface Chat {
  customer: { id: string; name: string } | null;
}
const chat = vi.hoisted((): Chat => ({ customer: null }));
vi.mock("#/server/quotes.functions.ts", () => server);
vi.mock("#/server/customers.functions.ts", () => customers);
vi.mock("#/server/inbox.functions.ts", () => ({
  getConversations: () =>
    Promise.resolve({
      ok: true,
      counts: { unread: 0, hidden: 0 },
      hasMore: false,
      conversations: [],
    }),
  getConversation: () =>
    Promise.resolve({
      ok: true,
      conversation: {
        id: "chat",
        name: "Marcos",
        phone: null,
        visibility: "active",
        customer: chat.customer,
      },
      hasEarlier: false,
      unreadIds: [],
      messages: [],
    }),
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
const signal = () => act(async () => FakeSocket.last.dispatchEvent(new Event("message")));

const plug = { description: "Bujía", partNumber: null, quantity: 4, unitPrice: 980_000 };
const ka = { id: "ka", brand: "Ford", model: "Ka", year: 2009 };
const lucia = { id: "lucia", name: "Lucía Muestra" };

type Read = Omit<OpenQuote, "readAt">;
/** A customer's draft that can be sent, but for what `quote` and `rest` say. */
const opened = (quote: Partial<Read["quote"]> = {}, rest: Partial<Read> = {}): Read => ({
  ok: true,
  quote: {
    id: "q1",
    number: 1,
    status: "draft",
    createdAt: Date.now(),
    createdBy: "Ana Prueba",
    sentAt: null,
    validUntil: null,
    total: 3_920_000,
    parts: [plug],
    customer: lucia,
    conversation: null,
    vehicle: ka,
    message: null,
    customerId: "lucia",
    validDays: 7,
    revision: "r1",
    lines: [plug],
    sentText: null,
    ...quote,
  },
  destinations: [{ id: "chat", name: "Lucía", phone: null }],
  unready: null,
  ...rest,
});

beforeEach(() => {
  vi.stubGlobal("WebSocket", FakeSocket);
  toaster.dismiss();
  for (const call of [...Object.values(server), ...Object.values(customers)]) {
    call.mockReset();
  }
  chat.customer = null;
  server.getQuote.mockResolvedValue(opened());
  server.getQuotes.mockResolvedValue({ ok: true, hasMore: false, quotes: [opened().quote] });
  server.saveNewQuote.mockResolvedValue({ ok: true, quoteId: "new", number: 2 });
  server.copyQuote.mockResolvedValue({ ok: true, quoteId: "copy", number: 2 });
  server.saveQuote.mockResolvedValue({ ok: true, revision: "r2" });
  for (const call of [
    server.removeQuote,
    server.sendQuoteMessage,
    server.saveQuoteAnswer,
    customers.saveConversationCustomer,
  ]) {
    call.mockResolvedValue({ ok: true });
  }
  customers.getCustomers.mockResolvedValue({
    ok: true,
    hasMore: false,
    customers: [{ ...lucia, phone: "11 0000-0201" }],
  });
  customers.getSimilarCustomers.mockResolvedValue({ ok: true, customers: [] });
  customers.getVehicles.mockResolvedValue({
    ok: true,
    hasMore: false,
    vehicles: [
      { ...ka, licencePlate: null, customer: lucia },
      { ...ka, id: "uno", model: "Uno", licencePlate: null, customer: { id: "x", name: "Otro" } },
    ],
  });
});

async function open(path = "/presupuestos/q1") {
  const router = getRouter(createMemoryHistory({ initialEntries: [path] }));
  render(<RouterProvider router={router} />, { container: document });
  await screen.findByRole("heading", { level: 1 });
  return router;
}
const button = (name: string) => screen.getByRole("button", { name });
const press = (name: string) => fireEvent.click(button(name));
const field = (name: string) => screen.getByRole("textbox", { name });
const write = (name: string, value: string) => fireEvent.input(field(name), { target: { value } });
/** Whether the browser would ask before closing the page. */
const isHeld = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
const saved = () => server.saveQuote.mock.calls.map(([{ data }]) => data);

describe("a draft's lines", () => {
  it("save themselves once, with prices as one writes them here, and leave out a blank one", async () => {
    await open();
    press("Agregar repuesto");
    write("Repuesto 2: descripción", "Cables");
    write("Repuesto 2: precio de cada uno", "32.400,50");
    press("Agregar repuesto");
    await waitFor(() => expect(saved()).toHaveLength(1));

    expect(saved()).toMatchObject([
      {
        quoteId: "q1",
        customerId: "lucia",
        vehicleId: "ka",
        lines: [plug, { description: "Cables", quantity: 1, unitPrice: 3_240_050 }],
      },
    ]);
    expect(field("Repuesto 3: descripción")).toHaveProperty("value", "");
  });

  it("do not save a price that is none, and keep the quote from going until it is right", async () => {
    await open();
    expect(button("Enviar")).toHaveProperty("disabled", false);
    write("Repuesto 1: precio de cada uno", "mil");
    await screen.findByText("Sin guardar: revisá lo marcado en rojo.");
    expect(button("Enviar")).toHaveProperty("disabled", true);

    write("Repuesto 1: precio de cada uno", "1000");
    await waitFor(() => expect(saved()).toMatchObject([{ lines: [{ unitPrice: 100_000 }] }]));
    server.getQuote.mockResolvedValue(opened({ lines: [{ ...plug, unitPrice: 100_000 }] }));
    await signal();
    await waitFor(() => expect(button("Enviar")).toHaveProperty("disabled", false));
  });

  it("stay as written when they could not be saved, and are saved on trying again", async () => {
    await open();
    server.saveQuote.mockRejectedValueOnce(new Error("down"));
    write("Repuesto 1: cantidad", "2");
    fireEvent.click(await screen.findByRole("button", { name: "Probar de nuevo" }));

    await waitFor(() => expect(saved()).toHaveLength(2));
    expect(saved()[1]).toMatchObject({ lines: [{ quantity: 2 }] });
    expect(field("Repuesto 1: cantidad")).toHaveProperty("value", "2");
  });

  it("are saved on leaving the page at once", async () => {
    const router = await open();
    write("Repuesto 1: cantidad", "3");
    await act(() => router.navigate({ to: "/presupuestos" }));

    await waitFor(() => expect(saved()).toMatchObject([{ lines: [{ quantity: 3 }] }]));
  });

  it("are saved in order, on leaving while a save is on its way", async () => {
    const router = await open();
    let arrive = () => {};
    server.saveQuote.mockReturnValueOnce(
      new Promise((resolve) => {
        arrive = () => resolve({ ok: true, revision: "r2" });
      }),
    );
    write("Repuesto 1: cantidad", "3");
    await waitFor(() => expect(saved()).toHaveLength(1));
    write("Repuesto 1: cantidad", "35");
    await act(() => router.navigate({ to: "/presupuestos" }));
    expect(saved()).toHaveLength(1);
    expect(isHeld()).toBe(true);

    await act(async () => arrive());
    await waitFor(() =>
      expect(saved()).toMatchObject([
        { revision: "r1", lines: [{ quantity: 3 }] },
        { revision: "r2", lines: [{ quantity: 35 }] },
      ]),
    );
    await waitFor(() => expect(isHeld()).toBe(false));
  });

  it("hold the browser from closing the page until they are saved", async () => {
    await open();
    expect(isHeld()).toBe(false);
    write("Repuesto 1: cantidad", "3");
    expect(isHeld()).toBe(true);
    await waitFor(() => expect(saved()).toHaveLength(1));
    await waitFor(() => expect(isHeld()).toBe(false));
  });

  it.each([
    { choice: "Guardar lo mío", shown: "3", sent: ["r1", "r2"] },
    { choice: "Ver lo nuevo", shown: "9", sent: ["r1"] },
  ])(
    "changed by another member meanwhile, are not saved until asked: $choice",
    async ({ choice, shown, sent }) => {
      await open();
      server.saveQuote.mockResolvedValueOnce({ ok: false, reason: "changed" });
      write("Repuesto 1: cantidad", "3");
      server.getQuote.mockResolvedValue(
        opened({ revision: "r2", lines: [{ ...plug, quantity: 9 }] }),
      );
      const choose = await screen.findByRole("button", { name: choice });
      expect(field("Repuesto 1: cantidad")).toHaveProperty("value", "3");
      expect(button("Enviar")).toHaveProperty("disabled", true);
      fireEvent.click(choose);

      await waitFor(() => expect(saved().map(({ revision }) => revision)).toEqual(sent));
      expect(field("Repuesto 1: cantidad")).toHaveProperty("value", shown);
    },
  );

  it("show what another member changed, and are not saved over it", async () => {
    await open();
    press("Agregar repuesto");
    server.getQuote.mockResolvedValue(
      opened({ revision: "r2", lines: [{ ...plug, quantity: 9 }] }),
    );
    await signal();

    await waitFor(() => expect(field("Repuesto 1: cantidad")).toHaveProperty("value", "9"));
    // The next change goes over theirs, and it is the first to be saved.
    write("Repuesto 1: código", "B-1");
    await waitFor(() => expect(saved()).toHaveLength(1));
    expect(saved()).toMatchObject([{ lines: [{ quantity: 9, partNumber: "B-1" }] }]);
  });
});

describe("sending", () => {
  it("asks first, and sends what was read to the conversation picked", async () => {
    server.getQuote.mockResolvedValue(
      opened(
        {},
        {
          destinations: [
            { id: "chat", name: "Lucía", phone: null },
            { id: "work", name: "Lucía trabajo", phone: null },
          ],
        },
      ),
    );
    await open();
    press("Enviar");
    fireEvent.click(await screen.findByRole("combobox", { name: "Conversación" }));
    fireEvent.click(await screen.findByRole("option", { name: "Lucía trabajo" }));
    expect(server.sendQuoteMessage).not.toHaveBeenCalled();
    press("Enviar por WhatsApp");

    await waitFor(() =>
      expect(server.sendQuoteMessage.mock.calls).toEqual([
        [{ data: { quoteId: "q1", conversationId: "work", revision: "r1" } }],
      ]),
    );
  });

  it("sends the draft as it was when asked, not as another member left it since", async () => {
    await open();
    press("Enviar");
    await screen.findByRole("button", { name: "Enviar por WhatsApp" });
    server.getQuote.mockResolvedValue(opened({ revision: "r2", total: 1 }));
    await signal();
    await screen.findByText(/por \$\s0,01/);
    press("Enviar por WhatsApp");

    await waitFor(() =>
      expect(server.sendQuoteMessage.mock.calls).toMatchObject([[{ data: { revision: "r1" } }]]),
    );
  });

  it("says in a toast that it was refused, and stops asking", async () => {
    server.sendQuoteMessage.mockResolvedValue({ ok: false });
    await open();
    press("Enviar");
    await screen.findByRole("alertdialog");
    press("Enviar por WhatsApp");

    const toasts = await screen.findByRole("region", { name: "Avisos" });
    expect(toasts.textContent).toContain("No pudimos enviarlo.");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("says that it failed also to who left the page meanwhile", async () => {
    let refuse = () => {};
    server.sendQuoteMessage.mockReturnValue(
      new Promise((_resolve, reject) => {
        refuse = () => reject(new Error("down"));
      }),
    );
    const router = await open();
    press("Enviar");
    await screen.findByRole("alertdialog");
    press("Enviar por WhatsApp");
    await waitFor(() => expect(server.sendQuoteMessage).toHaveBeenCalled());
    await act(() => router.navigate({ to: "/presupuestos" }));
    expect(screen.queryByRole("region", { name: "Avisos" })).toBeNull();
    await act(async () => refuse());

    const toasts = await screen.findByRole("region", { name: "Avisos" });
    expect(toasts.textContent).toContain("No pudimos enviarlo.");
  });

  it("shows the vehicle as the draft was read with it, whatever the vehicles' list says", async () => {
    server.getQuote.mockResolvedValue(opened({ vehicle: { ...ka, model: "Ka Viral" } }));
    await open();

    expect(await screen.findByText(/Ford Ka Viral 2009/)).toBeDefined();
  });

  it("can drop a vehicle that became another customer's, which keeps it from going", async () => {
    server.getQuote.mockResolvedValue(opened({}, { unready: "anotherCustomersVehicle" }));
    await open();
    expect(button("Enviar")).toHaveProperty("disabled", true);
    press("Dejarlo sin vehículo");

    await waitFor(() => expect(saved()).toMatchObject([{ vehicleId: null, lines: [plug] }]));
  });
});

describe("deleting a draft", () => {
  it("asks first, and goes to the list once it is gone", async () => {
    const router = await open();
    press("Acciones");
    fireEvent.click(await screen.findByRole("menuitem", { name: "Eliminar" }));
    await screen.findByRole("alertdialog", { name: "¿Eliminar el presupuesto N° 1?" });
    expect(server.removeQuote).not.toHaveBeenCalled();
    press("Eliminar");

    await waitFor(() => expect(router.state.location.pathname).toBe("/presupuestos"));
    expect(server.removeQuote).toHaveBeenCalledOnce();
  });
});

describe("a quote sent", () => {
  const sent = {
    status: "sent",
    sentAt: 1,
    sentText: "*Total: $ 1*",
    message: { status: "failed", error: null },
  } as const;

  it("cannot be written in, and says when its message did not go", async () => {
    server.getQuote.mockResolvedValue(opened(sent, { destinations: [] }));
    await open();

    await screen.findByText(/El mensaje no salió/);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: "Enviar" })).toBeNull();
  });

  it("takes the customer's answer, and opens the draft it is copied to", async () => {
    server.getQuote.mockResolvedValue(opened(sent, { destinations: [] }));
    const router = await open();
    press("Aceptado");
    await waitFor(() =>
      expect(server.saveQuoteAnswer.mock.calls).toEqual([
        [{ data: { quoteId: "q1", status: "accepted" } }],
      ]),
    );
    await waitFor(() => expect(button("Duplicar")).toHaveProperty("disabled", false));
    press("Duplicar");
    await waitFor(() => expect(router.state.location.pathname).toBe("/presupuestos/copy"));
  });
});

describe("a new quote", () => {
  it("offers only its customer's vehicles", async () => {
    const router = await open("/presupuestos");
    press("Nuevo presupuesto");
    press("Siguiente");
    await screen.findByText("Este campo es obligatorio.");
    expect(document.activeElement).toBe(screen.getByRole("combobox", { name: "Cliente" }));
    fireEvent.click(screen.getByRole("combobox", { name: "Cliente" }));
    fireEvent.click(await screen.findByRole("option", { name: /Lucía/ }));
    fireEvent.click(await screen.findByRole("combobox", { name: /Vehículo/ }));
    expect(await screen.findAllByRole("option")).toHaveLength(1);
    fireEvent.click(screen.getByRole("option", { name: "Ford Ka 2009" }));
    press("Crear presupuesto");

    await waitFor(() => expect(router.state.location.pathname).toBe("/presupuestos/new"));
    expect(server.saveNewQuote.mock.calls).toEqual([
      [{ data: { customerId: "lucia", vehicleId: "ka" } }],
    ]);
  });

  it("needs no customer in a conversation", async () => {
    await open("/conversaciones/chat");
    fireEvent.click(await screen.findByRole("button", { name: "Nuevo presupuesto" }));
    press("Siguiente");
    press("Crear presupuesto");
    await waitFor(() =>
      expect(server.saveNewQuote.mock.calls).toEqual([
        [{ data: { conversationId: "chat", linkTo: null, vehicleId: null } }],
      ]),
    );
  });

  it("asks for the conversation to become the customer's who was picked", async () => {
    await open("/conversaciones/chat");
    fireEvent.click(await screen.findByRole("button", { name: "Nuevo presupuesto" }));
    fireEvent.click(await screen.findByRole("combobox", { name: /Cliente/ }));
    fireEvent.click(await screen.findByRole("option", { name: /Lucía/ }));
    press("Crear presupuesto");

    await waitFor(() =>
      expect(server.saveNewQuote.mock.calls).toEqual([
        [{ data: { conversationId: "chat", linkTo: "lucia", vehicleId: null } }],
      ]),
    );
  });

  it("leaves the conversation with whom another member made it of, when nobody was picked", async () => {
    chat.customer = lucia;
    await open("/conversaciones/chat");
    fireEvent.click(await screen.findByRole("button", { name: "Nuevo presupuesto" }));
    fireEvent.click(await screen.findByRole("combobox", { name: /Vehículo/ }));
    fireEvent.click(await screen.findByRole("option", { name: "Ford Ka 2009" }));
    server.saveNewQuote.mockResolvedValueOnce({ ok: false, reason: "anotherCustomersVehicle" });
    chat.customer = { id: "x", name: "Otro" };
    press("Crear presupuesto");
    await waitFor(() => expect(screen.queryByText(/^Lucía Muestra/)).toBeNull());
    press("Crear presupuesto");

    await waitFor(() =>
      expect(server.saveNewQuote.mock.calls).toEqual([
        [{ data: { conversationId: "chat", linkTo: null, vehicleId: "ka" } }],
        [{ data: { conversationId: "chat", linkTo: null, vehicleId: null } }],
      ]),
    );
  });
});

it("deletes a draft only once confirmed, and goes back to the list", async () => {
  const router = await open();
  press("Acciones");
  fireEvent.click(await screen.findByRole("menuitem", { name: "Eliminar" }));
  await screen.findByText("¿Eliminar el presupuesto N° 1?");
  expect(server.removeQuote).not.toHaveBeenCalled();
  press("Eliminar");

  await waitFor(() => expect(router.state.location.pathname).toBe("/presupuestos"));
  expect(server.removeQuote).toHaveBeenCalledTimes(1);
});
