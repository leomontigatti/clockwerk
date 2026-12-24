import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import { roleNames } from "#/lib/access.ts";
import { messageKinds, messageStatuses, visibilityNames } from "#/lib/conversations.ts";

import { flag, instant, timestamps } from "#/organization/schema-columns.ts";

// The organization object's SQLite schema (ADR-0001). Everything in it belongs to
// the one organization the object is, so no table carries an organization id.
// Instants are integers, Unix milliseconds UTC. After editing it, run
// `pnpm organization:generate`, which adds a migration; one on `main` is never edited.

/** The organization itself: one row, written by the setup. */
export const organization = sqliteTable("organization", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: timestamps.createdAt,
});

/**
 * A member of the organization, keyed by the sign-in provider's user id. The
 * object authorizes every call from this row.
 */
export const member = sqliteTable(
  "member",
  {
    userId: text("user_id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    role: text("role", { enum: roleNames }).notNull(),
    active: flag("active").notNull().default(true),
    ...timestamps,
  },
  (table) => [uniqueIndex("member_email_unique").on(sql`lower(${table.email})`)],
);

/** The one-time code that pairs grimstroke: one row at most, gone once used. */
export const pairingCode = sqliteTable("pairing_code", {
  code: text("code").primaryKey(),
  expiresAt: instant("expires_at").notNull(),
  wrongGuesses: integer("wrong_guesses").notNull().default(0),
});

/** The computer whose grimstroke is paired: one row at most, by its token's SHA-256. */
export const grimstrokePairing = sqliteTable("grimstroke_pairing", {
  tokenHash: text("token_hash").primaryKey(),
  createdAt: timestamps.createdAt,
});

/** What the office computer last said of the business's WhatsApp: one row at most. */
export const whatsappLink = sqliteTable("whatsapp_link", {
  id: integer("id").primaryKey(),
  state: text("state").notNull(),
  reason: text("reason"),
  linkId: text("link_id"),
  receive: flag("receive"),
  /** The business's own number. Kept while no number is linked, to tell when another one is. */
  phone: text("phone"),
  historyProgress: integer("history_progress"),
});

/** The one-to-one chat with one WhatsApp contact. */
export const conversation = sqliteTable("conversation", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  /** The contact as whoever carries the messages names it: opaque, and it can change (`contactAlias`). */
  contactId: text("contact_id").notNull().unique(),
  phone: text("phone"),
  name: text("name"),
  /** The business's number it was last heard of on: another has no chat with this contact. */
  linkedPhone: text("linked_phone"),
  visibility: text("visibility", { enum: visibilityNames }).notNull().default("active"),
  ...timestamps,
});

/** An id a conversation's contact had before: messages can still come under it. */
export const contactAlias = sqliteTable(
  "contact_alias",
  {
    contactId: text("contact_id").primaryKey(),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversation.id),
  },
  (table) => [index("contact_alias_conversation").on(table.conversationId)],
);

/**
 * A message, either way. What is said about one (an edit, a deletion, a reaction, a
 * receipt) can arrive before it: the row then has no `kind`, and shows nowhere until the
 * message comes.
 */
export const message = sqliteTable(
  "message",
  {
    /** The order of arrival, and of replies in the queue. */
    id: integer("id").primaryKey({ autoIncrement: true }),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversation.id),
    fromMe: flag("from_me").notNull(),
    /** WhatsApp's id, unique only with the conversation and the side. */
    messageId: text("message_id").notNull(),
    at: instant("at").notNull(),
    /** Where it shows in its conversation: `at`, or after everything while it waits to go. */
    sortAt: instant("sort_at").notNull(),
    /** It came from the past when the number was linked: there to be read, and starts nothing. */
    history: flag("history").notNull().default(false),
    kind: text("kind", { enum: messageKinds }),
    text: text("text"),
    truncated: flag("truncated").notNull().default(false),
    fileName: text("file_name"),
    seconds: integer("seconds"),
    /** Why an `unsupported` one cannot be shown. */
    reason: text("reason"),
    mediaId: text("media_id"),
    editedText: text("edited_text"),
    editedTruncated: flag("edited_truncated").notNull().default(false),
    editedAt: instant("edited_at"),
    deletedAt: instant("deleted_at"),
    theirReaction: text("their_reaction"),
    theirReactionAt: instant("their_reaction_at"),
    ourReaction: text("our_reaction"),
    ourReactionAt: instant("our_reaction_at"),
    /** Only of the business's own. */
    status: text("status", { enum: messageStatuses }),
    error: text("error"),
    /** The member who wrote it here; null when it was written on the phone. */
    sentBy: text("sent_by").references(() => member.userId),
    /** The browser's name for the reply, so one sent twice by a retry is queued once. */
    replyId: text("reply_id").unique(),
    /** When a member first saw it here, or it was answered from the phone. */
    seenAt: instant("seen_at"),
    /** Whether WhatsApp is still to be told it was read. */
    receiptPending: flag("receipt_pending").notNull().default(false),
  },
  (table) => [
    uniqueIndex("message_identity").on(table.conversationId, table.fromMe, table.messageId),
    index("message_order").on(table.conversationId, table.sortAt, table.id),
    index("message_unread")
      .on(table.conversationId)
      .where(
        sql`${table.fromMe} = 0 and ${table.history} = 0 and ${table.kind} is not null and ${table.seenAt} is null`,
      ),
    index("message_waiting")
      .on(table.id)
      .where(sql`${table.status} = 'waiting'`),
    index("message_receipt_pending")
      .on(table.id)
      .where(sql`${table.receiptPending} = 1`),
  ],
);

/** The one reply handed over and not yet answered for, with what it was sent under, to repeat it unchanged. */
export const sendAttempt = sqliteTable("send_attempt", {
  messageId: integer("message_id")
    .primaryKey()
    .references(() => message.id),
  linkId: text("link_id").notNull(),
  contactId: text("contact_id").notNull(),
  repeated: flag("repeated").notNull().default(false),
});

/** A file some message carries, by its SHA-256. The file itself arrives apart, after the message. */
export const media = sqliteTable("media", {
  id: text("id").primaryKey(),
  mime: text("mime").notNull(),
  size: integer("size").notNull(),
  state: text("state", { enum: ["awaited", "stored", "unavailable"] })
    .notNull()
    .default("awaited"),
  reason: text("reason"),
});

/** The batch last handed over, in case its acknowledgement was lost and it comes again: one row at most. */
export const lastHandover = sqliteTable("last_handover", {
  id: integer("id").primaryKey(),
  /** The SHA-256 of each item, in order. */
  hashes: text("hashes", { mode: "json" }).$type<string[]>().notNull(),
  /** How many of them, the last ones, this connection may still bring again. */
  awaited: integer("awaited").notNull().default(0),
});

/** An item handed over that could not be stored as what it is, kept whole so nothing is lost. */
export const setAsideItem = sqliteTable("set_aside_item", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  item: text("item").notNull(),
  createdAt: timestamps.createdAt,
});
