// @vitest-environment jsdom
import "#/test-support/jsdom.ts";

import { RouterProvider, createMemoryHistory, createRouter } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vite-plus/test";

import { routeTree } from "#/routeTree.gen.ts";

vi.mock("#/server/account.functions.ts", () => ({
  getViewer: () =>
    Promise.resolve({
      ok: true,
      viewer: {
        userId: "user-1",
        name: "Ana Prueba",
        email: "ana@prueba.example.com",
        role: "admin",
        organizationName: "Repuestos Prueba",
      },
    }),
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
vi.mock("#/server/sign-in.functions.ts", () => ({}));
vi.mock("#/server/media-store.ts", () => ({}));
vi.mock("#/server/with-organization.ts", () => ({}));
vi.mock("#/styles.css?url", () => ({ default: undefined }));

// A phone: every query for a narrow screen matches.
const matchMedia = window.matchMedia.bind(window);
vi.stubGlobal("matchMedia", (query: string) =>
  Object.defineProperty(matchMedia(query), "matches", { value: true }),
);

/** The app on a phone, on the WhatsApp page after the conversations, with its menu open. */
async function openMenuOnPhone() {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/conversaciones", "/whatsapp"] }),
  });
  render(<RouterProvider router={router} />, { container: document });
  fireEvent.click(await screen.findByRole("button", { name: "Abrir menú" }));
  await screen.findByRole("dialog", { name: "Menú" });
  return router;
}

const menuIsClosed = () =>
  waitFor(() => expect(screen.queryByRole("dialog", { name: "Menú" })).toBeNull());

it("closes the phone's menu when the browser goes back", async () => {
  const router = await openMenuOnPhone();
  router.history.back();

  await screen.findByRole("heading", { level: 1, name: "Conversaciones" });
  await menuIsClosed();
});

it("closes the phone's menu on a link to the page already open", async () => {
  await openMenuOnPhone();
  fireEvent.click(screen.getByRole("link", { name: "WhatsApp" }));

  await menuIsClosed();
});
