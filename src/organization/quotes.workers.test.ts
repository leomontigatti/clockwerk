import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import {
  addCustomer,
  bringChat,
  setUpPairedOrganization,
  setUpTestOrganization,
  staffCaller,
} from "#/organization/organization.test-support.ts";

afterEach(() => {
  vi.useRealTimers();
});

type Organization = Awaited<ReturnType<typeof setUpTestOrganization>>;
type NewQuote = Parameters<Organization["createQuote"]>[1];
type QuoteChange = Parameters<Organization["updateQuote"]>[1];

const pads = { description: "Pastillas de freno", quantity: 2, unitPrice: 2_500_000 };
const disc = { description: "Disco", partNumber: "D-1", quantity: 1, unitPrice: 3_000_050 };

async function addQuote(organization: Organization, input: NewQuote) {
  const created = await organization.createQuote(staffCaller, input);
  if (!created.ok) {
    throw new Error(created.reason);
  }
  return created.quoteId;
}

/** Ana, whose the conversation is, when there is one. */
const addAna = (organization: Organization, conversationId: string | null = null) =>
  addCustomer(organization, { name: "Ana Ejemplo", phone: "11 0000-0101", conversationId });

const ka = { brand: "Ford", model: "Ka" };

async function addKa(organization: Organization, customerId: string) {
  const created = await organization.createVehicle(staffCaller, { ...ka, customerId });
  if (!created.ok) {
    throw new Error(created.reason);
  }
  return created.vehicleId;
}

async function read(organization: Organization, quoteId: string) {
  const found = await organization.quote(staffCaller, quoteId);
  if (!found.ok) {
    throw new Error(found.reason);
  }
  return found;
}

/** Sends it as a member does, having just read it. */
async function send(organization: Organization, quoteId: string, conversationId: string | null) {
  const { revision } = (await read(organization, quoteId)).quote;
  return organization.sendQuote(staffCaller, { quoteId, conversationId, revision });
}

/** Changes it as a member does, having just read it. */
async function change(organization: Organization, input: Omit<QuoteChange, "revision">) {
  const { revision } = (await read(organization, input.quoteId)).quote;
  return organization.updateQuote(staffCaller, { ...input, revision });
}

const numbers = async (organization: Organization, of: Parameters<Organization["quotes"]>[1]) => {
  const found = await organization.quotes(staffCaller, of);
  return found.ok ? found.quotes.map(({ number }) => number) : found.reason;
};

async function messagesOf(organization: Organization, conversationId: string) {
  const found = await organization.conversation(staffCaller, { conversationId });
  return found.ok ? found.messages : [];
}

/** A paired organization with one conversation, and a priced draft in it. */
async function setUpDraft() {
  const at = await setUpPairedOrganization();
  const conversationId = await bringChat(at, "Ana WhatsApp");
  const quoteId = await addQuote(at.organization, { conversationId, lines: [pads, disc] });
  return { ...at, conversationId, quoteId };
}

const refused = { ok: false, reason: "anotherCustomersVehicle" };

describe("a draft quote", () => {
  it("is numbered from 1, adds up its lines, and holds 7 days by default", async () => {
    const organization = await setUpTestOrganization();
    const customerId = await addAna(organization);
    const quoteId = await addQuote(organization, { customerId, lines: [pads, disc] });
    await addQuote(organization, { customerId, lines: [{ ...pads, unitPrice: null }, disc] });

    expect((await read(organization, quoteId)).quote).toMatchObject({
      number: 1,
      status: "draft",
      validDays: 7,
      total: 8_000_050,
      lines: [pads, disc],
    });
    expect(await organization.quotes(staffCaller, {})).toMatchObject({
      quotes: [
        { number: 2, total: null },
        { number: 1, total: 8_000_050 },
      ],
    });
  });

  it("needs a customer or a conversation, when created and when changed", async () => {
    const organization = await setUpTestOrganization();
    const customerId = await addAna(organization);
    const noRecipient = { ok: false, reason: "noRecipient" };
    expect(await organization.createQuote(staffCaller, { lines: [pads] })).toEqual(noRecipient);
    const quoteId = await addQuote(organization, { customerId, lines: [pads] });
    expect(await change(organization, { quoteId, lines: [disc] })).toEqual(noRecipient);

    expect(await numbers(organization, {})).toEqual([1]);
    expect((await read(organization, quoteId)).quote).toMatchObject({
      customer: { id: customerId },
      lines: [pads],
    });
  });

  it("is not changed over what another member changed since it was read", async () => {
    vi.useFakeTimers({ now: 1000, toFake: ["Date"] });
    const { organization, conversationId, quoteId } = await setUpDraft();
    const { revision } = (await read(organization, quoteId)).quote;
    vi.setSystemTime(2000);
    const input = { quoteId, conversationId };
    const first = await organization.updateQuote(staffCaller, {
      ...input,
      revision,
      lines: [disc],
    });
    const before = await read(organization, quoteId);
    expect(first).toEqual({ ok: true, revision: before.quote.revision });

    vi.setSystemTime(3000);
    expect(
      await organization.updateQuote(staffCaller, { ...input, revision, lines: [pads] }),
    ).toEqual({ ok: false, reason: "changed" });
    expect(await read(organization, quoteId)).toEqual(before);
  });

  it("makes its conversation a customer's as it is created, or neither", async () => {
    const at = await setUpPairedOrganization();
    const { organization } = at;
    const conversationId = await bringChat(at, "Ana WhatsApp");
    const linkTo = await addAna(organization);
    const others = await addKa(organization, await addAna(organization));
    const owner = async () => {
      const found = await organization.conversation(staffCaller, { conversationId });
      return found.ok ? found.conversation.customer : found.reason;
    };

    expect(
      await organization.createQuote(staffCaller, { conversationId, linkTo, vehicleId: others }),
    ).toEqual(refused);
    expect(await owner()).toBeNull();
    expect(await numbers(organization, {})).toEqual([]);

    const vehicleId = await addKa(organization, linkTo);
    const customerId = await addAna(organization);
    await addQuote(organization, { customerId, conversationId, linkTo, vehicleId });
    expect(await owner()).toMatchObject({ id: linkTo });
    expect(await numbers(organization, { customerId: linkTo })).toEqual([1]);
  });

  it("is refused for one customer in another's conversation", async () => {
    const at = await setUpPairedOrganization();
    const conversationId = await bringChat(at, "Ana WhatsApp");
    await addAna(at.organization, conversationId);
    const customerId = await addAna(at.organization);

    expect(
      await at.organization.createQuote(staffCaller, { customerId, conversationId, lines: [pads] }),
    ).toEqual({ ok: false, reason: "anotherCustomer" });
    expect(await numbers(at.organization, {})).toEqual([]);
  });

  it("is reached from its customer, its conversation and its vehicle, and from no other", async () => {
    const at = await setUpPairedOrganization();
    const { organization } = at;
    const conversationId = await bringChat(at, "Ana WhatsApp");
    const otherId = await bringChat(at, "Otro");
    const customerId = await addAna(organization, conversationId);
    const vehicleId = await addKa(organization, customerId);
    await addQuote(organization, { conversationId, vehicleId });
    await addQuote(organization, { conversationId: otherId });

    expect(await numbers(organization, { customerId })).toEqual([1]);
    expect(await numbers(organization, { conversationId })).toEqual([1]);
    expect(await numbers(organization, { vehicleId })).toEqual([1]);
    expect(await numbers(organization, { search: "ejemplo ka" })).toEqual([1]);
    expect(await numbers(organization, { search: "2" })).toEqual([2]);
  });
});

describe("the quotes' list", () => {
  it("names each quote's parts, and finds it by one, by its description or its part number", async () => {
    const organization = await setUpTestOrganization();
    const customerId = await addAna(organization);
    await addQuote(organization, { customerId, lines: [pads, disc] });
    await addQuote(organization, { customerId, lines: [pads] });

    expect(await organization.quotes(staffCaller, { search: "disco" })).toMatchObject({
      quotes: [
        {
          number: 1,
          parts: [
            { description: pads.description, partNumber: null },
            { description: disc.description, partNumber: "D-1" },
          ],
        },
      ],
    });
    expect(await numbers(organization, { search: "d-1" })).toEqual([1]);
    expect(await numbers(organization, { search: "pastillas ana" })).toEqual([2, 1]);
  });
});

describe("a quoted vehicle", () => {
  it("is one of its customer's, or of its conversation's customer's", async () => {
    const at = await setUpPairedOrganization();
    const { organization } = at;
    const conversationId = await bringChat(at, "Ana WhatsApp");
    const unknown = await bringChat(at, "Otro");
    const customerId = await addAna(organization, conversationId);
    const theirs = await addKa(organization, customerId);
    const others = await addKa(organization, await addAna(organization));

    for (const whom of [{ customerId }, { conversationId }]) {
      const quoteId = await addQuote(organization, { ...whom, vehicleId: theirs });
      const before = await read(organization, quoteId);
      expect(before.quote.vehicle).toMatchObject({ id: theirs });
      expect(await organization.createQuote(staffCaller, { ...whom, vehicleId: others })).toEqual(
        refused,
      );
      expect(await change(organization, { ...whom, quoteId, vehicleId: others })).toEqual(refused);
      expect(await read(organization, quoteId)).toEqual(before);
    }
    expect(
      await organization.createQuote(staffCaller, { conversationId: unknown, vehicleId: theirs }),
    ).toEqual(refused);
    expect(await numbers(organization, {})).toEqual([2, 1]);
  });

  it("that became another customer's keeps a draft from going, and stays in one sent", async () => {
    const at = await setUpPairedOrganization();
    const { organization } = at;
    const conversationId = await bringChat(at, "Ana WhatsApp");
    const customerId = await addAna(organization, conversationId);
    const vehicleId = await addKa(organization, customerId);
    const input = { conversationId, vehicleId, lines: [pads] };
    const sentId = await addQuote(organization, input);
    await send(organization, sentId, conversationId);
    const draftId = await addQuote(organization, input);
    const newOwner = await addAna(organization);
    await organization.updateVehicle(staffCaller, { ...ka, vehicleId, customerId: newOwner });

    const before = await read(organization, draftId);
    expect(before.unready).toBe("anotherCustomersVehicle");
    const noChat = await addAna(organization);
    const theirs = await addKa(organization, noChat);
    const unsendableId = await addQuote(organization, { customerId: noChat, vehicleId: theirs });
    await organization.updateVehicle(staffCaller, {
      ...ka,
      vehicleId: theirs,
      customerId: newOwner,
    });
    expect((await read(organization, unsendableId)).unready).toBe("anotherCustomersVehicle");
    expect(await send(organization, draftId, conversationId)).toEqual(refused);
    expect(await read(organization, draftId)).toEqual(before);
    expect(await messagesOf(organization, conversationId)).toHaveLength(2);

    expect((await read(organization, sentId)).quote.vehicle).toMatchObject({ id: vehicleId });
    const copy = await organization.duplicateQuote(staffCaller, sentId);
    expect((await read(organization, copy.ok ? copy.quoteId : "")).quote).toMatchObject({
      vehicle: null,
      lines: [pads],
    });
  });
});

describe("deleting a quote", () => {
  it("takes a draft and its lines, and leaves what it was for", async () => {
    const { organization, conversationId, quoteId } = await setUpDraft();
    const otherId = await addQuote(organization, { conversationId, lines: [disc] });

    expect(await organization.deleteQuote(staffCaller, quoteId)).toEqual({ ok: true });
    const missing = { ok: false, reason: "notFound" };
    expect(await organization.quote(staffCaller, quoteId)).toEqual(missing);
    expect(await organization.deleteQuote(staffCaller, quoteId)).toEqual(missing);
    expect((await read(organization, otherId)).quote.lines).toMatchObject([disc]);
    expect(await messagesOf(organization, conversationId)).toHaveLength(1);
  });

  it("is refused once sent", async () => {
    const { organization, conversationId, quoteId } = await setUpDraft();
    await send(organization, quoteId, conversationId);
    const before = await read(organization, quoteId);

    expect(await organization.deleteQuote(staffCaller, quoteId)).toEqual({
      ok: false,
      reason: "alreadySent",
    });
    expect(await read(organization, quoteId)).toEqual(before);
  });
});

describe("sending a quote", () => {
  it("goes out as one WhatsApp message, with its lines, its total and its last day", async () => {
    const at = await setUpDraft();
    const { organization, conversationId, quoteId } = at;
    const computer = await at.connect();
    vi.useFakeTimers({ now: Date.parse("2027-01-28T15:00:00Z"), toFake: ["Date"] });
    expect(await send(organization, quoteId, conversationId)).toEqual({ ok: true });
    expect(await send(organization, quoteId, conversationId)).toEqual({
      ok: false,
      reason: "alreadySent",
    });

    await vi.waitFor(() => expect(computer.asked).toMatchObject([{ type: "send" }]));
    expect(await messagesOf(organization, conversationId)).toHaveLength(2);
    expect(computer.asked[0]).toMatchObject({ chat_id: "lid:Ana WhatsApp" });
    expect(computer.asked[0]?.text?.replaceAll("\u00A0", " ")).toBe(
      [
        "*Presupuesto N° 1*",
        "",
        "2 × Pastillas de freno",
        "$ 25.000 c/u · $ 50.000",
        "",
        "1 × Disco (cód. D-1)",
        "$ 30.000,50",
        "",
        "*Total: $ 80.000,50*",
        "Precios en pesos, IVA incluido.",
        "Válido hasta el 4 de febrero de 2027.",
      ].join("\n"),
    );
    expect((await read(organization, quoteId)).quote).toMatchObject({
      status: "sent",
      sentAt: Date.parse("2027-01-28T15:00:00Z"),
      sentText: computer.asked[0]?.text,
    });
  });

  it("works with no customer, who is linked after", async () => {
    const { organization, conversationId, quoteId } = await setUpDraft();
    expect(await send(organization, quoteId, conversationId)).toEqual({ ok: true });
    expect((await read(organization, quoteId)).quote.customer).toBeNull();

    const customerId = await addAna(organization, conversationId);
    expect((await read(organization, quoteId)).quote.customer).toEqual({
      id: customerId,
      name: "Ana Ejemplo",
    });
    expect(await numbers(organization, { customerId })).toEqual([1]);

    await organization.linkConversation(staffCaller, { conversationId, customerId: null });
    expect(await numbers(organization, { conversationId })).toEqual([1]);
  });

  it("cannot be edited once sent, only copied into a new draft", async () => {
    const { organization, conversationId, quoteId } = await setUpDraft();
    await send(organization, quoteId, conversationId);
    const before = await read(organization, quoteId);
    expect(await change(organization, { quoteId, conversationId, lines: [disc] })).toEqual({
      ok: false,
      reason: "alreadySent",
    });
    expect(await read(organization, quoteId)).toEqual(before);

    const copy = await organization.duplicateQuote(staffCaller, quoteId);
    if (!copy.ok) {
      throw new Error(copy.reason);
    }
    expect((await read(organization, copy.quoteId)).quote).toMatchObject({
      number: 2,
      status: "draft",
      sentAt: null,
      message: null,
      conversation: { id: conversationId },
      lines: [pads, disc],
    });
    expect(await read(organization, quoteId)).toEqual(before);
  });

  it("is copied without a conversation that became another customer's", async () => {
    const { organization, ...at } = await setUpPairedOrganization();
    const conversationId = await bringChat({ organization, ...at }, "Ana WhatsApp");
    const customerId = await addAna(organization, conversationId);
    const quoteId = await addQuote(organization, { customerId, lines: [pads] });
    await send(organization, quoteId, conversationId);
    await addAna(organization, conversationId);

    const copy = await organization.duplicateQuote(staffCaller, quoteId);
    const copyId = copy.ok ? copy.quoteId : "";
    expect((await read(organization, copyId)).quote).toMatchObject({
      customer: { id: customerId },
      conversation: null,
      lines: [pads],
    });
  });

  it("says why it cannot go: no conversation, nothing in it, or a price missing", async () => {
    const at = await setUpPairedOrganization();
    const { organization } = at;
    const conversationId = await bringChat(at, "Ana WhatsApp");
    const customerId = await addAna(organization);
    const unpriced = { ...disc, unitPrice: null };
    const cases = [
      { quote: { customerId, lines: [pads] }, to: null, reason: "noConversation" },
      { quote: { conversationId }, to: conversationId, reason: "noLines" },
      {
        quote: { conversationId, lines: [pads, unpriced] },
        to: conversationId,
        reason: "missingPrice",
      },
    ];
    for (const { quote, to, reason } of cases) {
      const quoteId = await addQuote(organization, quote);
      const before = await read(organization, quoteId);
      expect(before.unready).toBe(reason);
      expect(await send(organization, quoteId, to)).toEqual({
        ok: false,
        reason,
      });
      expect(await read(organization, quoteId)).toEqual(before);
    }
    expect(await messagesOf(organization, conversationId)).toHaveLength(1);
  });

  it("sends a customer's quote only to one of their conversations", async () => {
    const at = await setUpPairedOrganization();
    const { organization } = at;
    const theirs = await bringChat(at, "Ana WhatsApp");
    const another = await bringChat(at, "Otro");
    const customerId = await addAna(organization, theirs);
    const quoteId = await addQuote(organization, { customerId, lines: [pads] });

    const before = await read(organization, quoteId);
    expect(before.destinations).toMatchObject([{ id: theirs }]);
    expect(await send(organization, quoteId, another)).toEqual({ ok: false, reason: "notFound" });
    expect(await messagesOf(organization, another)).toHaveLength(1);
    expect(await read(organization, quoteId)).toEqual(before);
    expect(await send(organization, quoteId, theirs)).toEqual({
      ok: true,
    });
    expect(await numbers(organization, { conversationId: theirs })).toEqual([1]);
  });

  it("does not go to a conversation that turned out to be another customer's", async () => {
    const at = await setUpPairedOrganization();
    const { organization } = at;
    const conversationId = await bringChat(at, "Ana WhatsApp");
    const customerId = await addAna(organization, conversationId);
    const quoteId = await addQuote(organization, { customerId, conversationId, lines: [pads] });
    await addAna(organization, conversationId);
    const before = await read(organization, quoteId);

    expect(await send(organization, quoteId, conversationId)).toEqual({
      ok: false,
      reason: "noConversation",
    });
    expect(await messagesOf(organization, conversationId)).toHaveLength(1);
    expect(await read(organization, quoteId)).toEqual(before);
  });

  it("does not go when its vehicle changed after the member read it", async () => {
    vi.useFakeTimers({ now: 1000, toFake: ["Date"] });
    const { organization, conversationId, quoteId } = await setUpDraft();
    const customerId = await addAna(organization, conversationId);
    const vehicleId = await addKa(organization, customerId);
    await change(organization, {
      quoteId,
      conversationId,
      vehicleId,
      lines: [pads],
    });
    const { revision } = (await read(organization, quoteId)).quote;
    vi.setSystemTime(2000);
    await organization.updateVehicle(staffCaller, { ...ka, vehicleId, customerId, year: 2009 });

    expect(
      await organization.sendQuote(staffCaller, { quoteId, conversationId, revision }),
    ).toEqual({ ok: false, reason: "changed" });
    expect((await read(organization, quoteId)).quote).toMatchObject({
      status: "draft",
      message: null,
    });
    expect(await messagesOf(organization, conversationId)).toHaveLength(1);
  });

  it("does not go when it changed after the member read it", async () => {
    vi.useFakeTimers({ now: 1000, toFake: ["Date"] });
    const { organization, conversationId, quoteId } = await setUpDraft();
    const { revision } = (await read(organization, quoteId)).quote;
    vi.setSystemTime(2000);
    await change(organization, { quoteId, conversationId, lines: [disc] });
    const before = await read(organization, quoteId);

    expect(
      await organization.sendQuote(staffCaller, { quoteId, conversationId, revision }),
    ).toEqual({ ok: false, reason: "changed" });
    expect(await read(organization, quoteId)).toEqual(before);
    expect(await messagesOf(organization, conversationId)).toHaveLength(1);
  });
});

describe("a customer's answer", () => {
  it("is marked only on a sent quote, and can be taken back", async () => {
    const { organization, conversationId, quoteId } = await setUpDraft();
    const answer = (status: "sent" | "accepted" | "rejected") =>
      organization.answerQuote(staffCaller, { quoteId, status });
    expect(await answer("accepted")).toEqual({ ok: false, reason: "notSent" });
    expect((await read(organization, quoteId)).quote.status).toBe("draft");

    await send(organization, quoteId, conversationId);
    for (const status of ["accepted", "sent", "rejected"] as const) {
      expect(await answer(status)).toEqual({ ok: true });
      expect(await organization.quotes(staffCaller, { status: [status] })).toMatchObject({
        quotes: [{ id: quoteId, status }],
      });
    }
  });
});

/** WhatsApp says the contacts "Ana vieja" and "Ana nueva" are one. */
async function merge(at: Awaited<ReturnType<typeof setUpPairedOrganization>>) {
  const computer = await at.connect();
  const merged = computer.handOver([
    {
      type: "chat",
      chat_id: "lid:Ana nueva",
      phone: null,
      name: "Ana",
      replaces: ["lid:Ana vieja"],
    },
  ]);
  await vi.waitFor(() => expect(merged()).toBe(true));
}

describe("a contact whose WhatsApp id changes", () => {
  it("leaves each quote with the customer it was for when the two were linked to different ones", async () => {
    const at = await setUpPairedOrganization();
    const { organization } = at;
    const oldId = await bringChat(at, "Ana vieja");
    const newId = await bringChat(at, "Ana nueva");
    const first = await addAna(organization, oldId);
    const second = await addAna(organization, newId);
    await addQuote(organization, { conversationId: oldId, lines: [pads] });
    await addQuote(organization, { conversationId: newId, lines: [pads] });
    await merge(at);

    expect(await numbers(organization, { customerId: first })).toEqual([1]);
    expect(await numbers(organization, { customerId: second })).toEqual([2]);
    expect(await numbers(organization, { conversationId: newId })).toEqual([2, 1]);
  });

  it("keeps its customer and its quotes when two conversations turn out to be one", async () => {
    const at = await setUpPairedOrganization();
    const { organization } = at;
    const oldId = await bringChat(at, "Ana vieja");
    const newId = await bringChat(at, "Ana nueva");
    const customerId = await addAna(organization, oldId);
    const quoteId = await addQuote(organization, { conversationId: oldId, lines: [pads] });
    await send(organization, quoteId, oldId);

    await merge(at);

    expect((await read(organization, quoteId)).quote).toMatchObject({
      conversation: { id: newId },
      customer: { id: customerId },
      message: { status: expect.any(String) },
    });

    // Its customer is still its conversation's: correcting that corrects it.
    const right = await addAna(organization, newId);
    expect(await numbers(organization, { customerId: right })).toEqual([1]);
  });
});
