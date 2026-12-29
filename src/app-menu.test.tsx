// @vitest-environment jsdom
import "#/test-support/jsdom.ts";

import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vite-plus/test";

import { getRouter } from "#/router.tsx";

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
vi.mock("#/server/inbox.functions.ts", () => ({
  getConversations: () =>
    Promise.resolve({
      ok: true,
      counts: { unread: 0, hidden: 0 },
      hasMore: false,
      conversations: [],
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
  const router = getRouter(
    createMemoryHistory({ initialEntries: ["/conversaciones", "/whatsapp"] }),
  );
  render(<RouterProvider router={router} />, { container: document });
  fireEvent.click(await screen.findByRole("button", { name: "Abrir menú" }));
  const menu = within(await screen.findByRole("dialog", { name: "Menú" }));
  return { router, menu };
}

const menuIsClosed = () =>
  waitFor(() => expect(screen.queryByRole("dialog", { name: "Menú" })).toBeNull());

it("closes the phone's menu when the browser goes back", async () => {
  const { router } = await openMenuOnPhone();
  router.history.back();

  await screen.findByRole("heading", { level: 1, name: "Conversaciones" });
  await menuIsClosed();
});

it("closes the phone's menu on a link to the page already open", async () => {
  const { menu } = await openMenuOnPhone();
  fireEvent.click(menu.getByRole("link", { name: "WhatsApp" }));

  await menuIsClosed();
});
