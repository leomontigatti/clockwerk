// @vitest-environment jsdom
import "#/test-support/jsdom.ts";

import { RouterProvider, createMemoryHistory, createRouter } from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import { Button } from "@ui-sdk/react/button";
import { createAgent } from "@ui-sdk/react/agent";
import { Menu, MenuCheckboxItem, MenuContent, MenuTrigger } from "@ui-sdk/react/menu";
import { describe, expect, it, vi } from "vite-plus/test";

import { routeTree } from "#/routeTree.gen.ts";
import { componentsSeen, unnamedControls } from "#/test-support/unnamed-controls.ts";

// Every control has a name, or neither a screen reader nor the assistant can find it.
// The server is the edge these screens are cut from: it answers what each one sets.
const server = vi.hoisted(() => ({ viewer: {}, signIn: {}, fails: false }));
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
    shows: ["Repuestos Prueba", "Conversaciones", "Abrir menú"],
  },
  {
    screen: "the WhatsApp page",
    path: "/whatsapp",
    viewer: signedIn,
    signIn: devSignIn,
    shows: ["WhatsApp", "Copiar dirección", "Crear código"],
  },
];

/** What the root shows when no route can. */
const fallbacks = [
  { screen: "the page not found", path: "/no-existe", viewer: signedOut, shows: ["Ir al inicio"] },
  {
    screen: "the page that failed to load",
    path: "/conversaciones",
    viewer: signedIn,
    fails: true,
    shows: ["Ir al inicio"],
  },
];

/** Paths with no screen of their own. */
const noScreen = new Set(["/", "/api/auth/$", "/api/mensajes/$messageId/archivo"]);

describe("every control has a name", () => {
  it.each([...screens, ...fallbacks])("on $screen", async ({ path, shows, ...answers }) => {
    Object.assign(server, { fails: false }, answers);
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: [path] }),
    });
    render(<RouterProvider router={router} />, { container: document });
    await screen.findByRole("heading", { level: 1 });

    expect(router.state.location.pathname).toBe(path);
    expect(componentsSeen(agent).map((entry) => entry.label)).toEqual(
      expect.arrayContaining(shows),
    );
    expect(await unnamedControls(agent)).toEqual([]);
  });

  it("covers every screen the app has", () => {
    const router = createRouter({ routeTree });
    const paths = Object.keys(router.routesByPath).filter((path) => !noScreen.has(path));

    expect(new Set(screens.map(({ path }) => path))).toEqual(new Set(paths));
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
