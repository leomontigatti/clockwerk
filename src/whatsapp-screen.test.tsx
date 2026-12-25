// @vitest-environment jsdom
import "#/test-support/jsdom.ts";

import { RouterProvider, createMemoryHistory, createRouter } from "@tanstack/react-router";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { Mock } from "vite-plus/test";

import { routeTree } from "#/routeTree.gen.ts";
import { unnamedControls } from "#/test-support/unnamed-controls.ts";

// The WhatsApp screen, cut from the server: the tests say what each call answers.
interface Server {
  role: string;
  grimstroke: { connection: string; pairedAt: number | null };
  createPairingCode: Mock;
  answers: "the state" | "a refusal" | "nothing" | "never";
  reload: Mock;
}
const server = vi.hoisted((): Server => ({
  role: "admin",
  grimstroke: { connection: "unpaired", pairedAt: null },
  createPairingCode: vi.fn(),
  answers: "the state",
  reload: vi.fn(),
}));
vi.mock("#/server/account.functions.ts", () => ({
  getViewer: () =>
    Promise.resolve({
      ok: true,
      viewer: {
        userId: "user-1",
        name: "Ana Prueba",
        email: "ana@prueba.example.com",
        role: server.role,
        organizationName: "Repuestos Prueba",
      },
    }),
}));
vi.mock("#/server/grimstroke.functions.ts", () => ({
  getGrimstroke: (options?: { signal: AbortSignal }) => {
    if (server.answers === "never") {
      return new Promise((_resolve, reject) => {
        options?.signal.addEventListener("abort", () => reject(new Error("aborted")));
      });
    }
    if (server.answers === "nothing") {
      return Promise.reject(new Error("down"));
    }
    return Promise.resolve(
      server.answers === "a refusal"
        ? { ok: false, reason: "unauthenticated" }
        : { ok: true, address: "https://clockwerk.test/grimstroke/an-id", ...server.grimstroke },
    );
  },
  createPairingCode: server.createPairingCode,
}));
// The page's own reload, which jsdom does not have.
vi.mock(import("#/lib/session-change.ts"), async (original) => ({
  ...(await original()),
  reloadForNewSession: server.reload,
}));
vi.mock("#/server/sign-in.functions.ts", () => ({}));
vi.mock("#/server/media-store.ts", () => ({}));
vi.mock("#/server/with-organization.ts", () => ({}));
vi.mock("#/styles.css?url", () => ({ default: undefined }));

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  server.role = "admin";
  server.answers = "the state";
  server.reload.mockReset();
  server.grimstroke = { connection: "unpaired", pairedAt: null };
  server.createPairingCode.mockReset();
  server.createPairingCode.mockResolvedValue({ ok: true, code: "K7QM2XWD", expiresAt: Date.now() });
});
afterEach(() => {
  vi.useRealTimers();
});

async function open() {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/whatsapp"] }),
  });
  render(<RouterProvider router={router} />, { container: document });
  await screen.findByRole("heading", { level: 1 });
}

const nextCheck = () => act(() => vi.advanceTimersByTimeAsync(6000));

/** What the server says from now on, once the screen has asked again. */
async function becomes(connection: string, pairedAt: number) {
  server.grimstroke = { connection, pairedAt };
  await nextCheck();
}

const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const steps = () => screen.queryByRole("list", { name: "Pasos para conectar la computadora" });

describe("the WhatsApp screen", () => {
  it("gives an admin a code, and shows the computer as connected once it is, without a reload", async () => {
    await open();
    click("Crear código");
    expect(await screen.findByText("K7QM-2XWD")).toBeDefined();

    await becomes("connected", 1);

    expect(steps()).toBeNull();
    expect(screen.getByText("La computadora está conectada")).toBeDefined();
    expect(screen.getByRole("link", { name: "Computadora Conectada" })).toBeDefined();
  });

  it("keeps the steps for another computer until that one pairs, though the first stays connected", async () => {
    server.grimstroke = { connection: "connected", pairedAt: 1 };
    await open();
    click("Conectar otra computadora");
    await becomes("connected", 1);
    expect(steps()).not.toBeNull();

    await becomes("connected", 2);
    expect(steps()).toBeNull();
  });

  it("lets an admin leave the steps for another computer", async () => {
    server.grimstroke = { connection: "disconnected", pairedAt: 1 };
    await open();
    click("Conectar otra computadora");
    click("Volver");

    expect(steps()).toBeNull();
  });

  it.each([
    { answer: "a refusal", create: () => Promise.resolve({ ok: false, reason: "forbidden" }) },
    { answer: "a failure", create: () => Promise.reject(new Error("down")) },
  ])(
    "says the code could not be created after $answer, and lets the admin try again",
    async ({ create }) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      server.createPairingCode.mockImplementationOnce(create);
      await open();
      click("Crear código");
      expect(await screen.findByRole("alert")).toBeDefined();

      click("Crear código");
      expect(await screen.findByText("K7QM-2XWD")).toBeDefined();
      expect(screen.queryByRole("alert")).toBeNull();
    },
  );

  it.each([
    { connection: "unpaired", pairedAt: null },
    { connection: "connected", pairedAt: 1 },
  ])("offers staff no way to pair when $connection", async (grimstroke) => {
    server.role = "staff";
    server.grimstroke = grimstroke;
    await open();

    expect(steps()).toBeNull();
    expect(screen.queryByRole("button", { name: /Crear|Conectar/ })).toBeNull();
  });

  it("stops saying connected while it cannot ask, keeps the code on screen, and recovers", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    server.grimstroke = { connection: "connected", pairedAt: 1 };
    await open();
    click("Conectar otra computadora");
    click("Crear código");
    await screen.findByText("K7QM-2XWD");

    server.answers = "nothing";
    await nextCheck();
    expect(screen.queryByRole("link", { name: "Computadora Conectada" })).toBeNull();
    expect(screen.getByText("K7QM-2XWD")).toBeDefined();

    server.answers = "the state";
    await nextCheck();
    expect(screen.getByRole("link", { name: "Computadora Conectada" })).toBeDefined();
  });

  it("stops saying connected when a check gets no answer at all, and asks again", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    server.grimstroke = { connection: "connected", pairedAt: 1 };
    await open();

    server.answers = "never";
    await nextCheck();
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(screen.queryByRole("link", { name: "Computadora Conectada" })).toBeNull();

    server.answers = "the state";
    await nextCheck();
    expect(screen.getByRole("link", { name: "Computadora Conectada" })).toBeDefined();
  });

  it("reloads once the session has ended, and only then", async () => {
    await open();
    await nextCheck();
    expect(server.reload).not.toHaveBeenCalled();

    server.answers = "a refusal";
    await nextCheck();
    expect(server.reload).toHaveBeenCalledOnce();
  });

  it("names the controls that show up along the way", async () => {
    const agent = createAgent();
    server.grimstroke = { connection: "connected", pairedAt: 1 };
    await open();
    expect(await unnamedControls(agent)).toEqual([]);

    click("Conectar otra computadora");
    click("Crear código");
    await screen.findByRole("button", { name: "Copiar código" });
    expect(await unnamedControls(agent)).toEqual([]);
  });
});
