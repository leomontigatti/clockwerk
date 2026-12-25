import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import type { JsonObject } from "#/dev/fake-grimstroke.ts";
import {
  refuseMessage,
  setUpPairedOrganization,
  setUpTestOrganization,
  staffCaller,
} from "#/organization/organization.test-support.ts";

afterEach(() => {
  vi.useRealTimers();
});

type Setup = Awaited<ReturnType<typeof setUpPairedOrganization>>;
type Computer = Awaited<ReturnType<Setup["connect"]>>;

const ana = "lid:1";
const chat = (chatId = ana, rest: JsonObject = {}) => ({
  type: "chat",
  chat_id: chatId,
  phone: null,
  name: "Ana Ejemplo",
  replaces: [],
  ...rest,
});
const says = (messageId: string, at: number, text: string, rest: JsonObject = {}) => ({
  type: "message",
  chat_id: ana,
  message_id: messageId,
  from_me: false,
  at,
  history: false,
  kind: "text",
  text,
  ...rest,
});
const about = (type: string, messageId: string, at: number, rest: JsonObject = {}) => ({
  type,
  chat_id: ana,
  from_me: false,
  message_id: messageId,
  at,
  ...rest,
});

async function handOver(computer: Computer, ...items: JsonObject[]) {
  const acknowledged = computer.handOver(items);
  await vi.waitFor(() => expect(acknowledged()).toBe(true));
}

async function list(
  { organization }: Setup,
  visibility: ("active" | "ignored" | "hidden")[] = ["active", "ignored"],
  search = "",
) {
  const read = await organization.conversations(staffCaller, { visibility, search });
  if (!read.ok) {
    throw new Error(read.reason);
  }
  return read.conversations;
}

/** The one conversation the test made. */
async function only(at: Setup) {
  const [first] = await list(at);
  if (!first) {
    throw new Error("no conversation");
  }
  return first;
}

/** That conversation, with its messages. */
async function thread(at: Setup) {
  const { id: conversationId } = await only(at);
  const read = await at.organization.conversation(staffCaller, { conversationId });
  if (!read.ok) {
    throw new Error(read.reason);
  }
  return read;
}

const texts = async (at: Setup) => (await thread(at)).messages.map(({ text }) => text);

async function reply(at: Setup, conversationId: string, text: string) {
  const input = { conversationId, text, replyId: crypto.randomUUID() };
  expect(await at.organization.reply(staffCaller, input)).toEqual({ ok: true });
}

describe("taking messages in", () => {
  it("stores a message that comes twice once, whether in one batch or after a reconnect", async () => {
    const at = await setUpPairedOrganization();
    const hello = [chat(), says("M1", 1000, "Hola")];
    await handOver(await at.connect(), ...hello, ...hello);
    await handOver(await at.connect(), ...hello);

    expect(await texts(at)).toEqual(["Hola"]);
  });

  it("tells apart messages that share an id, by side and by contact", async () => {
    const at = await setUpPairedOrganization();
    await handOver(
      await at.connect(),
      chat(),
      says("M1", 1000, "Hola"),
      says("M1", 2000, "Buenas", { from_me: true }),
      chat("lid:2"),
      says("M1", 3000, "Otra", { chat_id: "lid:2" }),
    );

    const conversations = await list(at);
    expect(conversations.map(({ last }) => last.text)).toEqual(["Otra", "Buenas"]);
    const first = await at.organization.conversation(staffCaller, {
      conversationId: conversations[1]!.id,
    });
    expect(first).toMatchObject({ messages: [{ text: "Hola" }, { text: "Buenas" }] });
  });

  it("shows messages of one instant by arrival, though one was edited before it came", async () => {
    const at = await setUpPairedOrganization();
    await handOver(
      await at.connect(),
      chat(),
      about("edit", "M2", 2000, { text: "segundo, corregido" }),
      says("M1", 1000, "primero"),
      says("M2", 1000, "segundo"),
    );

    expect(await texts(at)).toEqual(["primero", "segundo, corregido"]);
  });

  it("tells of an edit, not of what it replaced, whether it was cut", async () => {
    const at = await setUpPairedOrganization();
    await handOver(
      await at.connect(),
      chat(),
      says("M1", 1000, "cortado", { truncated: true }),
      about("edit", "M1", 3000, { text: "entero" }),
      says("M2", 2000, "entero"),
      about("edit", "M2", 3000, { text: "cortado", truncated: true }),
    );

    const { messages } = await thread(at);
    expect(messages.map(({ truncated }) => truncated)).toEqual([false, true]);
  });

  it("sets aside an item that cannot be stored, and takes in the rest of its batch", async () => {
    const at = await setUpPairedOrganization();
    await refuseMessage(at.organization, "M1");
    await handOver(await at.connect(), chat(), says("M1", 1000, "uno"), says("M2", 2000, "dos"));

    expect(await texts(at)).toEqual(["dos"]);
  });

  it("shows messages by their own time, then by arrival, with history among the new ones", async () => {
    const at = await setUpPairedOrganization();
    await handOver(
      await at.connect(),
      chat(),
      says("M3", 3000, "tercero"),
      says("M1", 1000, "primero", { history: true }),
      says("M4", 3000, "cuarto"),
      says("M2", 2000, "segundo", { history: true }),
    );

    const { messages } = await thread(at);
    expect(messages.map(({ text, history }) => [text, history])).toEqual([
      ["primero", true],
      ["segundo", true],
      ["tercero", false],
      ["cuarto", false],
    ]);
  });

  it("applies what is said of a message before it comes, and shows nothing until it does", async () => {
    const at = await setUpPairedOrganization();
    const computer = await at.connect();
    await handOver(
      computer,
      chat(),
      about("edit", "M1", 2000, { text: "corregido" }),
      about("reaction", "M1", 2000, { by_me: true, emoji: "👍" }),
      about("delete", "M2", 2000),
      { type: "receipt", chat_id: ana, message_ids: ["M3"], status: "read", at: 2000 },
    );
    expect(await list(at)).toEqual([]);

    await handOver(
      computer,
      says("M1", 1000, "original"),
      says("M2", 1001, "borrado"),
      says("M3", 1002, "nuestro", { from_me: true }),
    );
    const { messages } = await thread(at);
    expect(messages).toMatchObject([
      { text: "corregido", edited: true, ourReaction: "👍" },
      { text: null, deleted: true },
      { text: "nuestro", status: "read", sender: null },
    ]);
  });

  it("keeps the later of two edits and of two reactions by a side, whichever comes last", async () => {
    const at = await setUpPairedOrganization();
    await handOver(
      await at.connect(),
      chat(),
      says("M1", 1000, "original"),
      about("edit", "M1", 3000, { text: "la última" }),
      about("edit", "M1", 2000, { text: "la primera" }),
      about("reaction", "M1", 3000, { by_me: false, emoji: null }),
      about("reaction", "M1", 2000, { by_me: false, emoji: "👍" }),
    );

    expect((await thread(at)).messages).toMatchObject([{ text: "la última", theirReaction: null }]);
  });

  it("replaces a message it could not show with a later copy it can", async () => {
    const at = await setUpPairedOrganization();
    const undecryptable = { kind: "unsupported", reason: "undecryptable", text: undefined };
    await handOver(
      await at.connect(),
      chat(),
      says("M1", 1000, "", undecryptable),
      says("M1", 1000, "Hola"),
      says("M1", 1000, "", undecryptable),
    );

    expect((await thread(at)).messages).toMatchObject([{ kind: "text", text: "Hola" }]);
  });

  it("knows a file from its message, and that one will never come", async () => {
    const at = await setUpPairedOrganization();
    const file = (digit: string) => ({
      media_id: digit.repeat(64),
      mime: "application/pdf",
      size: 9,
    });
    const pdf = (digit: string) => ({ kind: "document", media: file(digit), file_name: "a.pdf" });
    await handOver(
      await at.connect(),
      chat(),
      says("M1", 1000, "", pdf("a")),
      says("M2", 2000, "", pdf("b")),
      { type: "media_unavailable", media_id: "b".repeat(64), reason: "expired" },
    );

    expect((await thread(at)).messages).toMatchObject([
      { fileName: "a.pdf", media: { id: "a".repeat(64), state: "awaited" } },
      { media: { state: "unavailable", reason: "expired" } },
    ]);
  });

  it("stores the rest of a batch that holds an item it does not know, or cannot read", async () => {
    const at = await setUpPairedOrganization();
    await handOver(
      await at.connect(),
      chat(),
      { type: "poll", chat_id: ana },
      says("M1", 1000, "", { text: 7 }),
      says("M2", 2000, "Hola"),
    );

    expect(await texts(at)).toEqual(["Hola"]);
  });
});

describe("a contact whose id changes", () => {
  it("keeps one conversation, its messages once, and takes later items under the old id", async () => {
    const at = await setUpPairedOrganization();
    const computer = await at.connect();
    const old = { chat_id: "pn:5491100000001" };
    await handOver(
      computer,
      chat("pn:5491100000001"),
      says("M1", 1000, "uno", old),
      says("M2", 2000, "dos", old),
      chat(),
      says("M2", 2000, "dos"),
      says("M3", 3000, "tres"),
      about("edit", "M2", 4000, { ...old, text: "dos, corregido" }),
    );
    expect(await list(at)).toHaveLength(2);

    await handOver(
      computer,
      chat(ana, { replaces: ["pn:5491100000001"] }),
      says("M4", 5000, "cuatro", old),
    );
    expect(await list(at)).toHaveLength(1);
    expect(await texts(at)).toEqual(["uno", "dos, corregido", "tres", "cuatro"]);
  });

  it("stays hidden, under the same conversation", async () => {
    const at = await setUpPairedOrganization();
    const computer = await at.connect();
    await handOver(computer, chat("pn:1"), says("M1", 1000, "uno", { chat_id: "pn:1" }));
    const { id } = await only(at);
    await at.organization.setVisibility(staffCaller, { conversationId: id, visibility: "hidden" });

    await handOver(computer, chat(ana, { replaces: ["pn:1"] }));

    expect(await list(at, ["hidden"])).toMatchObject([{ id }]);
  });

  it("stays hidden when messages had already come under the new id", async () => {
    const at = await setUpPairedOrganization();
    const computer = await at.connect();
    await handOver(computer, chat("pn:1"), says("M1", 1000, "uno", { chat_id: "pn:1" }));
    const { id: conversationId } = await only(at);
    await at.organization.setVisibility(staffCaller, { conversationId, visibility: "hidden" });

    await handOver(computer, chat(), says("M2", 2000, "dos"), chat(ana, { replaces: ["pn:1"] }));

    expect(await list(at)).toEqual([]);
    expect(await list(at, ["hidden"])).toMatchObject([{ unread: 2, last: { text: "dos" } }]);
  });

  it("stays hidden when its new id was only ignored", async () => {
    const at = await setUpPairedOrganization();
    const computer = await at.connect();
    const items = [says("M1", 1000, "uno", { chat_id: "pn:1" }), says("M2", 2000, "dos")];
    await handOver(computer, chat("pn:1"), chat(), ...items);
    const [newer, older] = await list(at);
    const set = (conversationId: string, visibility: "ignored" | "hidden") =>
      at.organization.setVisibility(staffCaller, { conversationId, visibility });
    await set(newer!.id, "ignored");
    await set(older!.id, "hidden");

    await handOver(computer, chat(ana, { replaces: ["pn:1"] }));

    expect(await list(at)).toEqual([]);
    expect(await list(at, ["hidden"])).toHaveLength(1);
  });

  it("leaves a conversation with its contact when the phone it had goes to another", async () => {
    const at = await setUpPairedOrganization();
    await handOver(
      await at.connect(),
      chat(ana, { replaces: ["pn:1"] }),
      says("M1", 1000, "de Ana"),
      chat("lid:2", { name: "Otra Persona", replaces: ["pn:1"] }),
      says("M2", 2000, "de otra", { chat_id: "pn:1" }),
    );

    expect((await list(at)).map(({ name, last }) => [name, last.text])).toEqual([
      ["Otra Persona", "de otra"],
      ["Ana Ejemplo", "de Ana"],
    ]);
  });

  it("keeps one conversation when the batch that changed its id comes again, with more", async () => {
    const at = await setUpPairedOrganization();
    const news = [
      chat("pn:1"),
      says("M1", 1000, "uno", { chat_id: "pn:1" }),
      chat(ana, { replaces: ["pn:1"] }),
    ];
    await handOver(await at.connect(), ...news);
    // Lost twice, and grouped another way the second time.
    await handOver(await at.connect(), ...news.slice(0, 2));
    await handOver(await at.connect(), ...news, says("M2", 2000, "dos"));

    expect(await list(at)).toHaveLength(1);
    expect(await texts(at)).toEqual(["uno", "dos"]);
  });

  it("counts as read what was answered under the new id before the two were one", async () => {
    const at = await setUpPairedOrganization();
    await handOver(
      await at.connect(),
      chat("pn:1"),
      says("M1", 1000, "uno", { chat_id: "pn:1" }),
      chat(),
      says("P1", 2000, "respuesta", { from_me: true }),
      chat(ana, { replaces: ["pn:1"] }),
    );

    expect(await list(at)).toMatchObject([{ unread: 0 }]);
  });

  it("never mixes two people who had the same phone when their news comes twice", async () => {
    const at = await setUpPairedOrganization();
    const phone = "pn:5491100000001";
    const news = [
      chat(phone),
      says("M1", 1000, "la primera", { chat_id: phone }),
      chat(ana, { replaces: [phone] }),
      chat(phone, { name: "Otra Persona" }),
      says("M2", 2000, "la segunda", { chat_id: phone }),
    ];
    await handOver(await at.connect(), ...news);
    await handOver(await at.connect(), ...news);

    const conversations = await list(at);
    expect(conversations.map(({ name }) => name)).toEqual(["Otra Persona", "Ana Ejemplo"]);
    const threads = await Promise.all(
      conversations.map(({ id: conversationId }) =>
        at.organization.conversation(staffCaller, { conversationId }),
      ),
    );
    expect(threads).toMatchObject([
      { messages: [{ text: "la segunda" }] },
      { messages: [{ text: "la primera" }] },
    ]);
  });

  it("takes in news that only starts as the last batch did", async () => {
    const at = await setUpPairedOrganization();
    const phone = "pn:5491100000001";
    await handOver(
      await at.connect(),
      chat(phone),
      says("M1", 1000, "la primera", { chat_id: phone }),
      chat(ana, { replaces: [phone] }),
    );
    await handOver(
      await at.connect(),
      chat(phone),
      says("M2", 2000, "la segunda", { chat_id: phone }),
    );

    expect((await list(at)).map(({ last }) => last.text)).toEqual(["la segunda", "la primera"]);
  });

  it("never mixes two people who had the same phone, one after the other", async () => {
    const at = await setUpPairedOrganization();
    const phone = "pn:5491100000001";
    await handOver(
      await at.connect(),
      chat(phone),
      says("M1", 1000, "la primera", { chat_id: phone }),
      chat(ana, { replaces: [phone], phone: "5491100000001" }),
      chat(phone, { name: "Otra Persona", phone: "5491100000001" }),
      says("M2", 2000, "la segunda", { chat_id: phone }),
      chat("lid:2", { name: "Otra Persona", phone: "5491100000001", replaces: [phone] }),
      says("M3", 3000, "la segunda, de nuevo", { chat_id: phone }),
    );

    expect((await list(at)).map(({ name, phone: at, last }) => [name, at, last.text])).toEqual([
      ["Otra Persona", "5491100000001", "la segunda, de nuevo"],
      ["Ana Ejemplo", null, "la primera"],
    ]);
  });
});

describe("the outbox", () => {
  async function withConversation(at: Setup, status?: Parameters<Setup["connect"]>[0]) {
    const computer = await at.connect(status);
    await handOver(computer, chat(), says("M1", 1000, "Hola"));
    const { id } = await only(at);
    return { computer, id };
  }
  const sends = (computer: Computer) =>
    computer.asked.filter(({ type }) => type === "send").map(({ text }) => text);
  const statuses = async (at: Setup) =>
    (await thread(at)).messages.filter(({ fromMe }) => fromMe).map(({ status }) => status);

  async function disconnect(at: Setup, computer: Computer) {
    computer.socket.close();
    await vi.waitFor(async () => {
      expect(await at.organization.grimstroke(staffCaller)).toMatchObject({
        connection: "disconnected",
      });
    });
  }

  it("holds replies while the computer is away, then sends each once, in order, one at a time", async () => {
    const at = await setUpPairedOrganization();
    const { computer, id } = await withConversation(at);
    await disconnect(at, computer);
    for (const text of ["uno", "dos", "tres"]) {
      await reply(at, id, text);
    }
    expect(await at.organization.grimstroke(staffCaller)).toMatchObject({ waitingReplies: 3 });

    const back = await at.connect();
    for (const sent of [1, 2, 3]) {
      await vi.waitFor(() => expect(sends(back)).toHaveLength(sent));
      // A new status changes nothing while one has no answer.
      back.status({});
      await handOver(back);
      expect(sends(back)).toHaveLength(sent);
      back.answer(back.asked.at(-1)!.message_id);
    }
    await vi.waitFor(async () => expect(await statuses(at)).toEqual(["sent", "sent", "sent"]));
    expect(sends(back)).toEqual(["uno", "dos", "tres"]);
    const again = await at.connect();
    await handOver(again);
    expect(sends(again)).toEqual([]);
  });

  it("asks again for a reply with no answer when the connection returns, unchanged", async () => {
    const at = await setUpPairedOrganization();
    const { computer, id } = await withConversation(at);
    await reply(at, id, "uno");
    await vi.waitFor(() => expect(sends(computer)).toEqual(["uno"]));
    await handOver(computer, chat("lid:9", { replaces: [ana] }));

    const back = await at.connect();
    await vi.waitFor(() => expect(sends(back)).toEqual(["uno"]));
    expect(back.asked).toEqual(computer.asked);
  });

  it("waits for WhatsApp to be connected before it sends", async () => {
    const at = await setUpPairedOrganization();
    const { computer, id } = await withConversation(at, { whatsapp: "connecting" });
    await reply(at, id, "uno");
    await handOver(computer);
    expect(sends(computer)).toEqual([]);

    computer.status({});
    await vi.waitFor(() => expect(sends(computer)).toEqual(["uno"]));
  });

  it("queues a reply the browser sends twice only once", async () => {
    const at = await setUpPairedOrganization();
    const { id } = await withConversation(at);
    const input = { conversationId: id, text: "uno", replyId: crypto.randomUUID() };
    await at.organization.reply(staffCaller, input);
    await at.organization.reply(staffCaller, input);

    expect(await statuses(at)).toHaveLength(1);
  });

  it("shows a waiting reply last, and once it went, at the time it went", async () => {
    const at = await setUpPairedOrganization();
    const { computer, id } = await withConversation(at, { whatsapp: "connecting" });
    await reply(at, id, "nuestra");
    const later = Date.now() + 60_000;
    await handOver(computer, says("M2", later, "mientras tanto"));
    expect(await texts(at)).toEqual(["Hola", "mientras tanto", "nuestra"]);

    computer.status({});
    await vi.waitFor(() => expect(sends(computer)).toHaveLength(1));
    computer.answer(computer.asked.at(-1)!.message_id, { status: "sent", at: later + 1000 });
    await vi.waitFor(async () => expect(await statuses(at)).toEqual(["sent"]));
    await handOver(computer, says("M3", later + 2000, "después"));
    expect(await texts(at)).toEqual(["Hola", "mientras tanto", "nuestra", "después"]);
  });

  it("never sends again a reply that failed or may have gone, and goes on with the next", async () => {
    const at = await setUpPairedOrganization();
    const { computer, id } = await withConversation(at);
    for (const text of ["uno", "dos", "tres"]) {
      await reply(at, id, text);
    }
    await vi.waitFor(() => expect(sends(computer)).toHaveLength(1));
    computer.answer(computer.asked.at(-1)!.message_id, { status: "failed", error: "rejected" });
    await vi.waitFor(() => expect(sends(computer)).toHaveLength(2));
    computer.answer(computer.asked.at(-1)!.message_id, { status: "unknown" });
    await vi.waitFor(() => expect(sends(computer)).toEqual(["uno", "dos", "tres"]));

    expect(await statuses(at)).toEqual(["failed", "unknown", "sending"]);
    expect((await thread(at)).messages.at(1)).toMatchObject({ error: "rejected" });
  });

  it("moves forward with receipts, never back, one that comes before the answer included", async () => {
    const at = await setUpPairedOrganization();
    const { computer, id } = await withConversation(at);
    await reply(at, id, "uno");
    await vi.waitFor(() => expect(sends(computer)).toHaveLength(1));
    const { message_id } = computer.asked.at(-1)!;
    const receipt = (status: string) => ({
      type: "receipt",
      chat_id: ana,
      message_ids: [message_id],
      status,
      at: 1,
    });
    await handOver(computer, receipt("read"));
    computer.answer(message_id);
    await handOver(computer, receipt("delivered"));

    expect(await statuses(at)).toEqual(["read"]);
  });

  it("does not know what became of a reply whose link ended, and sends it no more", async () => {
    const at = await setUpPairedOrganization();
    const { computer, id } = await withConversation(at);
    await reply(at, id, "uno");
    await reply(at, id, "dos");
    await vi.waitFor(() => expect(sends(computer)).toEqual(["uno"]));

    const back = await at.connect({ link_id: "another-link" });
    await vi.waitFor(() => expect(sends(back)).toEqual(["dos"]));
    expect(back.asked.at(-1)).toMatchObject({ link_id: "another-link" });
    expect(await statuses(at)).toEqual(["unknown", "sending"]);
  });

  it("takes a stale link as failed the first time, and as unknown for one asked again", async () => {
    const at = await setUpPairedOrganization();
    const { computer, id } = await withConversation(at);
    const stale = { status: "failed", error: "stale_link" };
    await reply(at, id, "uno");
    await vi.waitFor(() => expect(sends(computer)).toHaveLength(1));
    computer.answer(computer.asked.at(-1)!.message_id, stale);
    await vi.waitFor(async () => expect(await statuses(at)).toEqual(["failed"]));

    await reply(at, id, "dos");
    await vi.waitFor(() => expect(sends(computer)).toHaveLength(2));
    const back = await at.connect();
    await vi.waitFor(() => expect(sends(back)).toEqual(["dos"]));
    back.answer(back.asked.at(-1)!.message_id, stale);
    await vi.waitFor(async () => expect(await statuses(at)).toEqual(["failed", "unknown"]));
  });

  it("never sends what was written for one number from another linked later", async () => {
    const at = await setUpPairedOrganization();
    const { computer, id } = await withConversation(at);
    computer.status({ whatsapp: "unlinked", link_id: null, phone: null });
    await reply(at, id, "uno");
    computer.status({ link_id: "another-link", phone: "5491100000099" });
    await handOver(computer);

    expect(sends(computer)).toEqual([]);
    expect((await thread(at)).messages.at(-1)).toMatchObject({
      status: "failed",
      error: "anotherNumber",
    });
  });

  it("starts no chat by phone from a number that never had it", async () => {
    const at = await setUpPairedOrganization();
    const { computer, id } = await withConversation(at);
    await handOver(computer, chat(ana, { phone: "5491100000001" }));
    computer.status({ receive: false, link_id: "another-link", phone: "5491100000099" });
    await handOver(computer);
    await reply(at, id, "uno");

    expect(sends(computer)).toEqual([]);
    expect((await thread(at)).messages.at(-1)).toMatchObject({
      status: "failed",
      error: "anotherNumber",
    });
  });

  it("goes by phone when the computer only sends, and fails for a contact with none", async () => {
    const at = await setUpPairedOrganization();
    const { computer, id } = await withConversation(at);
    computer.status({ receive: false, link_id: "send-only" });
    await handOver(computer);
    await reply(at, id, "sin teléfono");
    expect(await statuses(at)).toEqual(["failed"]);

    await handOver(computer, chat(ana, { phone: "5491100000001" }));
    await reply(at, id, "con teléfono");
    await vi.waitFor(() => expect(sends(computer)).toEqual(["con teléfono"]));
    expect(computer.asked.at(-1)).toMatchObject({ chat_id: "pn:5491100000001" });
  });

  it("refuses an empty reply and one to no conversation, and queues neither", async () => {
    const at = await setUpPairedOrganization();
    const { id } = await withConversation(at);
    const replyId = crypto.randomUUID();
    expect(
      await at.organization.reply(staffCaller, { conversationId: id, text: " \n ", replyId }),
    ).toEqual({ ok: false, reason: "invalidInput" });
    expect(
      await at.organization.reply(staffCaller, { conversationId: "none", text: "uno", replyId }),
    ).toEqual({ ok: false, reason: "notFound" });
    expect(await at.organization.grimstroke(staffCaller)).toMatchObject({ waitingReplies: 0 });
  });
});

describe("reading", () => {
  const reads = (computer: Computer) =>
    computer.asked.filter(({ type }) => type === "read").map(({ message_ids }) => message_ids);

  it("counts as unread what is new, and tells WhatsApp only of what was on screen", async () => {
    const at = await setUpPairedOrganization();
    const computer = await at.connect();
    await handOver(
      computer,
      chat(),
      says("H1", 500, "vieja", { history: true }),
      says("M1", 1000, "uno"),
      says("M2", 2000, "dos"),
    );
    const { conversation, messages } = await thread(at);
    expect(await list(at)).toMatchObject([{ unread: 2 }]);
    await handOver(computer, says("M3", 3000, "llegó recién"));
    expect(reads(computer)).toEqual([]);

    const messageIds = messages.map(({ id }) => id);
    await at.organization.markRead(staffCaller, { conversationId: conversation.id, messageIds });

    await vi.waitFor(() => expect(reads(computer)).toEqual([["M1", "M2"]]));
    expect(await list(at)).toMatchObject([{ unread: 1 }]);
  });

  it("tells it again after a reconnect until it is done, and not after", async () => {
    const at = await setUpPairedOrganization();
    const computer = await at.connect();
    await handOver(computer, chat(), says("M1", 1000, "uno"));
    const { conversation, messages } = await thread(at);
    const messageIds = messages.map(({ id }) => id);
    await at.organization.markRead(staffCaller, { conversationId: conversation.id, messageIds });

    await vi.waitFor(() => expect(reads(computer)).toEqual([["M1"]]));

    const back = await at.connect();
    await vi.waitFor(() => expect(reads(back)).toEqual([["M1"]]));
    back.readDone(back.asked[0]!);
    await handOver(back);

    const again = await at.connect();
    await handOver(again);
    expect(reads(again)).toEqual([]);
  });

  it("counts as read what was answered from the phone, even when the answer comes first", async () => {
    const at = await setUpPairedOrganization();
    await handOver(
      await at.connect(),
      chat(),
      says("P1", 2000, "respuesta", { from_me: true }),
      says("M1", 1000, "uno"),
      says("M2", 3000, "dos"),
    );

    expect(await list(at)).toMatchObject([{ unread: 1 }]);
  });

  it("counts as read what was answered from the phone", async () => {
    const at = await setUpPairedOrganization();
    await handOver(
      await at.connect(),
      chat(),
      says("M1", 1000, "uno"),
      says("P1", 2000, "respuesta", { from_me: true }),
      says("M2", 3000, "dos"),
    );

    expect(await list(at)).toMatchObject([{ unread: 1 }]);
  });

  it("names every unread message of a conversation, though it shows only the last ones", async () => {
    const at = await setUpPairedOrganization();
    await handOver(
      await at.connect(),
      chat(),
      says("M0", 500, "del pasado", { history: true }),
      says("M1", 1000, "una"),
      says("M2", 2000, "dos"),
      says("M3", 3000, "tres"),
    );
    const { id: conversationId } = await only(at);
    const read = await at.organization.conversation(staffCaller, { conversationId, limit: 1 });
    expect(read).toMatchObject({ messages: [{ text: "tres" }] });
    const messageIds = read.ok ? read.unreadIds : [];
    expect(messageIds).toHaveLength(3);

    await at.organization.markRead(staffCaller, { conversationId, messageIds });
    expect(await only(at)).toMatchObject({ unread: 0 });
  });
});

describe("the list", () => {
  it("leaves out a hidden conversation, and once restored shows all it received meanwhile", async () => {
    const at = await setUpPairedOrganization();
    const computer = await at.connect();
    await handOver(computer, chat(), says("M1", 1000, "antes"));
    const { id: conversationId } = await only(at);
    const set = (visibility: "active" | "hidden") =>
      at.organization.setVisibility(staffCaller, { conversationId, visibility });
    await set("hidden");
    await handOver(computer, says("M2", 2000, "mientras"), says("M3", 3000, "tanto"));
    expect(await list(at)).toEqual([]);
    expect(await list(at, ["hidden"])).toHaveLength(1);

    await set("active");
    expect(await list(at)).toMatchObject([{ visibility: "active", unread: 3 }]);
    expect(await texts(at)).toEqual(["antes", "mientras", "tanto"]);
  });

  it("finds by name without its accents, and by part of a phone, however it is written", async () => {
    const at = await setUpPairedOrganization();
    await handOver(
      await at.connect(),
      chat(ana, { name: "Tomás Núñez", phone: "5491100001234" }),
      says("M1", 1000, "uno"),
      chat("lid:2", { name: "Otra Persona", phone: "5491100005678" }),
      says("M1", 2000, "dos", { chat_id: "lid:2" }),
    );

    const names = async (search: string) =>
      (await list(at, undefined, search)).map(({ name }) => name);
    expect(await names("tomas nun")).toEqual(["Tomás Núñez"]);
    expect(await names("0000-56")).toEqual(["Otra Persona"]);
    expect(await names("nadie")).toEqual([]);
  });

  it("counts the unread and the hidden conversations, and shows only the unread when asked", async () => {
    const at = await setUpPairedOrganization();
    await handOver(
      await at.connect(),
      chat(),
      says("M1", 1000, "una"),
      says("M2", 2000, "dos"),
      chat("lid:2", { name: "Bruno Ejemplo" }),
      says("M3", 3000, "del pasado", { chat_id: "lid:2", history: true }),
      chat("lid:3", { name: "Carla Ejemplo" }),
      says("M4", 4000, "oculta", { chat_id: "lid:3" }),
    );
    const { id: conversationId } = (await list(at))[0]!;
    await at.organization.setVisibility(staffCaller, { conversationId, visibility: "hidden" });

    const all = await at.organization.conversations(staffCaller, {
      visibility: ["active", "ignored"],
      onlyUnread: true,
      search: "ejemplo",
    });
    expect(all).toMatchObject({
      counts: { unread: 1, hidden: 1 },
      conversations: [{ name: "Ana Ejemplo", unread: 2 }],
    });
  });

  it("refuses whoever is not a member", async () => {
    const organization = await setUpTestOrganization();
    const stranger = { userId: "user-stranger" };
    const refused = { ok: false, reason: "unauthenticated" };

    expect(await organization.conversations(stranger, { visibility: ["active"] })).toEqual(refused);
    expect(await organization.conversation(stranger, { conversationId: "any" })).toEqual(refused);
  });
});
