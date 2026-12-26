import { env, evictDurableObject, runInDurableObject } from "cloudflare:test";
import { describe, expect, it, onTestFinished, vi } from "vite-plus/test";

import type { JsonObject } from "#/dev/fake-grimstroke.ts";
import { livePath, livePing, livePong } from "#/lib/live-updates.ts";
import {
  adminCaller,
  deactivate,
  setUpPairedOrganization,
  setUpTestOrganization,
  staffCaller,
} from "#/organization/organization.test-support.ts";
import { serveLiveSocket } from "#/server/live-socket.ts";

type Setup = Awaited<ReturnType<typeof setUpPairedOrganization>>;

const origin = "https://clockwerk.test";

/** What the Worker answers when the browser of `userId`, null when signed out, asks for the channel. */
function ask(
  organization: Setup["organization"],
  userId: string | null,
  headers: Record<string, string> = {},
) {
  const session = userId && { userId, organizationClaim: organization.name };
  return serveLiveSocket(
    new Request(`${origin}${livePath}`, { headers: { upgrade: "websocket", origin, ...headers } }),
    env,
    "betterAuth",
    () => Promise.resolve(session || null),
  );
}

/** A member's open channel, and how many signals it has heard. */
async function watch(organization: Setup["organization"]) {
  const { webSocket } = await ask(organization, staffCaller.userId);
  if (!webSocket) {
    throw new Error("the live channel was refused");
  }
  const heard: unknown[] = [];
  webSocket.accept();
  webSocket.addEventListener("message", ({ data }) => heard.push(data));
  return { heard, socket: webSocket };
}

const hello = (messageId: string): JsonObject[] => [
  { type: "chat", chat_id: "lid:1", phone: null, name: "Ana Ejemplo", replaces: [] },
  {
    type: "message",
    chat_id: "lid:1",
    message_id: messageId,
    from_me: false,
    at: 1000,
    history: false,
    kind: "text",
    text: "Hola",
  },
];

async function onlyConversation({ organization }: Setup) {
  const read = await organization.conversations(staffCaller, { visibility: ["active"] });
  const id = read.ok ? read.conversations[0]?.id : undefined;
  if (!id) {
    throw new Error("no conversation");
  }
  return id;
}

describe("the live channel", () => {
  it("tells every open browser of what the computer brings, with none of it in the signal", async () => {
    const at = await setUpPairedOrganization();
    const [one, other] = [await watch(at.organization), await watch(at.organization)];
    const computer = await at.connect();
    computer.handOver(hello("M1"));

    await vi.waitFor(async () => {
      expect(await onlyConversation(at)).toBeTruthy();
      expect(one.heard.length).toBeGreaterThan(0);
      expect(other.heard.length).toBeGreaterThan(0);
    });
    expect(new Set([...one.heard, ...other.heard])).toEqual(new Set(["changed"]));
  });

  it("tells of a reply, of what became of it, of a read and of a hidden conversation", async () => {
    const at = await setUpPairedOrganization();
    const computer = await at.connect();
    computer.handOver(hello("M1"));
    const conversationId = await vi.waitFor(() => onlyConversation(at));
    const { heard } = await watch(at.organization);
    const signals = async (work: () => Promise<object | void> | void) => {
      heard.length = 0;
      await work();
      await vi.waitFor(() => expect(heard.length).toBeGreaterThan(0));
    };

    await signals(() =>
      at.organization.reply(staffCaller, {
        conversationId,
        text: "Sí",
        replyId: crypto.randomUUID(),
      }),
    );
    await vi.waitFor(() => expect(computer.asked).toHaveLength(1));
    await signals(() => computer.answer(computer.asked[0]!.message_id));
    await signals(async () => {
      const read = await at.organization.conversation(staffCaller, { conversationId });
      const messageIds = read.ok ? read.messages.map(({ id }) => id) : [];
      await at.organization.markRead(staffCaller, { conversationId, messageIds });
    });
    await signals(() =>
      at.organization.setVisibility(staffCaller, { conversationId, visibility: "hidden" }),
    );
  });

  it("takes nothing a browser says, though it speaks as the computer does", async () => {
    const at = await setUpPairedOrganization();
    await at.connect();
    const { heard, socket } = await watch(at.organization);
    socket.send(JSON.stringify({ type: "handover", seq: 1, items: hello("M1") }));
    socket.send(JSON.stringify({ type: "status", whatsapp: "stopped" }));

    // What it says next has been taken in once the object answers a call made after it.
    await at.organization.createPairingCode(adminCaller);
    expect(
      await at.organization.conversations(staffCaller, { visibility: ["active"] }),
    ).toMatchObject({ conversations: [] });
    expect(await at.organization.grimstroke(staffCaller)).toMatchObject({
      whatsapp: { state: "connected" },
    });
    expect(heard).toEqual([]);
  });

  it("answers a browser's ping without the object hearing it, asleep or not", async () => {
    const organization = await setUpTestOrganization();
    const { heard, socket } = await watch(organization);
    const woken = await runInDurableObject(organization, (instance) =>
      vi.spyOn(Object.getPrototypeOf(instance), "webSocketMessage"),
    );
    onTestFinished(() => woken.mockRestore());
    socket.send(livePing);
    await vi.waitFor(() => expect(heard).toEqual([livePong]));
    await evictDurableObject(organization);
    socket.send(livePing);
    await vi.waitFor(() => expect(heard).toEqual([livePong, livePong]));

    expect(woken).not.toHaveBeenCalled();
    socket.send("anything else");
    await vi.waitFor(() => expect(woken).toHaveBeenCalledTimes(1));
  });

  it("is refused to another site's page, to whoever is signed out and to a member no longer active", async () => {
    const organization = await setUpTestOrganization();
    await deactivate(organization, staffCaller.userId);

    const status = async (...asked: [string | null, Record<string, string>?]) =>
      (await ask(organization, ...asked)).status;
    expect(await status(adminCaller.userId, { origin: "https://elsewhere.test" })).toBe(403);
    expect(await status(null)).toBe(401);
    expect(await status(null, { "x-clockwerk-live-user": adminCaller.userId })).toBe(401);
    expect(await status(staffCaller.userId)).toBe(401);
  });
});
