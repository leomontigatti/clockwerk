import { and, desc, eq, gt, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import * as z from "zod";

import { visibilityNames } from "#/lib/conversations.ts";
import { searcher } from "#/lib/search-text.ts";

import type { Database } from "#/organization/database.ts";
import { findConversation } from "#/organization/intake.ts";
import { conversation, customer, media, member, message } from "#/organization/schema.ts";

// What staff read and decide in the inbox: the list, one conversation, whether it shows,
// and that it was read.

const pageSize = 50;

const listSchema = z.object({
  visibility: z.array(z.enum(visibilityNames)).min(1),
  /** Part of a name, the customer's included, or of a phone. */
  search: z.string().max(200).default(""),
  onlyUnread: z.boolean().default(false),
  limit: z.number().int().min(1).default(pageSize),
});

export type ConversationListInput = z.input<typeof listSchema>;

/** The ids of the conversations whose name, phone or customer's name holds `search`. */
function matching(database: Database, search: string) {
  const holds = searcher(search);
  return database
    .select({
      id: conversation.id,
      name: conversation.name,
      phone: conversation.phone,
      customerName: customer.name,
    })
    .from(conversation)
    .leftJoin(customer, eq(customer.id, conversation.customerId))
    .all()
    .filter(({ name, phone, customerName }) =>
      holds({ texts: [name, customerName], numbers: [phone] }),
    )
    .map(({ id }) => id);
}

const isUnread = and(
  eq(message.fromMe, false),
  eq(message.history, false),
  isNotNull(message.kind),
  isNull(message.seenAt),
);

/**
 * The conversations staff ask for, the one with the latest message first, with that message;
 * and, whatever they ask for, how many outside the hidden ones are unread and how many are hidden.
 */
export function listConversations(database: Database, input: ConversationListInput) {
  const parsed = listSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  const { visibility, search, onlyUnread, limit } = parsed.data;
  const newest = alias(message, "newest");
  const newestId = database
    .select({ id: newest.id })
    .from(newest)
    .where(and(eq(newest.conversationId, conversation.id), isNotNull(newest.kind)))
    .orderBy(desc(newest.sortAt), desc(newest.id))
    .limit(1);
  const unread = database.$count(
    message,
    and(sql`${message.conversationId} = ${conversation.id}`, isUnread),
  );
  const found = search.trim() === "" ? null : JSON.stringify(matching(database, search));
  const rows = database
    .select({
      conversation,
      message,
      unread,
      customer: customerSummary,
    })
    .from(conversation)
    .leftJoin(customer, eq(customer.id, conversation.customerId))
    .innerJoin(message, sql`${message.id} = (${newestId})`)
    .where(
      and(
        inArray(conversation.visibility, visibility),
        onlyUnread ? gt(unread, 0) : undefined,
        found === null
          ? undefined
          : sql`${conversation.id} in (select value from json_each(${found}))`,
      ),
    )
    .orderBy(desc(message.at), desc(message.id))
    .limit(limit + 1)
    .all();
  return {
    ok: true,
    counts: countConversations(database),
    hasMore: rows.length > limit,
    conversations: rows.slice(0, limit).map((row) => ({
      ...summaryOf(row),
      unread: row.unread,
      last: shownMessage({ message: row.message, media: null, sender: null }),
    })),
  } as const;
}

function countConversations(database: Database) {
  const counts = database
    .select({
      unread: sql<number>`count(distinct case when ${conversation.visibility} <> 'hidden' and ${isUnread} then ${conversation.id} end)`,
      hidden: sql<number>`count(distinct case when ${conversation.visibility} = 'hidden' then ${conversation.id} end)`,
    })
    .from(conversation)
    .innerJoin(message, and(eq(message.conversationId, conversation.id), isNotNull(message.kind)))
    .get();
  return counts ?? { unread: 0, hidden: 0 };
}

const customerSummary = { id: customer.id, name: customer.name };

function summaryOf(row: {
  conversation: typeof conversation.$inferSelect;
  /** Whose it is, when staff have said. */
  customer: { id: string; name: string } | null;
}) {
  const { id, name, phone, visibility } = row.conversation;
  return { id, name, phone, visibility, customer: row.customer };
}

/** A message as staff see it: as last edited, and with nothing of one that was deleted. */
function shownMessage(row: {
  message: typeof message.$inferSelect;
  media: typeof media.$inferSelect | null;
  sender: string | null;
}) {
  const { message: one, media: file, sender } = row;
  const deleted = one.deletedAt !== null;
  return {
    id: one.id,
    fromMe: one.fromMe,
    at: one.at,
    history: one.history,
    kind: one.kind ?? "unsupported",
    text: deleted ? null : (one.editedText ?? one.text),
    truncated: one.editedAt === null ? one.truncated : one.editedTruncated,
    fileName: deleted ? null : one.fileName,
    seconds: one.seconds,
    reason: one.reason,
    media:
      file === null || deleted
        ? null
        : { id: file.id, mime: file.mime, size: file.size, state: file.state, reason: file.reason },
    edited: one.editedAt !== null,
    deleted,
    theirReaction: one.theirReaction,
    ourReaction: one.ourReaction,
    status: one.status,
    error: one.error,
    /** The member who wrote it here; null for the contact's, and for what was written on the phone. */
    sender,
  };
}

const conversationSchema = z.object({
  conversationId: z.string(),
  limit: z.number().int().min(1).default(pageSize),
});

export type ConversationInput = z.input<typeof conversationSchema>;

/** One conversation, whatever its visibility, with its latest messages in the order they read. */
export function readConversation(database: Database, input: ConversationInput) {
  const parsed = conversationSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  const { conversationId, limit } = parsed.data;
  const found = database
    .select({ conversation, customer: customerSummary })
    .from(conversation)
    .leftJoin(customer, eq(customer.id, conversation.customerId))
    .where(eq(conversation.id, conversationId))
    .get();
  if (!found) {
    return { ok: false, reason: "notFound" } as const;
  }
  const rows = database
    .select({ message, media, sender: member.name })
    .from(message)
    .leftJoin(media, eq(media.id, message.mediaId))
    .leftJoin(member, eq(member.userId, message.sentBy))
    .where(and(eq(message.conversationId, conversationId), isNotNull(message.kind)))
    .orderBy(desc(message.sortAt), desc(message.id))
    .limit(limit + 1)
    .all();
  return {
    ok: true,
    conversation: summaryOf(found),
    hasEarlier: rows.length > limit,
    /** Every message not read yet, those before the ones shown included. */
    unreadIds: database
      .select({ id: message.id })
      .from(message)
      .where(and(eq(message.conversationId, conversationId), isUnread))
      .all()
      .map(({ id }) => id),
    messages: rows.slice(0, limit).reverse().map(shownMessage),
  } as const;
}

const visibilitySchema = z.object({
  conversationId: z.string(),
  visibility: z.enum(visibilityNames),
});

export type VisibilityInput = z.input<typeof visibilitySchema>;

export function setVisibility(database: Database, input: VisibilityInput) {
  const parsed = visibilitySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  const changed = database
    .update(conversation)
    .set({ visibility: parsed.data.visibility })
    .where(eq(conversation.id, parsed.data.conversationId))
    .returning({ id: conversation.id })
    .get();
  return changed ? ({ ok: true } as const) : ({ ok: false, reason: "notFound" } as const);
}

const readSchema = z.object({
  conversationId: z.string(),
  /** The messages on the member's screen, by id: one that came since is still unread. */
  messageIds: z.array(z.number().int()),
});

export type MarkReadInput = z.input<typeof readSchema>;

/** Marks as read the messages a member has in front of them, for WhatsApp to be told. */
export function markRead(database: Database, input: MarkReadInput) {
  const parsed = readSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  const { conversationId, messageIds } = parsed.data;
  database
    .update(message)
    .set({ seenAt: Date.now(), receiptPending: true })
    .where(
      and(
        eq(message.conversationId, conversationId),
        isUnread,
        sql`${message.id} in (select value from json_each(${JSON.stringify(messageIds)}))`,
      ),
    )
    .run();
  return { ok: true } as const;
}

/** WhatsApp was told, or never can be, that these were read. */
export function settleReads(database: Database, contactId: string, messageIds: string[]) {
  const found = findConversation(database, contactId);
  if (found) {
    database
      .update(message)
      .set({ receiptPending: false })
      .where(
        and(
          eq(message.conversationId, found.id),
          eq(message.fromMe, false),
          sql`${message.messageId} in (select value from json_each(${JSON.stringify(messageIds)}))`,
        ),
      )
      .run();
  }
}
