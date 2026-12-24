import { env } from "cloudflare:test";
import { describe, expect, it, vi } from "vite-plus/test";

import { getMedia, putMedia } from "#/dev/fake-grimstroke.ts";
import {
  setUpPairedOrganization,
  setUpTestOrganization,
  staffCaller,
} from "#/organization/organization.test-support.ts";
import { serveMessageMedia, storeUpload } from "#/server/media-store.ts";

const stranger = { userId: "user-stranger" };
const pdf = new TextEncoder().encode("%PDF-1.7 made up");

async function idOf(bytes: Uint8Array<ArrayBuffer>) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** A paired organization with one message, which carries `bytes` as a file. */
async function setUp(bytes: Uint8Array<ArrayBuffer> = pdf, mime = "application/pdf") {
  const paired = await setUpPairedOrganization();
  const { organization, network, pairing } = paired;
  const mediaId = await idOf(bytes);
  const computer = await paired.connect();
  const acknowledged = computer.handOver([
    { type: "chat", chat_id: "lid:1", phone: null, name: "Ana Ejemplo", replaces: [] },
    {
      type: "message",
      chat_id: "lid:1",
      message_id: "M1",
      from_me: false,
      at: 1000,
      history: false,
      kind: "document",
      file_name: "año.pdf",
      text: null,
      media: { media_id: mediaId, mime, size: bytes.length },
    },
  ]);
  await vi.waitFor(() => expect(acknowledged()).toBe(true));
  const listed = await organization.conversations(staffCaller, { visibility: ["active"] });
  const conversationId = listed.ok ? listed.conversations[0]!.id : "";
  const read = await organization.conversation(staffCaller, { conversationId });
  const messageId = read.ok ? read.messages[0]!.id : 0;
  // The id in the address the fake paired with, under which its files are kept.
  const store = { organization, organizationId: "an-organization" };
  const show = (headers = {}, caller = staffCaller) =>
    serveMessageMedia(
      new Request("https://clockwerk.test/file", { headers }),
      store,
      caller,
      messageId,
    );
  return { organization, network, pairing, computer, conversationId, mediaId, store, show };
}

describe("a file grimstroke brings", () => {
  it("shows in its message once it is here, and taking it again changes nothing", async () => {
    const at = await setUp();
    expect((await at.show()).status).toBe(404);

    for (const _time of ["first", "again"]) {
      expect((await putMedia(at.network, at.pairing, at.mediaId, pdf)).status).toBe(204);
      expect(new Uint8Array(await (await at.show()).arrayBuffer())).toEqual(pdf);
    }
    const shown = await at.show();
    expect(shown.headers.get("content-disposition")).toBe("inline; filename*=UTF-8''a%C3%B1o.pdf");
  });

  it("is refused for good when its bytes are not the ones announced, or nobody announced it", async () => {
    const at = await setUp();
    const other = new TextEncoder().encode("%PDF-1.7 another");

    expect((await putMedia(at.network, at.pairing, at.mediaId, other)).status).toBe(422);
    expect((await putMedia(at.network, at.pairing, await idOf(other), other)).status).toBe(422);
    expect((await at.show()).status).toBe(404);
  });

  it("is refused without the paired computer's token, and so is reading one", async () => {
    const at = await setUp();
    const revoked = { ...at.pairing, token: "made-up-token" };

    expect((await putMedia(at.network, revoked, at.mediaId, pdf)).status).toBe(401);
    expect((await at.show()).status).toBe(404);
    await putMedia(at.network, at.pairing, at.mediaId, pdf);
    expect((await getMedia(at.network, revoked, at.mediaId)).status).toBe(401);
  });
});

describe("a message's file", () => {
  it("is only a member's to see, and never one of a deleted message", async () => {
    const at = await setUp();
    await putMedia(at.network, at.pairing, at.mediaId, pdf);
    expect((await at.show({}, stranger)).status).toBe(401);

    const acknowledged = at.computer.handOver([
      { type: "delete", chat_id: "lid:1", from_me: false, message_id: "M1", at: 2000 },
    ]);
    await vi.waitFor(() => expect(acknowledged()).toBe(true));
    expect((await at.show()).status).toBe(404);
  });

  it("comes in the part a player asks for", async () => {
    const at = await setUp();
    await putMedia(at.network, at.pairing, at.mediaId, pdf);

    const part = await at.show({ range: "bytes=5-7" });
    expect([part.status, await part.text()]).toEqual([206, "1.7"]);
    expect(part.headers.get("content-range")).toBe(`bytes 5-7/${pdf.length}`);
    const rest = await at.show({ range: "bytes=9-" });
    expect(await rest.text()).toBe("made up");
  });

  it("downloads when a browser could run it as a page", async () => {
    const page = new TextEncoder().encode("<script>alert(1)</script>");
    const at = await setUp(page, "text/html");
    await putMedia(at.network, at.pairing, at.mediaId, page);

    const { headers } = await at.show();
    expect(headers.get("content-type")).toBe("application/octet-stream");
    expect(headers.get("content-disposition")).toMatch(/^attachment/);
  });
});

/** An Ogg page, as much of it as is read: where it ends, and what it holds. */
function oggPage(position: number, packet: Uint8Array<ArrayBuffer>) {
  const page = new Uint8Array(28 + packet.length);
  page.set(new TextEncoder().encode("OggS"));
  new DataView(page.buffer).setBigUint64(6, BigInt(position), true);
  page.set([1, packet.length], 26);
  page.set(packet, 28);
  return page;
}

function voiceNote({ seconds, channels = 1 }: { seconds: number; channels?: number }) {
  const head = new Uint8Array(19);
  head.set(new TextEncoder().encode("OpusHead"));
  head.set([1, channels], 8);
  return new Blob([oggPage(0, head), oggPage(seconds * 48_000, new Uint8Array(40))]);
}

/** Every file kept, whoever's it is. */
async function storedFiles() {
  const { objects } = await env.MEDIA.list();
  return objects.map(({ key }) => key);
}

describe("a file staff send", () => {
  it("goes out by what it is, when a contact sent the same under a vaguer type", async () => {
    const at = await setUp(pdf, "application/octet-stream");
    const uploaded = await storeUpload(at.store, staffCaller, new Blob([pdf]));
    const queued = await at.organization.reply(staffCaller, {
      conversationId: at.conversationId,
      replyId: crypto.randomUUID(),
      media: { id: uploaded.ok ? uploaded.mediaId : "" },
    });

    expect(queued).toEqual({ ok: true });
    await vi.waitFor(() => expect(at.computer.asked).toHaveLength(1));
    expect(at.computer.asked[0]).toMatchObject({ media: { mime: "application/pdf" } });
  });

  it.each([
    {
      what: "a PDF",
      file: new Blob([pdf]),
      frame: { kind: "document", file_name: "lista.pdf", text: "La lista" },
      text: "La lista",
      mime: "application/pdf",
    },
    {
      what: "a photo",
      file: new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])]),
      frame: { kind: "image", text: null },
      mime: "image/jpeg",
    },
    {
      what: "a voice note",
      file: voiceNote({ seconds: 7 }),
      frame: { kind: "voice", seconds: 7 },
      mime: "audio/ogg; codecs=opus",
    },
  ])("goes out as $what, and grimstroke takes its bytes", async ({ file, frame, text, mime }) => {
    const at = await setUp();
    const uploaded = await storeUpload(at.store, staffCaller, file);
    if (!uploaded.ok) {
      throw new Error(uploaded.reason);
    }
    const queued = await at.organization.reply(staffCaller, {
      conversationId: at.conversationId,
      replyId: crypto.randomUUID(),
      text,
      media: { id: uploaded.mediaId, fileName: "lista.pdf", seconds: uploaded.seconds },
    });
    expect(queued).toEqual({ ok: true });

    await vi.waitFor(() => expect(at.computer.asked).toHaveLength(1));
    const media = { media_id: uploaded.mediaId, mime, size: file.size };
    expect(at.computer.asked[0]).toMatchObject({ ...frame, media });
    const taken = await getMedia(at.network, at.pairing, uploaded.mediaId);
    expect(await taken.arrayBuffer()).toEqual(await file.arrayBuffer());
  });

  it.each([
    { what: "a type WhatsApp is not sent", file: new Blob(["<html>"]) },
    { what: "a recording in stereo", file: voiceNote({ seconds: 7, channels: 2 }) },
    { what: "a recording cut short", file: voiceNote({ seconds: 7 }).slice(0, 38) },
  ])("is refused when it is $what, and stores nothing", async ({ file }) => {
    const before = await storedFiles();
    const organization = await setUpTestOrganization();
    const store = { organization, organizationId: "an-organization" };

    expect(await storeUpload(store, staffCaller, file)).toEqual({
      ok: false,
      reason: "unsupportedFile",
    });
    expect(await storedFiles()).toEqual(before);
  });

  it("is refused from whoever is not a member, and stores nothing", async () => {
    const at = await setUp();
    const before = await storedFiles();
    const file = new Blob(["%PDF-1.7 from a stranger"]);
    expect(await storeUpload(at.store, stranger, file)).toEqual({
      ok: false,
      reason: "unauthenticated",
    });
    expect(await storedFiles()).toEqual(before);
  });

  it("is not queued before it is here", async () => {
    const at = await setUp();
    const reply = await at.organization.reply(staffCaller, {
      conversationId: at.conversationId,
      replyId: crypto.randomUUID(),
      media: { id: at.mediaId },
    });
    expect(reply).toEqual({ ok: false, reason: "invalidInput" });
    const read = await at.organization.conversation(staffCaller, {
      conversationId: at.conversationId,
    });
    expect(read).toMatchObject({ messages: [{ fileName: "año.pdf" }] });
  });
});
