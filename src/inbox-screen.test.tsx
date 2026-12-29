// @vitest-environment jsdom
import "#/test-support/jsdom.ts";

import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vite-plus/test";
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
  toVoiceNote: Mock;
  connection: string;
}
const server = vi.hoisted((): Server => ({
  getConversation: vi.fn(),
  sendReply: vi.fn(),
  uploadFile: vi.fn(),
  markMessagesRead: vi.fn(),
  toVoiceNote: vi.fn(),
  connection: "connected",
}));
const names = vi.hoisted(() => ({ ana: "Ana Ejemplo", bruno: "Bruno Ejemplo" }));

/** A message as the object shows it (`shownMessage`). */
const message = vi.hoisted(() => (id: number, rest: Partial<ShownMessage> = {}): ShownMessage => ({
  id,
  fromMe: false,
  at: 1000 * id,
  history: false,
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
  customer: null,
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
vi.mock("#/server/quotes.functions.ts", () => ({
  getQuotes: () => Promise.resolve({ ok: true, hasMore: false, quotes: [] }),
}));
vi.mock("#/server/sign-in.functions.ts", () => ({}));
vi.mock("#/server/media-store.ts", () => ({}));
vi.mock("#/server/with-organization.ts", () => ({}));
vi.mock("#/lib/voice-note.ts", () => ({
  toVoiceNote: server.toVoiceNote,
}));
vi.mock("#/styles.css?url", () => ({ default: undefined }));

function conversation(id: keyof typeof names, messages = [message(1)], unreadIds: number[] = []) {
  return {
    ok: true,
    conversation: summary(id, names[id]),
    hasEarlier: false,
    unreadIds,
    messages,
  };
}

interface Settle<T> {
  resolve?: (value: T) => void;
  reject?: (error: Error) => void;
}

/** An answer the test gives when it wants to. */
function pending<T>() {
  const settle: Settle<T> = {};
  const promise = new Promise<T>((resolve, reject) => {
    Object.assign(settle, { resolve, reject });
  });
  return {
    promise,
    resolve: (value: T) => settle.resolve?.(value),
    reject: (error: Error) => settle.reject?.(error),
  };
}

/** The live channel, whose signals the tests give. */
class FakeSocket extends EventTarget {
  static last: FakeSocket;
  constructor() {
    super();
    FakeSocket.last = this;
  }
  close() {}
}
const signal = () => act(() => FakeSocket.last.dispatchEvent(new Event("message")));

/** A microphone: how many times it was opened, and whether it is still held. */
const microphone = { opened: 0, held: 0 };

class FakeRecorder extends EventTarget {
  static last: FakeRecorder;
  state = "inactive";
  stream: MediaStream;
  constructor(stream: MediaStream) {
    super();
    this.stream = stream;
    FakeRecorder.last = this;
  }
  start() {
    this.state = "recording";
  }
  /** What a browser does when asked to stop, and when the microphone is unplugged. */
  stop() {
    this.state = "inactive";
    this.dispatchEvent(Object.assign(new Event("dataavailable"), { data: new Blob(["voz"]) }));
    this.dispatchEvent(new Event("stop"));
  }
}

beforeEach(() => {
  // jsdom has none, and UI SDK takes no other event for a paste.
  vi.stubGlobal("ClipboardEvent", class extends Event {});
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.stubGlobal("MediaRecorder", FakeRecorder);
  Object.assign(microphone, { opened: 0, held: 0 });
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia: () => {
        microphone.opened += 1;
        microphone.held += 1;
        return Promise.resolve({ getTracks: () => [{ stop: () => (microphone.held -= 1) }] });
      },
    },
  });
  server.connection = "connected";
  server.getConversation.mockReset();
  server.getConversation.mockImplementation(
    ({ data }: { data: { conversationId: keyof typeof names } }) =>
      Promise.resolve(conversation(data.conversationId)),
  );
  server.sendReply.mockReset();
  server.sendReply.mockResolvedValue({ ok: true });
  server.uploadFile.mockReset();
  server.toVoiceNote.mockReset();
  server.toVoiceNote.mockResolvedValue(new File(["voz"], "voz.ogg", { type: "audio/ogg" }));
  server.markMessagesRead.mockReset();
  server.markMessagesRead.mockResolvedValue({ ok: true });
});

async function open(id: string) {
  const router = getRouter(createMemoryHistory({ initialEntries: [`/conversaciones/${id}`] }));
  render(<RouterProvider router={router} />, { container: document });
  return screen.findByRole("textbox", { name: "Respuesta" });
}

const paste = (field: HTMLElement, file: File) =>
  fireEvent.paste(field, {
    clipboardData: { files: [file], items: [], types: ["Files"], getData: () => "" },
  });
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

  it("marks the conversation whose reply did not go, and keeps the reply for when it opens", async () => {
    const field = await open("ana");
    const down = pending<{ ok: boolean }>();
    server.sendReply.mockReturnValueOnce(down.promise);
    fireEvent.input(field, { target: { value: "Sí, hay" } });
    press("Enviar");
    await waitFor(() => expect(server.sendReply).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("link", { name: /Bruno Ejemplo/ }));
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Respuesta" })).not.toBe(field));
    await act(async () => down.reject(new Error("down")));

    expect(screen.getByRole("textbox", { name: "Respuesta" })).toHaveProperty("value", "");
    expect(screen.queryByRole("link", { name: /Bruno Ejemplo.*Sin enviar/ })).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: /Ana Ejemplo.*Sin enviar/ }));
    await screen.findByText("No pudimos enviar la respuesta. Probá de nuevo.");
    expect(screen.getByRole("textbox", { name: "Respuesta" })).toHaveProperty("value", "Sí, hay");
  });

  it("sends a voice note apart from what is written, and again as the same one", async () => {
    const field = await open("ana");
    server.uploadFile.mockResolvedValue({ ok: true, mediaId: "voz", seconds: 1 });
    server.sendReply.mockRejectedValueOnce(new Error("down"));
    server.sendReply.mockRejectedValueOnce(new Error("down"));
    fireEvent.input(field, { target: { value: "Sí, hay" } });
    press("Enviar");
    await screen.findByText("No pudimos enviar la respuesta. Probá de nuevo.");

    // The microphone is offered only while nothing is written.
    fireEvent.input(field, { target: { value: "" } });
    press("Grabar un mensaje de voz");
    await screen.findByText(/Grabando/);
    press("Enviar el mensaje de voz");
    await screen.findByText("No pudimos enviar la respuesta. Probá de nuevo.");
    press("Enviar el mensaje de voz");
    const back = await screen.findByRole("textbox", { name: "Respuesta" });
    fireEvent.input(back, { target: { value: "Sí, hay" } });
    press("Enviar");
    await waitFor(() => expect(back).toHaveProperty("value", ""));

    const sent = server.sendReply.mock.calls.map(([call]) => call.data);
    expect(sent).toMatchObject([
      { text: "Sí, hay", media: null },
      { text: "", media: { id: "voz" } },
      { text: "", media: { id: "voz" } },
      { text: "Sí, hay", media: null },
    ]);
    expect(sent[2]?.replyId).toBe(sent[1]?.replyId);
    expect(sent[3]?.replyId).toBe(sent[0]?.replyId);
    expect(sent[1]?.replyId).not.toBe(sent[0]?.replyId);
  });

  it("opens the microphone once however often it is pressed, and lets go of it", async () => {
    await open("ana");
    press("Grabar un mensaje de voz");
    press("Grabar un mensaje de voz");
    await screen.findByText(/Grabando/);
    expect(microphone).toEqual({ opened: 1, held: 1 });
    press("Descartar el mensaje de voz");
    await screen.findByRole("textbox", { name: "Respuesta" });

    expect(microphone).toEqual({ opened: 1, held: 0 });
    expect(server.uploadFile).not.toHaveBeenCalled();
  });

  it("keeps a recording that could not be prepared, through a look at another conversation", async () => {
    await open("ana");
    const preparing = pending<File>();
    server.toVoiceNote.mockReturnValueOnce(preparing.promise);
    server.uploadFile.mockResolvedValue({ ok: true, mediaId: "voz", seconds: 1 });
    press("Grabar un mensaje de voz");
    await screen.findByText(/Grabando/);
    press("Enviar el mensaje de voz");
    await waitFor(() => expect(server.toVoiceNote).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("link", { name: /Bruno Ejemplo/ }));
    await screen.findByRole("textbox", { name: "Respuesta" });

    // Back while it is prepared, nothing else can be sent or recorded over it.
    fireEvent.click(screen.getByRole("link", { name: /Ana Ejemplo/ }));
    const again = await screen.findByRole("button", { name: "Enviar el mensaje de voz" });
    expect(again).toHaveProperty("ariaDisabled", "true");
    await act(async () => preparing.reject(new Error("no network")));
    await screen.findByRole("link", { name: /Ana Ejemplo.*Sin enviar/ });
    expect(server.sendReply).not.toHaveBeenCalled();

    press("Enviar el mensaje de voz");
    await waitFor(() => expect(server.sendReply).toHaveBeenCalledTimes(1));
    expect(server.toVoiceNote.mock.calls[1]).toEqual(server.toVoiceNote.mock.calls[0]);
  });

  it("lets nobody discard a voice note once it was sent, while the browser hands it over", async () => {
    await open("ana");
    server.uploadFile.mockResolvedValue({ ok: true, mediaId: "voz", seconds: 1 });
    press("Grabar un mensaje de voz");
    await screen.findByText(/Grabando/);
    const { last } = FakeRecorder;
    const stop = vi.spyOn(last, "stop").mockImplementation(() => {});
    press("Enviar el mensaje de voz");
    await waitFor(() => expect(stop).toHaveBeenCalledTimes(1));
    const discard = screen.getByRole("button", { name: "Descartar el mensaje de voz" });
    expect(discard).toHaveProperty("ariaDisabled", "true");
    stop.mockRestore();
    act(() => last.stop());

    await waitFor(() => expect(server.sendReply).toHaveBeenCalledTimes(1));
  });

  it("says when the microphone went away, and sends what was recorded before", async () => {
    await open("ana");
    server.uploadFile.mockResolvedValue({ ok: true, mediaId: "voz", seconds: 1 });
    press("Grabar un mensaje de voz");
    await screen.findByText(/Grabando/);
    act(() => FakeRecorder.last.stop());
    await screen.findByText(/El micrófono se desconectó/);
    expect(screen.queryByText(/Grabando/)).toBeNull();
    press("Enviar el mensaje de voz");

    await waitFor(() => expect(server.sendReply).toHaveBeenCalledTimes(1));
    expect(server.toVoiceNote.mock.calls[0]?.[0]).toHaveProperty("size", 3);
  });

  it("queues nothing when the reply's file is refused, and says why", async () => {
    const field = await open("ana");
    server.uploadFile.mockResolvedValue({ ok: false, reason: "tooLarge" });
    paste(field, new File(["%PDF-"], "lista.pdf", { type: "application/pdf" }));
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
  it("offers the way back to the list, and another try, when it did not load", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    server.getConversation.mockRejectedValue(new Error("down"));
    onTestFinished(() => void vi.restoreAllMocks());
    const router = getRouter(createMemoryHistory({ initialEntries: ["/conversaciones/ana"] }));
    render(<RouterProvider router={router} />, { container: document });

    const retry = await screen.findByRole("button", { name: "Probar de nuevo" });
    expect(screen.getByRole("link", { name: "Volver a Conversaciones" })).toBeTruthy();
    server.getConversation.mockResolvedValue(conversation("ana"));
    fireEvent.click(retry);
    expect(await screen.findByRole("textbox", { name: "Respuesta" })).toBeTruthy();
  });

  it("marks as read all that is unread in it, and again if that failed", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onTestFinished(() => void vi.useRealTimers());
    server.getConversation.mockResolvedValue(conversation("ana", [message(3)], [2, 3]));
    server.markMessagesRead.mockRejectedValueOnce(new Error("down"));
    await open("ana");
    await waitFor(() => expect(server.markMessagesRead).toHaveBeenCalledTimes(1));
    await act(() => vi.advanceTimersByTimeAsync(5000));

    const asked = { data: { conversationId: "ana", messageIds: [2, 3] } };
    expect(server.markMessagesRead.mock.calls).toEqual([[asked], [asked]]);
  });

  it("is read again when something changed while it was first being read", async () => {
    await open("ana");
    const first = pending<ReturnType<typeof conversation>>();
    server.getConversation.mockReturnValueOnce(first.promise);
    server.getConversation.mockResolvedValue(
      conversation("bruno", [message(1), message(2, { text: "lo último" })]),
    );
    const before = server.getConversation.mock.calls.length;
    fireEvent.click(screen.getByRole("link", { name: /Bruno Ejemplo/ }));
    await waitFor(() => expect(server.getConversation).toHaveBeenCalledTimes(before + 1));
    await signal();
    await act(async () => first.resolve(conversation("bruno")));

    await screen.findByText("lo último");
  });

  it("is read again when something changed while its earlier messages were being read again", async () => {
    const older = message(1, { text: "lo de antes" });
    server.getConversation.mockResolvedValue({ ...conversation("ana"), hasEarlier: true });
    await open("ana");
    server.getConversation.mockResolvedValue(conversation("ana", [older, message(2)]));
    press("Ver mensajes anteriores");
    await screen.findByText("lo de antes");

    // Opened anew it shows few again, and what it read of the rest is out of date.
    server.getConversation.mockResolvedValue(conversation("bruno"));
    fireEvent.click(screen.getByRole("link", { name: /Bruno Ejemplo/ }));
    await waitFor(() => expect(screen.queryByText("lo de antes")).toBeNull());
    server.getConversation.mockResolvedValue({ ...conversation("ana"), hasEarlier: true });
    await signal();
    fireEvent.click(screen.getByRole("link", { name: /Ana Ejemplo/ }));
    await screen.findByRole("button", { name: "Ver mensajes anteriores" });
    await signal();
    const stale = pending<ReturnType<typeof conversation>>();
    server.getConversation.mockReturnValueOnce(stale.promise);
    press("Ver mensajes anteriores");
    server.getConversation.mockResolvedValue(
      conversation("ana", [older, message(2), message(3, { text: "lo último" })]),
    );
    await signal();
    await act(async () => stale.resolve(conversation("ana", [older, message(2)])));

    await screen.findByText("lo último");
  });

  it("keeps what is written when its earlier messages cannot be read, and says so", async () => {
    server.getConversation.mockResolvedValue({ ...conversation("ana"), hasEarlier: true });
    const field = await open("ana");
    fireEvent.input(field, { target: { value: "Sí, hay" } });
    server.getConversation.mockRejectedValueOnce(new Error("down"));
    press("Ver mensajes anteriores");
    await screen.findByText("No pudimos traerlos. Probá de nuevo.");
    expect(screen.getByRole("textbox", { name: "Respuesta" })).toHaveProperty("value", "Sí, hay");

    server.getConversation.mockResolvedValue(
      conversation("ana", [message(1, { text: "lo de antes" }), message(2)]),
    );
    press("Ver mensajes anteriores");
    await screen.findByText("lo de antes");
    expect(screen.getByRole("textbox", { name: "Respuesta" })).toHaveProperty("value", "Sí, hay");
  });

  it("shows in bold what WhatsApp does, and says the rest as it was written", async () => {
    server.getConversation.mockResolvedValue(
      conversation("ana", [message(1, { text: "Son 2*3*4:\n*Total: $ 1*" })]),
    );
    await open("ana");

    const bold = await screen.findByText("Total: $ 1");
    expect(bold.tagName).toBe("STRONG");
    expect(bold.parentElement?.textContent).toBe("Son 2*3*4:\nTotal: $ 1");
  });

  it("shows nothing of a deleted message, and names every control of the rest", async () => {
    const stored = { id: "f", mime: "x", size: 1, state: "stored" as const, reason: null };
    server.getConversation.mockResolvedValue(
      conversation("ana", [
        message(1, { deleted: true, kind: "image", text: "el precio viejo", media: stored }),
        message(2, { kind: "document", media: stored, fileName: "lista.pdf" }),
        message(3, { kind: "voice", media: stored }),
        message(4, { kind: "image", media: { ...stored, state: "unavailable" } }),
      ]),
    );
    await open("ana");

    const region = within(screen.getByRole("region", { name: "Conversación" }));
    region.getByText("Mensaje eliminado");
    expect(region.queryByText("el precio viejo")).toBeNull();
    expect(region.queryByRole("img")).toBeNull();
    region.getByText("Foto: miralo en el teléfono");
    expect(region.getByRole("link", { name: "Abrir lista.pdf" }).getAttribute("href")).toBe(
      "/api/mensajes/2/archivo",
    );
    expect(await unnamedControls(createAgent())).toEqual([]);
  });

  it("a reaction to a message that only the phone shows is seen all the same", async () => {
    server.getConversation.mockResolvedValue(
      conversation("ana", [
        message(1, { kind: "unsupported", text: null, reason: "video", theirReaction: "👍" }),
      ]),
    );
    await open("ana");
    expect(screen.getByText(/se ve en el teléfono/)).toBeTruthy();
    expect(screen.getByText("👍")).toBeTruthy();
  });
});
