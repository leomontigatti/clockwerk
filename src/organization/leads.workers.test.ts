import { runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import type { LeadStatus } from "#/lib/leads.ts";
import { openDatabase } from "#/organization/database.ts";
import { moveLead } from "#/organization/leads.ts";
import {
  addCustomer,
  adminCaller,
  bringChat,
  setUpPairedOrganization,
  setUpTestOrganization,
  staffCaller,
} from "#/organization/organization.test-support.ts";

const hour = 60 * 60_000;
const day = 24 * hour;
/** Far ahead, so that the runtime, whose clock is the real one, never runs an alarm by itself. */
const start = Date.parse("2100-03-01T12:00:00Z");

beforeEach(() => {
  vi.useFakeTimers({ now: start, toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
});

type Organization = Awaited<ReturnType<typeof setUpTestOrganization>>;
type NewLead = Parameters<Organization["createLead"]>[1];

const pads = "Pastillas de freno";

async function addLead(organization: Organization, input: Partial<NewLead> = {}) {
  const created = await organization.createLead(staffCaller, { wanted: pads, ...input });
  if (!created.ok) {
    throw new Error(created.reason);
  }
  return created.leadId;
}

async function read(organization: Organization, leadId: string) {
  const found = await organization.lead(adminCaller, leadId);
  if (!found.ok) {
    throw new Error(found.reason);
  }
  return found;
}

const statusOf = async (organization: Organization, leadId: string) =>
  (await read(organization, leadId)).lead.status;

const move = (organization: Organization, leadId: string, to: LeadStatus) =>
  organization.moveLead(staffCaller, { leadId, to });

/** Undoes the move the lead's page offers to undo. */
async function undo(organization: Organization, leadId: string) {
  const { undoable } = await read(organization, leadId);
  return organization.undoLeadMove(adminCaller, { leadId, moveId: undoable ?? 0 });
}

/** Lets `ms` pass, with the object woken if it asked to be. */
async function pass(organization: Organization, ms: number) {
  vi.setSystemTime(Date.now() + ms);
  await runDurableObjectAlarm(organization);
}

/** Creates a priced quote and sends it to the conversation. */
async function sendQuote(
  organization: Organization,
  conversationId: string,
  of: { leadId?: string; customerId?: string } = {},
) {
  const created = await organization.createQuote(staffCaller, {
    ...(of.customerId === undefined ? { conversationId } : null),
    ...of,
    lines: [{ description: pads, quantity: 1, unitPrice: 2_500_000 }],
  });
  const quoteId = created.ok ? created.quoteId : created.reason;
  const found = await organization.quote(staffCaller, quoteId);
  const revision = found.ok ? found.quote.revision : "";
  const sent = await organization.sendQuote(staffCaller, { quoteId, conversationId, revision });
  expect(sent).toEqual({ ok: true });
  return quoteId;
}

/** Ana's conversation with an open lead, and an office computer that sends at once unless `isOff`. */
async function setUpLead() {
  const at = await setUpPairedOrganization();
  const conversationId = await bringChat(at, "Ana");
  const leadId = await addLead(at.organization, { conversationId });
  const computer = await at.connect();
  let isOff = false;
  computer.listen((asked) => {
    if (asked.type === "send" && !isOff) {
      computer.answer(asked.message_id);
    }
  });
  let written = 0;
  return {
    ...at,
    conversationId,
    leadId,
    computer,
    /** What the computer is asked to send waits for an answer. */
    holdSends: () => {
      isOff = true;
    },
    writes: async (when = Date.now()) => {
      written += 1;
      const taken = computer.handOver([
        {
          type: "message",
          chat_id: "lid:Ana",
          message_id: `R${written}`,
          from_me: false,
          at: when,
          history: false,
          kind: "text",
          text: "Dale, lo quiero",
        },
      ]);
      await vi.waitFor(() => expect(taken()).toBe(true));
    },
  };
}

/** Waits until the quote's message has this status. */
const quoteReaches = (organization: Organization, quoteId: string, status: string) =>
  vi.waitFor(async () => {
    const found = await organization.quote(staffCaller, quoteId);
    expect(found.ok && found.quote.message?.status).toBe(status);
  });

describe("a lead", () => {
  it("is created with or without a conversation, and says who created it", async () => {
    const at = await setUpPairedOrganization();
    const { organization } = at;
    const conversationId = await bringChat(at, "Ana");
    const customerId = await addCustomer(organization, { name: "Ana Ejemplo", conversationId });

    const inChat = await read(organization, await addLead(organization, { conversationId }));
    expect(inChat).toMatchObject({
      lead: { status: "new", conversation: { id: conversationId }, customer: { id: customerId } },
      moves: [{ from: null, to: "new", mover: "member", member: "Bruno Personal" }],
      undoable: null,
    });
    const atCounter = await read(organization, await addLead(organization));
    expect(atCounter.lead).toMatchObject({ wanted: pads, conversation: null, customer: null });
    expect(await organization.leads(staffCaller, { customerId })).toMatchObject({
      leads: [{ id: inChat.lead.id }],
    });
  });

  it("is refused while its conversation has another open one, whether created or reopened", async () => {
    const { organization, conversationId, leadId } = await setUpLead();
    const refused = { ok: false, reason: "anotherOpenLead" };
    const input = { wanted: "Disco", conversationId };
    expect(await organization.createLead(staffCaller, input)).toEqual(refused);
    expect(await organization.leads(staffCaller, {})).toMatchObject({ leads: [{ id: leadId }] });

    await move(organization, leadId, "lost");
    const second = await addLead(organization, input);
    const before = await read(organization, leadId);
    expect(await move(organization, leadId, "quoting")).toEqual(refused);
    expect(await undo(organization, leadId)).toEqual(refused);
    expect(await read(organization, leadId)).toEqual(before);
    expect(await statusOf(organization, second)).toBe("new");
  });

  it("goes back one move at a time, each undo in the log with who made it", async () => {
    const organization = await setUpTestOrganization();
    const leadId = await addLead(organization);
    await move(organization, leadId, "quoting");
    const stale = (await read(organization, leadId)).undoable ?? 0;
    await move(organization, leadId, "won");

    const before = await read(organization, leadId);
    expect(await organization.undoLeadMove(staffCaller, { leadId, moveId: stale })).toEqual({
      ok: false,
      reason: "notLast",
    });
    expect(await read(organization, leadId)).toEqual(before);

    await undo(organization, leadId);
    expect(await statusOf(organization, leadId)).toBe("quoting");
    await undo(organization, leadId);
    const after = await read(organization, leadId);
    expect(after).toMatchObject({ lead: { status: "new" }, undoable: null });
    expect(after.moves.map(({ to, cause, member }) => [to, cause, member])).toEqual([
      ["new", "undo", "Ana Admin"],
      ["quoting", "undo", "Ana Admin"],
      ["won", "hand", "Bruno Personal"],
      ["quoting", "hand", "Bruno Personal"],
      ["new", "created", "Bruno Personal"],
    ]);
  });
});

describe("a quote's lead", () => {
  it("is quoted when it is sent, silent after two days, and quoted again when they write", async () => {
    const { organization, conversationId, leadId, writes } = await setUpLead();
    const quoteId = await sendQuote(organization, conversationId);
    await quoteReaches(organization, quoteId, "sent");
    expect(await read(organization, leadId)).toMatchObject({
      lead: { status: "quoted" },
      moves: [{ mover: "code", cause: "quoteSent", member: "Bruno Personal", quoteNumber: 1 }, {}],
    });

    await pass(organization, 2 * day - hour);
    expect(await statusOf(organization, leadId)).toBe("quoted");
    await pass(organization, hour);
    expect(await read(organization, leadId)).toMatchObject({
      lead: { status: "noResponse" },
      moves: [{ mover: "code", cause: "silence", member: null }, {}, {}],
    });

    vi.setSystemTime(Date.now() + hour);
    await writes();
    expect(await read(organization, leadId)).toMatchObject({
      lead: { status: "quoted" },
      moves: [{ mover: "code", cause: "reply" }, {}, {}, {}],
    });
    await pass(organization, 5 * day);
    expect(await statusOf(organization, leadId)).toBe("quoted");
  });

  it("is not silent once they answered, until another quote goes unanswered", async () => {
    const { organization, conversationId, leadId, writes } = await setUpLead();
    await sendQuote(organization, conversationId);
    vi.setSystemTime(Date.now() + hour);
    await writes();
    await pass(organization, 5 * day);
    expect(await statusOf(organization, leadId)).toBe("quoted");

    await sendQuote(organization, conversationId);
    await pass(organization, 2 * day);
    expect(await statusOf(organization, leadId)).toBe("noResponse");
  });

  it("waits from when the message went out, and never for one that failed", async () => {
    const at = await setUpLead();
    const { organization, conversationId, leadId, computer } = at;
    at.holdSends();
    const quoteId = await sendQuote(organization, conversationId);
    await quoteReaches(organization, quoteId, "sending");
    await pass(organization, 3 * day);
    expect(await statusOf(organization, leadId)).toBe("quoted");

    computer.answer(computer.asked.at(-1)?.message_id ?? "");
    await quoteReaches(organization, quoteId, "sent");
    await pass(organization, 2 * day - hour);
    expect(await statusOf(organization, leadId)).toBe("quoted");
    await pass(organization, hour);
    expect(await statusOf(organization, leadId)).toBe("noResponse");

    const failedId = await sendQuote(organization, conversationId);
    await quoteReaches(organization, failedId, "sending");
    const messageId = computer.asked.at(-1)?.message_id ?? "";
    computer.answer(messageId, { status: "failed", error: "made_up" });
    await quoteReaches(organization, failedId, "failed");
    await pass(organization, 5 * day);
    expect(await statusOf(organization, leadId)).toBe("quoted");
  });

  it("is not answered by a message from before the quote that arrives late", async () => {
    const { organization, conversationId, leadId, writes } = await setUpLead();
    const quoteId = await sendQuote(organization, conversationId);
    await quoteReaches(organization, quoteId, "sent");
    await pass(organization, 2 * day);
    await writes(start - hour);
    expect(await statusOf(organization, leadId)).toBe("noResponse");
  });

  it("waits two more days when a member undoes its silence", async () => {
    const { organization, conversationId, leadId } = await setUpLead();
    const quoteId = await sendQuote(organization, conversationId);
    await quoteReaches(organization, quoteId, "sent");
    await pass(organization, 2 * day);
    await undo(organization, leadId);
    await pass(organization, 2 * day - hour);
    expect(await statusOf(organization, leadId)).toBe("quoted");
    await pass(organization, hour);
    expect(await statusOf(organization, leadId)).toBe("noResponse");
  });

  it("is won when the quote is accepted, by whoever said so, and goes back if that was a mistake", async () => {
    const { organization, conversationId, leadId } = await setUpLead();
    const quoteId = await sendQuote(organization, conversationId);
    const answer = (status: "sent" | "accepted" | "rejected") =>
      organization.answerQuote(staffCaller, { quoteId, status });

    await answer("rejected");
    expect(await statusOf(organization, leadId)).toBe("quoted");
    await answer("accepted");
    expect(await read(organization, leadId)).toMatchObject({
      lead: { status: "won" },
      moves: [{ mover: "member", member: "Bruno Personal", cause: "quoteAccepted" }, {}, {}],
    });
    await answer("sent");
    expect(await statusOf(organization, leadId)).toBe("quoted");

    await answer("accepted");
    await move(organization, leadId, "lost");
    await answer("sent");
    expect(await statusOf(organization, leadId)).toBe("lost");
  });

  it("is the one it was made for, which takes the conversation it was sent to", async () => {
    const at = await setUpPairedOrganization();
    const { organization } = at;
    const conversationId = await bringChat(at, "Ana");
    const customerId = await addCustomer(organization, { name: "Ana Ejemplo", conversationId });
    const leadId = await addLead(organization, { customerId });
    const quoteId = await sendQuote(organization, conversationId, { customerId, leadId });

    expect((await read(organization, leadId)).lead).toMatchObject({
      status: "quoted",
      conversation: { id: conversationId },
    });
    expect(await organization.quotes(staffCaller, { leadId })).toMatchObject({
      quotes: [{ id: quoteId }],
    });
  });

  it("cannot be another conversation's", async () => {
    const at = await setUpLead();
    const other = await bringChat(at, "Otro");
    expect(
      await at.organization.createQuote(staffCaller, { conversationId: other, leadId: at.leadId }),
    ).toEqual({ ok: false, reason: "anotherLead" });
    expect(await at.organization.quotes(staffCaller, {})).toMatchObject({ quotes: [] });
  });
});

describe("two conversations that turn out to be one", () => {
  it("keep both open leads, the old one's with its customer and no conversation", async () => {
    const at = await setUpPairedOrganization();
    const { organization } = at;
    const oldChat = await bringChat(at, "Ana vieja");
    const newChat = await bringChat(at, "Ana nueva");
    const customerId = await addCustomer(organization, { name: "Ana", conversationId: oldChat });
    const closed = await addLead(organization, { conversationId: oldChat });
    await move(organization, closed, "won");
    const old = await addLead(organization, { conversationId: oldChat });
    const kept = await addLead(organization, { conversationId: newChat });

    const computer = await at.connect();
    const replaces = ["lid:Ana vieja"];
    const merged = computer.handOver([
      { type: "chat", chat_id: "lid:Ana nueva", phone: null, name: "Ana", replaces },
    ]);
    await vi.waitFor(() => expect(merged()).toBe(true));

    expect((await read(organization, old)).lead).toMatchObject({
      status: "new",
      conversation: null,
      customer: { id: customerId },
    });
    for (const leadId of [closed, kept]) {
      expect((await read(organization, leadId)).lead.conversation).toMatchObject({ id: newChat });
    }
  });
});

describe("the assistant", () => {
  const assists = (organization: Organization, leadId: string, to: LeadStatus) =>
    runInDurableObject(organization, (_instance, state) =>
      moveLead(openDatabase(state.storage), { by: "assistant" }, { leadId, to, cause: "hand" }),
    );

  it("does not undo a member's move until the customer writes again", async () => {
    const { organization, leadId, writes } = await setUpLead();
    expect(await assists(organization, leadId, "quoting")).toMatchObject({ ok: true });
    await move(organization, leadId, "missingVin");
    const before = await read(organization, leadId);
    expect(await assists(organization, leadId, "quoting")).toEqual({
      ok: false,
      reason: "movedByMember",
    });
    expect(await read(organization, leadId)).toEqual(before);

    vi.setSystemTime(Date.now() + hour);
    await writes();
    expect(await assists(organization, leadId, "quoting")).toMatchObject({ ok: true });
    expect((await read(organization, leadId)).moves[0]).toMatchObject({ mover: "assistant" });
  });

  it("neither closes a lead nor reopens one", async () => {
    const { organization, leadId, writes } = await setUpLead();
    const refused = { ok: false, reason: "notAllowed" };
    expect(await assists(organization, leadId, "won")).toEqual(refused);
    expect(await statusOf(organization, leadId)).toBe("new");
    await move(organization, leadId, "lost");
    vi.setSystemTime(Date.now() + hour);
    await writes();
    expect(await assists(organization, leadId, "quoting")).toEqual(refused);
    expect(await statusOf(organization, leadId)).toBe("lost");
  });
});
