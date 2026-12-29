import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";

import { roleNames } from "#/lib/access.ts";
import { messageKinds, messageStatuses, visibilityNames } from "#/lib/conversations.ts";
import { ivaConditions } from "#/lib/customers.ts";
import {
  defaultSilenceDays,
  closedStatuses,
  leadStatuses,
  moveCauses,
  moverNames,
} from "#/lib/leads.ts";
import { defaultValidDays, quoteStatuses } from "#/lib/quotes.ts";

import { flag, instant, timestamps } from "#/organization/schema-columns.ts";

// The organization object's SQLite schema (ADR-0001). Everything in it belongs to
// the one organization the object is, so no table carries an organization id.
// Instants are integers, Unix milliseconds UTC. After editing it, run
// `pnpm organization:generate`, which adds a migration; one on `main` is never edited.

/** The organization itself: one row, written by the setup. */
export const organization = sqliteTable("organization", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** The days a quote waits for an answer before its lead is `noResponse`. */
  silenceDays: integer("silence_days").notNull().default(defaultSilenceDays),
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

/** A person or company that buys. */
export const customer = sqliteTable("customer", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name").notNull(),
  /** In E.164, or as staff wrote it before the field asked for ten digits; compared by `phoneKey`. */
  phone: text("phone"),
  email: text("email"),
  deliveryAddress: text("delivery_address"),
  /** What an invoice asks for. */
  legalName: text("legal_name"),
  /** A CUIT or a DNI, as staff wrote it. */
  taxId: text("tax_id"),
  ivaCondition: text("iva_condition", { enum: ivaConditions }),
  fiscalAddress: text("fiscal_address"),
  ...timestamps,
});

/** A car or truck parts are bought for. */
export const vehicle = sqliteTable(
  "vehicle",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    /** Whose it is. */
    customerId: text("customer_id")
      .notNull()
      .references(() => customer.id),
    brand: text("brand").notNull(),
    model: text("model").notNull(),
    year: integer("year"),
    /** The VIN or chassis number. */
    vin: text("vin"),
    licencePlate: text("licence_plate"),
    /** The engine or version. */
    engine: text("engine"),
    ...timestamps,
  },
  (table) => [index("vehicle_customer").on(table.customerId)],
);

/** The one-to-one chat with one WhatsApp contact. */
export const conversation = sqliteTable(
  "conversation",
  {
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
    customerId: text("customer_id").references(() => customer.id),
    ...timestamps,
  },
  (table) => [index("conversation_customer").on(table.customerId)],
);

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

/**
 * Prices offered for parts, to a customer or in a conversation. One with no customer of its
 * own is its conversation's customer's, whoever that is by now.
 */
export const quote = sqliteTable(
  "quote",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    number: integer("number").notNull().unique(),
    status: text("status", { enum: quoteStatuses }).notNull().default("draft"),
    customerId: text("customer_id").references(() => customer.id),
    conversationId: text("conversation_id").references(() => conversation.id),
    vehicleId: text("vehicle_id").references(() => vehicle.id),
    /** The enquiry it answers. */
    leadId: text("lead_id").references((): AnySQLiteColumn => lead.id),
    validDays: integer("valid_days").notNull().default(defaultValidDays),
    /** The message it went out as, and when it was queued. */
    messageId: integer("message_id").references(() => message.id),
    sentAt: instant("sent_at"),
    createdBy: text("created_by")
      .notNull()
      .references(() => member.userId),
    ...timestamps,
  },
  (table) => [
    index("quote_customer").on(table.customerId),
    index("quote_conversation").on(table.conversationId),
    index("quote_vehicle").on(table.vehicleId),
    index("quote_message").on(table.messageId),
    index("quote_lead").on(table.leadId),
    check(
      "quote_recipient",
      sql`${table.customerId} is not null or ${table.conversationId} is not null`,
    ),
  ],
);

/**
 * One purchase enquiry. One with no customer of its own is its conversation's customer's. Its
 * `status` changes only through `moveLead` (`src/organization/leads.ts`), which logs each move.
 */
export const lead = sqliteTable(
  "lead",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    wanted: text("wanted").notNull(),
    status: text("status", { enum: leadStatuses }).notNull(),
    customerId: text("customer_id").references(() => customer.id),
    conversationId: text("conversation_id").references(() => conversation.id),
    /** When a member last said it was quoted, or had its wait start over: the wait counts from then if no quote went out later. */
    quotedAt: instant("quoted_at"),
    ...timestamps,
  },
  (table) => [
    index("lead_customer").on(table.customerId),
    index("lead_conversation").on(table.conversationId),
    uniqueIndex("lead_open")
      .on(table.conversationId)
      .where(
        sql`${table.status} not in (${sql.raw(closedStatuses.map((status) => `'${status}'`).join(", "))})`,
      ),
  ],
);

/** The log of every lead's moves, its creation first. Rows are only added: an undo is a move too. */
export const leadMove = sqliteTable(
  "lead_move",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    leadId: text("lead_id")
      .notNull()
      .references(() => lead.id),
    /** Null when it was created. */
    from: text("from_status", { enum: leadStatuses }),
    to: text("to_status", { enum: leadStatuses }).notNull(),
    at: instant("at").notNull(),
    mover: text("mover", { enum: moverNames }).notNull(),
    /** Who moved it or, when code did, whose act it followed; null when nobody's. */
    memberId: text("member_id").references(() => member.userId),
    cause: text("cause", { enum: moveCauses }).notNull(),
    quoteId: text("quote_id").references(() => quote.id),
    /** The lead's `quotedAt` before the move, which undoing it brings back. */
    quotedAt: instant("quoted_at"),
    /** The move this one undid. */
    undoes: integer("undoes").unique(),
  },
  (table) => [
    index("lead_move_lead").on(table.leadId, table.id),
    index("lead_move_quote").on(table.quoteId),
    check("lead_move_member", sql`${table.mover} <> 'member' or ${table.memberId} is not null`),
  ],
);

/** One part of a quote. */
export const quoteLine = sqliteTable(
  "quote_line",
  {
    quoteId: text("quote_id")
      .notNull()
      .references(() => quote.id),
    position: integer("position").notNull(),
    description: text("description").notNull(),
    partNumber: text("part_number"),
    quantity: integer("quantity").notNull(),
    /** In centavos, IVA included; null while a draft has no price for it. */
    unitPrice: integer("unit_price"),
  },
  (table) => [primaryKey({ columns: [table.quoteId, table.position] })],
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
