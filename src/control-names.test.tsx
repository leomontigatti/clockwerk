// @vitest-environment jsdom
import "#/test-support/jsdom.ts";

import { RouterProvider, createMemoryHistory, createRouter } from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import { Button } from "@ui-sdk/react/button";
import { createAgent } from "@ui-sdk/react/agent";
import { describe, expect, it, vi } from "vite-plus/test";

import { routeTree } from "#/routeTree.gen.ts";
import { componentsSeen, unnamedControls } from "#/test-support/unnamed-controls.ts";

// Every control has a name, or neither a screen reader nor the assistant can find it.
// The server is the edge these screens are cut from: it answers what each one sets.
const server = vi.hoisted(() => ({ viewer: {}, signIn: {} }));
vi.mock("#/server/account.functions.ts", () => ({
  getViewer: () => Promise.resolve(server.viewer),
}));
vi.mock("#/server/sign-in.functions.ts", () => ({
  getSignIn: () => Promise.resolve(server.signIn),
}));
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
];

/** Paths with no screen of their own. */
const noScreen = new Set(["/", "/api/auth/$"]);

describe("every control has a name", () => {
  it.each(screens)("on $screen", async ({ path, viewer, signIn, shows }) => {
    Object.assign(server, { viewer, signIn });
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
