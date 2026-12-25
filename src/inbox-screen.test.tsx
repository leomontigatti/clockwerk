// @vitest-environment jsdom
import "#/test-support/jsdom.ts";

import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { Mock } from "vite-plus/test";

import type { ShownMessage } from "#/lib/inbox-queries.ts";
import type { ReplyInput } from "#/organization/outbox.ts";
import { getRouter } from "#/router.tsx";
import { unnamedControls } from "#/test-support/unnamed-controls.ts";

// The inbox, cut from the server: the tests say what each call answers.
interface Server {
  getConversation: Mock;
  sendReply: Mock<(call: { data: ReplyInput }) => Promise<{ ok: boolean }>>;
  uploadFile: Mock;
  markMessagesRead: Mock;
  connection: string;
}
const server = vi.hoisted((): Server => ({
  getConversation: vi.fn(),
  sendReply: vi.fn(),
  uploadFile: vi.fn(),
  markMessagesRead: vi.fn(),
  connection: "connected",
}));
const names = vi.hoisted(() => ({ ana: "Ana Ejemplo", bruno: "Bruno Ejemplo" }));

/** A message as the object shows it (`shownMessage`). */
const message = vi.hoisted(() => (id: number, rest: Partial<ShownMessage> = {}): ShownMessage => ({
  id,
  fromMe: false,
  at: 1000 * id,
  history: false,
  unread: false,
  kind: "text",
  text: `mensaje ${id}`,
  truncated: false,
  fileName: null,
  seconds: null,
  reason: null,
  media: null,
  edited: false,
  deleted: false,
  theirReaction: null,
  ourReaction: null,
  status: null,
  error: null,
  sender: null,
  ...rest,
}));

const summary = vi.hoisted(() => (id: string, name: string | undefined) => ({
  id,
  name,
  phone: null,
  visibility: "active",
}));

vi.mock("#/server/inbox.functions.ts", () => ({
  getConversations: () =>
    Promise.resolve({
      ok: true,
      counts: { unread: 0, hidden: 0 },
      hasMore: false,
      conversations: Object.entries(names).map(([id, name], index) => ({
        ...summary(id, name),
        unread: 0,
        last: message(index),
      })),
    }),
  getConversation: server.getConversation,
  sendReply: server.sendReply,
  uploadFile: server.uploadFile,
  markMessagesRead: server.markMessagesRead,
}));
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
      connection: server.connection,
      pairedAt: 1,
      whatsapp: null,
      address: "https://clockwerk.test/grimstroke/an-id",
    }),
}));
vi.mock("#/server/sign-in.functions.ts", () => ({}));
vi.mock("#/server/media-store.ts", () => ({}));
vi.mock("#/server/with-organization.ts", () => ({}));
vi.mock("#/styles.css?url", () => ({ default: undefined }));

function conversation(id: keyof typeof names, messages = [message(1)]) {
  return { ok: true, conversation: summary(id, names[id]), hasEarlier: false, messages };
}

beforeEach(() => {
  server.connection = "connected";
  server.getConversation.mockReset();
  server.getConversation.mockImplementation(
    ({ data }: { data: { conversationId: keyof typeof names } }) =>
      Promise.resolve(conversation(data.conversationId)),
  );
  server.sendReply.mockReset();
  server.sendReply.mockResolvedValue({ ok: true });
  server.uploadFile.mockReset();
  server.markMessagesRead.mockReset();
  server.markMessagesRead.mockResolvedValue({ ok: true });
});

async function open(id: string) {
  const router = getRouter(createMemoryHistory({ initialEntries: [`/conversaciones/${id}`] }));
  render(<RouterProvider router={router} />, { container: document });
  return screen.findByRole("textbox", { name: "Respuesta" });
}

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("answering", () => {
  it("offers no reply box for the conversation left behind while the next one loads", async () => {
    await open("ana");
    server.getConversation.mockReturnValue(new Promise(() => {}));
    fireEvent.click(screen.getByRole("link", { name: /Bruno Ejemplo/ }));

    await waitFor(() => expect(screen.queryByRole("textbox", { name: "Respuesta" })).toBeNull());
  });

  it("keeps a reply that did not go, and tries again as the same one", async () => {
    const field = await open("ana");
    server.sendReply.mockRejectedValueOnce(new Error("down"));
    fireEvent.input(field, { target: { value: "Sí, hay" } });
    press("Enviar");
    await screen.findByText("No pudimos enviar la respuesta. Probá de nuevo.");
    expect(field).toHaveProperty("value", "Sí, hay");
    press("Enviar");
    await waitFor(() => expect(field).toHaveProperty("value", ""));

    const [first, second] = server.sendReply.mock.calls.map(([call]) => call.data);
    expect(first).toMatchObject({ conversationId: "ana", text: "Sí, hay" });
    expect(second?.replyId).toBe(first?.replyId);

    fireEvent.input(field, { target: { value: "Sí, hay" } });
    press("Enviar");
    await waitFor(() => expect(server.sendReply).toHaveBeenCalledTimes(3));
    expect(server.sendReply.mock.calls[2]?.[0].data.replyId).not.toBe(first?.replyId);
  });

  it("queues nothing when the reply's file is refused, and says why", async () => {
    await open("ana");
    server.uploadFile.mockResolvedValue({ ok: false, reason: "tooLarge" });
    const input = document.querySelector("input[type=file]");
    const file = new File(["%PDF-"], "lista.pdf", { type: "application/pdf" });
    await act(async () => fireEvent.change(input!, { target: { files: [file] } }));
    await screen.findByText("lista.pdf");
    press("Enviar");

    await screen.findByText("El archivo pesa más de 16 MB.");
    expect(server.sendReply).not.toHaveBeenCalled();
    expect(screen.getByText("lista.pdf")).toBeTruthy();
  });

  it("says that replies wait while the office computer is away, and still takes them", async () => {
    server.connection = "disconnected";
    const field = await open("ana");
    screen.getByText("Tus respuestas salen cuando vuelva.");
    fireEvent.input(field, { target: { value: "Mañana" } });
    press("Enviar");

    await waitFor(() => expect(server.sendReply).toHaveBeenCalledTimes(1));
  });
});

describe("an open conversation", () => {
  it("marks as read what is unread in it, and only that", async () => {
    server.getConversation.mockResolvedValue(
      conversation("ana", [message(1), message(2, { unread: true })]),
    );
    await open("ana");

    await waitFor(() =>
      expect(server.markMessagesRead.mock.calls).toEqual([
        [{ data: { conversationId: "ana", messageIds: [2] } }],
      ]),
    );
  });

  it("shows nothing of a deleted message, and names every control of the rest", async () => {
    const stored = { id: "f", mime: "x", size: 1, state: "stored" as const, reason: null };
    server.getConversation.mockResolvedValue(
      conversation("ana", [
        message(1, { deleted: true, kind: "image", text: null }),
        message(2, { kind: "document", media: stored, fileName: "lista.pdf" }),
        message(3, { kind: "voice", media: stored }),
        message(4, { kind: "image", media: { ...stored, state: "unavailable" } }),
      ]),
    );
    await open("ana");

    const region = within(screen.getByRole("region", { name: "Conversación" }));
    region.getByText("Mensaje eliminado");
    region.getByText("Foto: miralo en el teléfono");
    expect(region.getByRole("link", { name: "Abrir lista.pdf" }).getAttribute("href")).toBe(
      "/api/mensajes/2/archivo",
    );
    expect(await unnamedControls(createAgent())).toEqual([]);
  });
});
