// @vitest-environment jsdom
import "#/test-support/jsdom.ts";

import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import { Button } from "@ui-sdk/react/button";
import { createAgent } from "@ui-sdk/react/agent";
import { Menu, MenuCheckboxItem, MenuContent, MenuTrigger } from "@ui-sdk/react/menu";
import { describe, expect, it, vi } from "vite-plus/test";

import { getRouter } from "#/router.tsx";
import { componentsSeen, unnamedControls } from "#/test-support/unnamed-controls.ts";

// Every control has a name, or neither a screen reader nor the assistant can find it.
// The server is the edge these screens are cut from: it answers what each one sets.
const server = vi.hoisted(() => ({
  viewer: {},
  signIn: {},
  fails: false,
  quote: {
    id: "one",
    number: 1,
    status: "draft",
    createdAt: 1,
    sentAt: null,
    total: 100,
    parts: [{ description: "Bujía", partNumber: null }],
    lines: [{ description: "Bujía", partNumber: null, quantity: 1, unitPrice: 100 }],
    customer: { id: "one", name: "Ana Ejemplo" },
    conversation: null,
    vehicle: null,
    message: null,
  },
  customer: {
    id: "one",
    name: "Ana Ejemplo",
    phone: null,
    deliveryAddress: null,
    conversations: 1,
  },
  vehicle: {
    id: "one",
    brand: "Ford",
    model: "Ka",
    year: null,
    vin: null,
    customer: { id: "one", name: "Ana Ejemplo" },
  },
}));
vi.mock("#/server/account.functions.ts", () => ({
  getViewer: () =>
    server.fails ? Promise.reject(new Error("down")) : Promise.resolve(server.viewer),
}));
vi.mock("#/server/grimstroke.functions.ts", () => ({
  getGrimstroke: () =>
    Promise.resolve({
      ok: true,
      connection: "unpaired",
      pairedAt: null,
      address: "https://clockwerk.test/grimstroke/an-id",
    }),
}));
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
        id: "one",
        name: "Ana Ejemplo",
        phone: null,
        visibility: "active",
        customer: null,
      },
      hasEarlier: false,
      messages: [],
    }),
}));
vi.mock("#/server/customers.functions.ts", () => ({
  getCustomers: () => Promise.resolve({ ok: true, hasMore: false, customers: [server.customer] }),
  getCustomer: () =>
    Promise.resolve({
      ok: true,
      customer: server.customer,
      vehicles: [server.vehicle],
      conversations: [{ id: "one", name: "Ana Ejemplo", phone: null }],
    }),
  getVehicles: () => Promise.resolve({ ok: true, hasMore: false, vehicles: [server.vehicle] }),
  getVehicle: () =>
    Promise.resolve({ ok: true, vehicle: server.vehicle, customer: server.vehicle.customer }),
  getSimilarCustomers: () => Promise.resolve({ ok: true, customers: [] }),
}));
vi.mock("#/server/quotes.functions.ts", () => ({
  getQuotes: () => Promise.resolve({ ok: true, hasMore: false, quotes: [server.quote] }),
  getQuote: () =>
    Promise.resolve({
      ok: true,
      quote: { ...server.quote, customerId: "one", validDays: 7, revision: "1", sentText: null },
      destinations: [
        { id: "one", name: "Ana Ejemplo", phone: null },
        { id: "two", name: "Ana de noche", phone: null },
      ],
      unready: null,
    }),
}));
vi.mock("#/server/sign-in.functions.ts", () => ({
  getSignIn: () => Promise.resolve(server.signIn),
}));
vi.mock("#/server/media-store.ts", () => ({}));
vi.mock("#/server/with-organization.ts", () => ({}));
vi.mock("#/styles.css?url", () => ({ default: undefined }));

const agent = createAgent();

const signedIn = {
  ok: true,
  viewer: {
    userId: "user-1",
    name: "Ana Prueba",
    email: "ana@prueba.example.com",
    role: "admin",
    organizationName: "Repuestos Prueba",
  },
};
const signedOut = { ok: false, reason: "unauthenticated" };

const devSignIn = {
  mode: "dev",
  members: [{ userId: "user-1", name: "Ana Prueba", role: "admin" }],
};

/** Each screen: its path, how to reach it, and the controls it must show. */
const screens = [
  {
    screen: "the sign-in with a password",
    path: "/ingresar",
    viewer: signedOut,
    signIn: { mode: "betterAuth" },
    shows: ["Correo electrónico", "Contraseña", "Ingresar"],
  },
  {
    screen: "the dev sign-in",
    path: "/ingresar",
    viewer: signedOut,
    signIn: devSignIn,
    shows: ["Miembro", "Ingresar"],
  },
  {
    screen: "the conversations",
    path: "/conversaciones",
    viewer: signedIn,
    signIn: devSignIn,
    shows: ["Repuestos Prueba", "Conversaciones", "Abrir menú", "Buscar conversación"],
  },
  {
    screen: "one conversation",
    path: "/conversaciones/one",
    route: "/conversaciones/$conversationId",
    viewer: signedIn,
    signIn: devSignIn,
    shows: ["Respuesta", "Grabar un mensaje de voz", "Opciones de la conversación"],
  },
  {
    screen: "the customers",
    path: "/clientes",
    viewer: signedIn,
    signIn: devSignIn,
    shows: ["Nuevo cliente", "Buscar cliente", "Filtrar por Condición de IVA", "Ana Ejemplo"],
  },
  {
    screen: "one customer",
    path: "/clientes/one",
    route: "/clientes/$id",
    viewer: signedIn,
    signIn: devSignIn,
    shows: ["Acciones", "Editar", "Nuevo vehículo", "Ford Ka"],
  },
  {
    screen: "the vehicles",
    path: "/vehiculos",
    viewer: signedIn,
    signIn: devSignIn,
    shows: ["Nuevo vehículo", "Buscar vehículo", "Filtrar por Marca", "Ford Ka"],
  },
  {
    screen: "one vehicle",
    path: "/vehiculos/one",
    route: "/vehiculos/$id",
    viewer: signedIn,
    signIn: devSignIn,
    shows: ["Editar", "Ana Ejemplo"],
  },
  {
    screen: "the quotes",
    path: "/presupuestos",
    viewer: signedIn,
    signIn: devSignIn,
    shows: ["Nuevo presupuesto", "Buscar presupuesto", "Filtrar por Estado"],
  },
  {
    screen: "one draft quote",
    path: "/presupuestos/one",
    route: "/presupuestos/$id",
    viewer: signedIn,
    signIn: devSignIn,
    shows: ["Acciones", "Enviar", "Repuesto 1: descripción", "Eliminar repuesto 1", "Válido por"],
  },
  {
    screen: "the WhatsApp page",
    path: "/whatsapp",
    viewer: signedIn,
    signIn: devSignIn,
    shows: ["WhatsApp", "Copiar dirección", "Crear código"],
  },
  {
    screen: "the page not found",
    path: "/no-existe",
    route: "/$",
    viewer: signedIn,
    signIn: devSignIn,
    shows: ["Clientes", "Ir al inicio"],
  },
];

/** What the root shows when no route can. */
const fallbacks = [
  {
    screen: "the page that failed to load",
    path: "/conversaciones",
    viewer: signedIn,
    fails: true,
    shows: ["Probar de nuevo"],
  },
];

/** Paths with no screen of their own. */
const noScreen = new Set([
  "/api/$",
  "/",
  "/api/auth/$",
  "/api/en-vivo",
  "/api/mensajes/$messageId/archivo",
  "/api/setup",
]);

describe("every control has a name", () => {
  it.each([...screens, ...fallbacks])("on $screen", async ({ path, shows, ...answers }) => {
    Object.assign(server, { fails: false }, answers);
    const router = getRouter(createMemoryHistory({ initialEntries: [path] }));
    render(<RouterProvider router={router} />, { container: document });
    await screen.findByRole("heading", { level: 1 });

    expect(router.state.location.pathname).toBe(path);
    expect(componentsSeen(agent).map((entry) => entry.label)).toEqual(
      expect.arrayContaining(shows),
    );
    expect(await unnamedControls(agent)).toEqual([]);
  });

  it("covers every screen the app has", () => {
    const router = getRouter();
    const paths = Object.keys(router.routesByPath).filter((path) => !noScreen.has(path));

    expect(new Set(screens.map(({ path, route }) => route ?? path))).toEqual(new Set(paths));
  });
});

describe("the check itself", () => {
  it("finds an item with no name inside a closed menu", async () => {
    render(
      <Menu>
        <MenuTrigger>Ver</MenuTrigger>
        <MenuContent>
          <MenuCheckboxItem value="archived" />
        </MenuContent>
      </Menu>,
    );

    expect(await unnamedControls(agent)).toEqual(["menuitemcheckbox"]);
  });

  it("finds a component with no name, and a link with none", async () => {
    render(
      <>
        <Button />
        <Button>Guardar</Button>
        <a href="/">{}</a>
      </>,
    );

    expect(await unnamedControls(agent)).toEqual(["button", "button", "link"]);
  });
});
