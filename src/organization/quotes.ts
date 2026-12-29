import { and, asc, desc, eq, inArray, max, sql } from "drizzle-orm";
import * as z from "zod";

import { listInput } from "#/lib/input.ts";
import { quoteText } from "#/lib/quote-text.ts";
import { quoteContent, quoteStatuses, quoteTotal, validUntil } from "#/lib/quotes.ts";
import type { QuoteStatus } from "#/lib/quotes.ts";
import { searcher } from "#/lib/search-text.ts";
import { vehicleName } from "#/lib/vehicles.ts";

import { customerExists, setCustomerOf } from "#/organization/customers.ts";
import type { Database, Writer } from "#/organization/database.ts";
import { leadForQuote, leadNotWon, leadQuoted, leadWon } from "#/organization/leads.ts";
import type { Acting } from "#/organization/members.ts";
import { addToQueue } from "#/organization/outbox.ts";
import {
  conversation,
  customer,
  member,
  message,
  quote,
  quoteLine,
  vehicle,
} from "#/organization/schema.ts";

// The prices offered for parts: a draft that changes until it is sent as a WhatsApp
// message, and never again after. What became of it can still be said, and it can be
// copied into a new draft.

const contentSchema = z.object({
  /** Whom it is for; one with only a conversation is for that conversation's customer. */
  customerId: z.string().nullable().default(null),
  conversationId: z.string().nullable().default(null),
  vehicleId: z.string().nullable().default(null),
  ...quoteContent.shape,
});

type Content = z.output<typeof contentSchema>;

const newQuoteSchema = contentSchema.extend({
  /**
   * The customer its conversation becomes of, in place of whoever it was, and whom the quote is
   * then for, whatever `customerId` says; null to leave the conversation as it is.
   */
  linkTo: z.string().nullable().default(null),
  /** The lead it answers; without one, its conversation's open lead. */
  leadId: z.string().nullable().default(null),
});

export type NewQuoteInput = z.input<typeof newQuoteSchema>;

export function createQuote(database: Database, acting: Acting, input: NewQuoteInput) {
  const parsed = newQuoteSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  const { linkTo, leadId, ...content } = parsed.data;
  const { conversationId } = content;
  return database.transaction((tx) => {
    const whom = { leadId, conversationId, customerId: linkTo ?? content.customerId };
    if (leadId !== null && leadForQuote(tx, whom) !== leadId) {
      return { ok: false, reason: "anotherLead" } as const;
    }
    if (linkTo === null || conversationId === null) {
      const refused = refusalOf(tx, content);
      return refused ?? ({ ok: true, ...addDraft(tx, acting, content, leadId) } as const);
    }
    // Asked as that customer's before linking: a refusal leaves the conversation as it was.
    const refused = refusalOf(tx, { ...content, customerId: linkTo, conversationId: null });
    if (refused) {
      return refused;
    }
    const linked = setCustomerOf(tx, conversationId, linkTo);
    return linked.ok
      ? ({ ok: true, ...addDraft(tx, acting, { ...content, customerId: null }, leadId) } as const)
      : linked;
  });
}

const quoteSchema = contentSchema.extend({
  quoteId: z.string(),
  /** The `revision` it was written over: what another member changed since is not lost. */
  revision: z.string(),
});

export type QuoteInput = z.input<typeof quoteSchema>;

/** Replaces all of a draft's content. */
export function updateQuote(database: Database, input: QuoteInput) {
  const parsed = quoteSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  const { quoteId, revision, ...content } = parsed.data;
  return database.transaction((tx) => {
    const [found] = quoteRows(tx, { quoteId });
    if (found?.quote.status !== "draft") {
      return { ok: false, reason: found ? "alreadySent" : "notFound" } as const;
    }
    const refused = refusalOf(tx, content);
    if (refused) {
      return refused;
    }
    if (revisionOf(found) !== revision) {
      return { ok: false, reason: "changed" } as const;
    }
    const { lines, ...values } = content;
    const leadId = leadForQuote(tx, { ...values, leadId: found.quote.leadId });
    tx.update(quote)
      .set({ ...values, leadId })
      .where(eq(quote.id, quoteId))
      .run();
    tx.delete(quoteLine).where(eq(quoteLine.quoteId, quoteId)).run();
    addLines(tx, quoteId, lines);
    const [changed = found] = quoteRows(tx, { quoteId });
    return { ok: true, revision: revisionOf(changed) } as const;
  });
}

/** Only a draft goes: one sent stays as what the customer was told. */
export function deleteQuote(database: Database, quoteId: string) {
  return database.transaction((tx) => {
    const status = statusOf(tx, quoteId);
    if (status !== "draft") {
      return { ok: false, reason: status === undefined ? "notFound" : "alreadySent" } as const;
    }
    tx.delete(quoteLine).where(eq(quoteLine.quoteId, quoteId)).run();
    tx.delete(quote).where(eq(quote.id, quoteId)).run();
    return { ok: true } as const;
  });
}

/** A new draft with the content of a quote, whatever became of that one. */
export function duplicateQuote(database: Database, acting: Acting, quoteId: string) {
  return database.transaction((tx) => {
    const [found] = quoteRows(tx, { quoteId });
    if (!found) {
      return { ok: false, reason: "notFound" } as const;
    }
    const { customerId, validDays } = found.quote;
    // Without what became somebody else's since: a draft with it could not even be saved.
    const chatOwner = found.conversation?.customerId ?? customerId;
    const conversationId =
      customerId !== null && chatOwner !== customerId ? null : found.quote.conversationId;
    const vehicleId = isAnothersVehicle(found) ? null : found.quote.vehicleId;
    const lines = linesOf(tx, [quoteId]).get(quoteId) ?? [];
    const content = { customerId, conversationId, vehicleId, validDays, lines };
    return { ok: true, ...addDraft(tx, acting, content, found.quote.leadId) } as const;
  });
}

function addDraft(
  writer: Writer,
  acting: Acting,
  { lines, ...values }: Content,
  named: string | null,
) {
  const leadId = leadForQuote(writer, { ...values, leadId: named });
  const last = writer
    .select({ number: max(quote.number) })
    .from(quote)
    .get();
  const { quoteId, number } = writer
    .insert(quote)
    .values({ ...values, leadId, number: (last?.number ?? 0) + 1, createdBy: acting.userId })
    .returning({ quoteId: quote.id, number: quote.number })
    .get();
  addLines(writer, quoteId, lines);
  return { quoteId, number };
}

function addLines(writer: Writer, quoteId: string, lines: Content["lines"]) {
  for (const [position, line] of lines.entries()) {
    writer
      .insert(quoteLine)
      .values({ ...line, quoteId, position })
      .run();
  }
}

/** Why a quote cannot be for whom, or for what vehicle, it says; null when it can. */
function refusalOf(writer: Writer, { customerId, conversationId, vehicleId }: Content) {
  if (customerId === null && conversationId === null) {
    return { ok: false, reason: "noRecipient" } as const;
  }
  const chat =
    conversationId === null
      ? undefined
      : writer
          .select({ customerId: conversation.customerId })
          .from(conversation)
          .where(eq(conversation.id, conversationId))
          .get();
  const quoted =
    vehicleId === null
      ? undefined
      : writer
          .select({ customerId: vehicle.customerId })
          .from(vehicle)
          .where(eq(vehicle.id, vehicleId))
          .get();
  if (
    (conversationId !== null && !chat) ||
    (customerId !== null && !customerExists(writer, customerId)) ||
    (vehicleId !== null && !quoted)
  ) {
    return { ok: false, reason: "notFound" } as const;
  }
  if (customerId !== null && (chat?.customerId ?? customerId) !== customerId) {
    return { ok: false, reason: "anotherCustomer" } as const;
  }
  return quoted && quoted.customerId !== (customerId ?? chat?.customerId)
    ? ({ ok: false, reason: "anotherCustomersVehicle" } as const)
    : null;
}

function statusOf(writer: Writer, quoteId: string) {
  return writer.select({ status: quote.status }).from(quote).where(eq(quote.id, quoteId)).get()
    ?.status;
}

const sendSchema = z.object({
  quoteId: z.string(),
  /** Where it goes: one of the conversations `readQuote` offers. */
  conversationId: z.string().nullable(),
  /** The `revision` the member read: a draft changed since is not what they mean to send. */
  revision: z.string(),
});

export type SendQuoteInput = z.input<typeof sendSchema>;

/** Queues the quote as a WhatsApp message, like any reply. It never changes after. */
export function sendQuote(database: Database, acting: Acting, input: SendQuoteInput) {
  const parsed = sendSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  const { quoteId } = parsed.data;
  return database.transaction((tx) => {
    const [found] = quoteRows(tx, { quoteId });
    if (!found) {
      return { ok: false, reason: "notFound" } as const;
    }
    if (found.quote.status !== "draft") {
      return { ok: false, reason: "alreadySent" } as const;
    }
    if (revisionOf(found) !== parsed.data.revision) {
      return { ok: false, reason: "changed" } as const;
    }
    const lines = linesOf(tx, [quoteId]).get(quoteId) ?? [];
    const destinations = destinationsOf(tx, found.quote);
    const unready = unreadyReason(found, destinations, lines);
    if (unready !== null) {
      return { ok: false, reason: unready } as const;
    }
    const to = destinations.find(({ id }) => id === parsed.data.conversationId);
    if (!to) {
      return { ok: false, reason: "notFound" } as const;
    }
    const { number, validDays } = found.quote;
    const sentAt = Date.now();
    const messageId = addToQueue(tx, acting, {
      conversationId: to.id,
      kind: "text",
      text: quoteText({ number, validDays, vehicle: found.vehicle, lines, sentAt }),
    });
    tx.update(quote)
      .set({ conversationId: to.id, messageId, sentAt })
      .where(eq(quote.id, quoteId))
      .run();
    setStatus(tx, acting, quoteId, "sent");
    return { ok: true } as const;
  });
}

const answerSchema = z.object({
  quoteId: z.string(),
  /** What the customer answered; `sent` takes back an answer marked by mistake. */
  status: z.enum(["sent", "accepted", "rejected"]),
});

export type QuoteAnswerInput = z.input<typeof answerSchema>;

export function answerQuote(database: Database, acting: Acting, input: QuoteAnswerInput) {
  const parsed = answerSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  const { quoteId, status } = parsed.data;
  return database.transaction((tx) => {
    const now = statusOf(tx, quoteId);
    if (now === undefined || now === "draft") {
      return { ok: false, reason: now === undefined ? "notFound" : "notSent" } as const;
    }
    setStatus(tx, acting, quoteId, status);
    return { ok: true } as const;
  });
}

/** The one place a quote's status changes, and its lead moves with it. */
function setStatus(writer: Writer, acting: Acting, quoteId: string, status: QuoteStatus) {
  const [before] = quoteRows(writer, { quoteId });
  if (!before || before.quote.status === status) {
    return;
  }
  writer.update(quote).set({ status }).where(eq(quote.id, quoteId)).run();
  const { conversationId, leadId: named } = before.quote;
  if (before.quote.status === "draft") {
    const customerId = before.customer?.id ?? null;
    const leadId = leadForQuote(writer, { leadId: named, conversationId, customerId });
    writer.update(quote).set({ leadId }).where(eq(quote.id, quoteId)).run();
    if (leadId !== null && conversationId !== null) {
      leadQuoted(writer, acting, { leadId, quoteId, conversationId });
    }
  } else if (named !== null && status === "accepted") {
    leadWon(writer, acting, named, quoteId);
  } else if (named !== null && before.quote.status === "accepted") {
    leadNotWon(writer, acting, named);
  }
}

/** The conversations a quote can go to: its own or, when it has none, its customer's. */
function destinationsOf(
  writer: Writer,
  { customerId, conversationId }: Pick<typeof quote.$inferSelect, "customerId" | "conversationId">,
) {
  const isItsCustomers = sql`${conversation.customerId} = ${customerId}`;
  return writer
    .select({ id: conversation.id, name: conversation.name, phone: conversation.phone })
    .from(conversation)
    .where(
      conversationId === null
        ? isItsCustomers
        : and(
            eq(conversation.id, conversationId),
            // One linked to somebody else since is no longer whom the quote is for.
            customerId === null
              ? undefined
              : sql`(${conversation.customerId} is null or ${isItsCustomers})`,
          ),
    )
    .orderBy(asc(conversation.createdAt))
    .all();
}

/** Why a draft cannot be sent yet; null when it can. The app never starts a chat. */
function unreadyReason(
  row: QuoteRow,
  destinations: readonly { id: string }[],
  lines: Content["lines"],
): "anotherCustomersVehicle" | "noConversation" | "noLines" | "missingPrice" | null {
  if (isAnothersVehicle(row)) {
    return "anotherCustomersVehicle";
  }
  if (destinations.length === 0) {
    return "noConversation";
  }
  if (lines.length === 0) {
    return "noLines";
  }
  return quoteTotal(lines) === null ? "missingPrice" : null;
}

const listSchema = listInput.extend({
  status: z
    .array(z.enum(quoteStatuses))
    .min(1)
    .default([...quoteStatuses]),
  customerId: z.string().optional(),
  conversationId: z.string().optional(),
  vehicleId: z.string().optional(),
  leadId: z.string().optional(),
});

export type QuoteListInput = z.input<typeof listSchema>;

/** The quotes of a customer, a conversation, a vehicle or a lead, or all of them, the newest first. */
export function listQuotes(database: Database, input: QuoteListInput) {
  const parsed = listSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  const { search, limit, ...asked } = parsed.data;
  const holds = searcher(search);
  const rows = quoteRows(database, asked);
  const lines = linesOf(
    database,
    rows.map((row) => row.quote.id),
  );
  const found = rows.filter((row) =>
    holds({
      texts: [
        String(row.quote.number),
        row.customer?.name ?? null,
        row.conversation?.name ?? null,
        row.vehicle && vehicleName(row.vehicle),
        ...(lines.get(row.quote.id) ?? []).flatMap((line) => [line.description, line.partNumber]),
      ],
      numbers: [row.conversation?.phone ?? null],
    }),
  );
  return {
    ok: true,
    hasMore: found.length > limit,
    quotes: found.slice(0, limit).map((row) => summaryOf(row, lines.get(row.quote.id) ?? [])),
  } as const;
}

/** A quote with its lines and, while a draft, where it can go or why it cannot yet. */
export function readQuote(database: Database, quoteId: string) {
  const [found] = quoteRows(database, { quoteId });
  if (!found) {
    return { ok: false, reason: "notFound" } as const;
  }
  const lines = linesOf(database, [quoteId]).get(quoteId) ?? [];
  const destinations = found.quote.status === "draft" ? destinationsOf(database, found.quote) : [];
  return {
    ok: true,
    quote: {
      ...summaryOf(found, lines),
      /** Its own, for an edit to keep; null while it is for its conversation's customer. */
      customerId: found.quote.customerId,
      validDays: found.quote.validDays,
      revision: revisionOf(found),
      lines,
      /** What the customer was told; null while a draft. */
      sentText: found.message?.text ?? null,
    },
    destinations,
    unready: found.quote.status === "draft" ? unreadyReason(found, destinations, lines) : null,
  } as const;
}

type QuoteRow = ReturnType<typeof quoteRows>[number];

/** The quotes asked for, the newest first, each with whom and what it is for. */
function quoteRows(
  writer: Writer,
  asked: {
    quoteId?: string;
    status?: QuoteStatus[];
    customerId?: string;
    conversationId?: string;
    vehicleId?: string;
    leadId?: string;
  },
) {
  const { quoteId, status, customerId, conversationId, vehicleId, leadId } = asked;
  return writer
    .select({ quote, customer, conversation, vehicle, message, createdBy: member.name })
    .from(quote)
    .innerJoin(member, eq(member.userId, quote.createdBy))
    .leftJoin(conversation, eq(conversation.id, quote.conversationId))
    .leftJoin(
      customer,
      sql`${customer.id} = coalesce(${quote.customerId}, ${conversation.customerId})`,
    )
    .leftJoin(vehicle, eq(vehicle.id, quote.vehicleId))
    .leftJoin(message, eq(message.id, quote.messageId))
    .where(
      and(
        quoteId === undefined ? undefined : eq(quote.id, quoteId),
        status === undefined ? undefined : inArray(quote.status, status),
        customerId === undefined ? undefined : eq(customer.id, customerId),
        conversationId === undefined ? undefined : eq(quote.conversationId, conversationId),
        vehicleId === undefined ? undefined : eq(quote.vehicleId, vehicleId),
        leadId === undefined ? undefined : eq(quote.leadId, leadId),
      ),
    )
    .orderBy(desc(quote.number))
    .all();
}

/** Whether its vehicle changed hands, or its conversation did, since it was written. */
const isAnothersVehicle = ({ vehicle: quoted, customer: whom }: QuoteRow) =>
  quoted !== null && quoted.customerId !== whom?.id;

/** Changes with whatever its message is written from. */
const revisionOf = (row: QuoteRow) => `${row.quote.updatedAt}-${row.vehicle?.updatedAt ?? 0}`;

function summaryOf(row: QuoteRow, lines: Content["lines"]) {
  const { id, number, status, createdAt, sentAt, validDays } = row.quote;
  return {
    id,
    number,
    status,
    createdAt,
    createdBy: row.createdBy,
    sentAt,
    validUntil: sentAt === null ? null : validUntil(sentAt, validDays),
    total: quoteTotal(lines),
    parts: lines.map(({ description, partNumber }) => ({ description, partNumber })),
    customer: row.customer && { id: row.customer.id, name: row.customer.name },
    conversation: row.conversation && {
      id: row.conversation.id,
      name: row.conversation.name,
      phone: row.conversation.phone,
    },
    vehicle: row.vehicle && {
      id: row.vehicle.id,
      brand: row.vehicle.brand,
      model: row.vehicle.model,
      year: row.vehicle.year,
    },
    /** What became of its message: one that failed never reached the customer. */
    message: row.message && { status: row.message.status, error: row.message.error },
  };
}

/** The lines of these quotes, in order, by quote. */
function linesOf(writer: Writer, quoteIds: string[]) {
  const rows = writer
    .select()
    .from(quoteLine)
    .where(sql`${quoteLine.quoteId} in (select value from json_each(${JSON.stringify(quoteIds)}))`)
    .orderBy(asc(quoteLine.position))
    .all();
  const lines = new Map<string, Content["lines"]>();
  for (const { quoteId, position: _, ...line } of rows) {
    lines.set(quoteId, [...(lines.get(quoteId) ?? []), line]);
  }
  return lines;
}
